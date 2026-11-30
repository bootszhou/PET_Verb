import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import CoinBurst from '../components/CoinBurst'
import Mascot from '../components/Mascot'
import MatchingBoard from '../components/MatchingBoard'
import ShareCard from '../components/ShareCard'
import { buildMatchRound, buildQuiz, streakBonus } from '../services/quizEngine'
import { speak } from '../services/speech'
import { useVocabStore } from '../stores/vocabStore'
import { useTaskStore } from '../stores/taskStore'
import { useUserStore } from '../stores/userStore'
import type { QuizMode, QuizQuestion, Word } from '../types'

type Mode = QuizMode | 'match'

const MODES: { id: Mode; emoji: string; label: string; desc: string }[] = [
  { id: 'en2zh', emoji: '🇬🇧', label: '看英文选中文', desc: '读出单词，选对释义' },
  { id: 'zh2en', emoji: '🇨🇳', label: '看中文选英文', desc: '看到中文，选出单词' },
  { id: 'audio2en', emoji: '👂', label: '听发音选单词', desc: '竖起小耳朵听一听' },
  { id: 'match', emoji: '🔗', label: '中英配对', desc: '10 个单词找到它的意思' },
]

type Stage = 'menu' | 'quiz' | 'result'

export default function Quiz() {
  const navigate = useNavigate()
  const words = useVocabStore((s) => s.words)
  const progress = useVocabStore((s) => s.progress)
  const mark = useVocabStore((s) => s.mark)
  const setPracticeDone = useTaskStore((s) => s.setPracticeDone)
  const addCoins = useUserStore((s) => s.addCoins)
  const setQuizScore = useUserStore((s) => s.setQuizScore)

  const [stage, setStage] = useState<Stage>('menu')
  const [mode, setMode] = useState<Mode>('en2zh')
  const [questions, setQuestions] = useState<QuizQuestion[]>([])
  const [matchWords, setMatchWords] = useState<Word[]>([])
  const [qi, setQi] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  const [correctCount, setCorrectCount] = useState(0)
  const [streak, setStreak] = useState(0)
  const [maxStreak, setMaxStreak] = useState(0)
  const [coins, setCoins] = useState(0)
  const [burst, setBurst] = useState(0)

  // 优先用已学单词出题，不足时用全部词库
  const learnedWords = useMemo(() => {
    const lw = words.filter((w) => progress[w.id]?.status !== 'new')
    return lw.length >= 4 ? lw : words
  }, [words, progress])

  function start(m: Mode) {
    if (m === 'match') {
      // 配对模式需 10 个词义唯一的目标词
      const pool = learnedWords.length >= 10 ? learnedWords : words
      const mw = buildMatchRound(pool, 10)
      if (!mw.length) return
      setMode(m)
      setMatchWords(mw)
      setCoins(0)
      setCorrectCount(0)
      setMaxStreak(0)
      setStreak(0)
      setStage('quiz')
      return
    }
    const qs = buildQuiz(learnedWords, m, 10)
    if (!qs.length) return
    setMode(m)
    setQuestions(qs)
    setQi(0)
    setPicked(null)
    setCorrectCount(0)
    setStreak(0)
    setMaxStreak(0)
    setCoins(0)
    setStage('quiz')
    if (m === 'audio2en') setTimeout(() => speak(qs[0].word.english), 300)
  }

  function pick(i: number) {
    if (picked !== null) return
    setPicked(i)
    const q = questions[qi]
    const ok = i === q.correctIndex
    // 测验同样写回间隔重复进度：答对推进复习间隔，答错进今日复习队列
    void mark(q.word.id, ok)
    if (ok) {
      const newStreak = streak + 1
      const gain = 5 + streakBonus(newStreak)
      setStreak(newStreak)
      setMaxStreak((m) => Math.max(m, newStreak))
      setCorrectCount((c) => c + 1)
      setCoins((c) => c + gain)
      setBurst((b) => b + 1)
      void addCoins(gain)
    } else {
      setStreak(0)
    }
  }

  function next() {
    if (qi + 1 >= questions.length) {
      const score = Math.round((correctCount / questions.length) * 100)
      void setQuizScore(score)
      // 完成一轮练习即计入今日任务，不再要求 60 分以上
      void setPracticeDone()
      setStage('result')
    } else {
      const nq = qi + 1
      setQi(nq)
      setPicked(null)
      if (mode === 'audio2en') setTimeout(() => speak(questions[nq].word.english), 250)
    }
  }

  // 配对模式：每对 +5 金币（不发 CoinBurst，避免 10 连发）
  function handlePair() {
    setCoins((c) => c + 5)
    void addCoins(5)
  }

  // 配对模式完成：必然全对，不写 bestQuizScore（避免满分稀释），计入今日任务
  function handleMatchDone() {
    setBurst((b) => b + 1)
    void setPracticeDone()
    setStage('result')
  }

  if (stage === 'menu') {
    return (
      <div className="flex flex-col gap-4">
        <div className="title-lg">🎯 趣味测验</div>
        <div className="text-sm text-ink-soft">选择题型，每轮 10 题 · 答对 +5 🪙 · 五连对额外 +2 🪙</div>
        {MODES.map((m) => (
          <button key={m.id} onClick={() => start(m.id)} data-testid={`mode-${m.id}`} className="card flex items-center gap-4 p-4 text-left active:scale-[0.98]">
            <span className="text-4xl">{m.emoji}</span>
            <span className="flex-1">
              <span className="block font-bold">{m.label}</span>
              <span className="block text-sm text-ink-soft">{m.desc}</span>
            </span>
            <span className="text-ink-soft">›</span>
          </button>
        ))}
      </div>
    )
  }

  if (stage === 'result') {
    if (mode === 'match') {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-5 text-center">
          <CoinBurst trigger={burst} />
          <Mascot size={96} mood="excited" bubble="全部配对成功，太棒了！" />
          <div className="title-lg">全部配对成功 🎉</div>
          <div className="card flex w-full max-w-xs flex-col gap-2 p-5 text-left text-sm font-semibold">
            <div>🔗 配对 {matchWords.length}/{matchWords.length} 对</div>
            <div>🪙 获得金币 +{coins}</div>
            <div className="text-mint">今日测验任务完成 ✓</div>
          </div>
          <ShareCard
            title="中英配对全对！"
            lines={[`配对 ${matchWords.length} 对`, `收获 ${coins} 金币`]}
          />
          <div className="flex gap-3">
            <button className="btn btn-ghost" onClick={() => navigate('/')}>回首页</button>
            <button className="btn btn-candy" onClick={() => setStage('menu')}>再来一轮</button>
          </div>
        </div>
      )
    }
    const score = Math.round((correctCount / questions.length) * 100)
    return (
      <div className="flex h-full flex-col items-center justify-center gap-5 text-center">
        <CoinBurst trigger={burst} />
        <Mascot size={96} mood={score >= 60 ? 'excited' : 'thinking'} bubble={score === 100 ? '满分！太厉害了！' : score >= 60 ? '不错哦，继续加油！' : '别灰心，再来一次！'} />
        <div className="title-lg">本轮得分 {score} 分</div>
        <div className="card flex w-full max-w-xs flex-col gap-2 p-5 text-left text-sm font-semibold">
          <div>✅ 答对 {correctCount} / {questions.length} 题</div>
          <div>🔥 最高连对 {maxStreak}</div>
          <div>🪙 获得金币 +{coins}</div>
          <div className="text-mint">今日测验任务完成 ✓</div>
        </div>
        <ShareCard
          title={`测验得分 ${score} 分`}
          lines={[`答对 ${correctCount}/${questions.length}`, `最高连对 ${maxStreak}`, `收获 ${coins} 金币`]}
        />
        <div className="flex gap-3">
          <button className="btn btn-ghost" onClick={() => navigate('/')}>回首页</button>
          <button className="btn btn-candy" onClick={() => setStage('menu')}>再来一轮</button>
        </div>
      </div>
    )
  }

  // 配对模式答题页（须在 questions[qi] 取值之前提前返回，此时 questions 为空数组）
  if (mode === 'match') {
    return (
      <div className="flex h-full flex-col gap-4">
        <CoinBurst trigger={burst} />
        <div className="flex items-center gap-3">
          <button className="btn btn-ghost !px-3 !py-2" onClick={() => setStage('menu')}>←</button>
          <div className="flex-1 font-bold">🔗 中英配对</div>
        </div>
        <div className="flex-1 overflow-y-auto pb-2">
          <MatchingBoard words={matchWords} onPair={handlePair} onDone={handleMatchDone} />
        </div>
      </div>
    )
  }

  const q = questions[qi]
  if (!q) return null

  return (
    <div className="flex h-full flex-col gap-4">
      <CoinBurst trigger={burst} />
      <div className="flex items-center gap-3">
        <button className="btn btn-ghost !px-3 !py-2" onClick={() => setStage('menu')}>←</button>
        <div className="flex-1">
          <div className="flex h-2.5 overflow-hidden rounded-full bg-candy-light">
            <div className="bg-candy transition-all" style={{ width: `${(qi / questions.length) * 100}%` }} />
          </div>
        </div>
        <div className="text-sm font-extrabold text-ink-soft">{qi + 1}/{questions.length}</div>
        {streak >= 2 && <div className="text-sm font-extrabold text-candy-dark">🔥{streak}</div>}
      </div>

      {/* 题干 */}
      <div className="card flex flex-col items-center gap-3 p-6 text-center">
        {mode === 'en2zh' && (
          <>
            <div className="text-3xl font-extrabold">{q.word.english}</div>
            <div className="phonetic">/{q.word.phonetic ?? ''}/</div>
            <button className="btn btn-sunny !px-4 !py-2 text-sm" onClick={() => speak(q.word.english)}>🔊 发音</button>
          </>
        )}
        {mode === 'zh2en' && <div className="text-3xl font-extrabold">{q.word.meaning}</div>}
        {mode === 'audio2en' && (
          <>
            <button className="btn btn-sunny !px-6 !py-3 text-lg" data-testid="quiz-speak" onClick={() => speak(q.word.english)}>🔊 点击听发音</button>
            <div className="text-sm text-ink-soft">你听到了哪个单词？</div>
          </>
        )}
      </div>

      {/* 选项 */}
      <div className="grid grid-cols-2 gap-3">
        {q.options.map((opt, i) => {
          const showRight = picked !== null && i === q.correctIndex
          const showWrong = picked === i && i !== q.correctIndex
          return (
            <motion.button
              key={opt + i}
              data-testid="quiz-option"
              whileTap={{ scale: picked === null ? 0.96 : 1 }}
              onClick={() => pick(i)}
              className={`card p-4 text-center text-lg font-bold transition-colors ${
                showRight
                  ? '!border-mint !bg-mint-light'
                  : showWrong
                    ? '!border-candy !bg-candy-light'
                    : ''
              }`}
            >
              {opt}
              {showRight && ' ✓'}
              {showWrong && ' ✗'}
            </motion.button>
          )
        })}
      </div>

      {picked !== null && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex items-center justify-between gap-3">
          <div className="text-sm font-bold text-ink-soft">
            {q.word.english} = {q.word.meaning}
          </div>
          <button className="btn btn-candy" data-testid="quiz-next" onClick={next}>{qi + 1 >= questions.length ? '看结果' : '下一题'}</button>
        </motion.div>
      )}
      <div className="pb-2" />
    </div>
  )
}
