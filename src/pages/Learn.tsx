import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import CoinBurst from '../components/CoinBurst'
import Mascot from '../components/Mascot'
import { buildLearnQuestions } from '../services/quizEngine'
import { useVocabStore } from '../stores/vocabStore'
import { useTaskStore } from '../stores/taskStore'
import { useUserStore } from '../stores/userStore'
import { speak } from '../services/speech'
import type { QuizQuestion, Word } from '../types'

type Phase = 'study' | 'done'

export default function Learn() {
  const { category = '' } = useParams()
  const name = decodeURIComponent(category)
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const words = useVocabStore((s) => s.words)
  const wordsOfCategory = useVocabStore((s) => s.wordsOfCategory)
  const progressOf = useVocabStore((s) => s.progressOf)
  const mark = useVocabStore((s) => s.mark)
  const toggleFavorite = useVocabStore((s) => s.toggleFavorite)
  const today = useTaskStore((s) => s.today)
  const answerWord = useTaskStore((s) => s.answerWord)
  const addCoins = useUserStore((s) => s.addCoins)

  // plan=1：今日任务模式，只学今天分配到的词；否则为主题自由学习
  const planMode = params.get('plan') === '1' && today?.topic === name

  /** 今天计划里的词（按计划顺序） */
  const planWords = useMemo<Word[]>(() => {
    if (!today) return []
    const byId = new Map(words.map((w) => [w.id, w]))
    return today.plan.map((id) => byId.get(id)).filter((w): w is Word => !!w)
  }, [today, words])

  const deck = useMemo<Word[]>(() => {
    if (planMode) return planWords
    // 自由模式：没学过的优先，其次待复习，最后已掌握
    const list = wordsOfCategory(name)
    const rank = (w: Word): number => {
      const p = progressOf(w.id)
      if (!p || p.status === 'new') return 0
      if (p.status === 'learning') return 1
      if (p.status === 'review') return 2
      return 3
    }
    return [...list].sort((a, b) => rank(a) - rank(b))
  }, [planMode, planWords, wordsOfCategory, progressOf, name])

  // 今日任务模式下只学今天分配的词，顺序即计划顺序
  const studyDeck = planMode ? planWords : deck

  // 题目批次换了吗？换主题、换今日计划才算换批次；答题本身不算。
  const planKey = planMode
    ? `${today?.date ?? ''}|${today?.topic ?? ''}|${today?.plan.join(',') ?? ''}`
    : `free:${name}`

  // 题目必须锁死在「批次」粒度上。
  // 原因：buildLearnQuestions 会随机打乱选项顺序，而答题时会写 progress / today，
  // 导致 deck、planWords 重新算出新数组。若 questions 跟着 useMemo 重算，
  // 正在作答的这一题四个选项会整体换位，用户点中的正确项就被判成错的。
  const [questions, setQuestions] = useState<QuizQuestion[]>(() =>
    buildLearnQuestions(studyDeck, words),
  )

  const [index, setIndex] = useState<number | null>(null)
  const [phase, setPhase] = useState<Phase>('study')
  const [picked, setPicked] = useState<number | null>(null)
  const [knownCount, setKnownCount] = useState(0)
  const [coins, setCoins] = useState(0)
  const [burst, setBurst] = useState(0)

  // 题目批次换了（换主题 / 换了今日计划）就重新出题并回到起点。
  // 用渲染期对齐而不是 effect，避免多跑一帧和 set-state-in-effect 告警。
  const [alignKey, setAlignKey] = useState(planKey)
  // 起始题号在换批次的那一刻定下来：今日任务模式从中断处接着学。
  // 之后 done 会随着答题增长，但起点不能再跟着动，否则题会自己往前跳。
  const [startAt, setStartAt] = useState(() =>
    planMode ? Math.min(today?.done.length ?? 0, Math.max(questions.length - 1, 0)) : 0,
  )
  if (alignKey !== planKey) {
    const fresh = buildLearnQuestions(studyDeck, words)
    setAlignKey(planKey)
    setQuestions(fresh)
    setStartAt(planMode ? Math.min(today?.done.length ?? 0, Math.max(fresh.length - 1, 0)) : 0)
    setIndex(null)
    setPicked(null)
    setPhase('study')
    setKnownCount(0)
    setCoins(0)
  }

  const qi = index ?? startAt

  const question = questions[qi]
  const word = question?.word
  const fav = word ? (progressOf(word.id)?.favorite ?? false) : false
  const planAllDone = Boolean(planMode && today && today.plan.length > 0 && today.done.length >= today.plan.length)

  // 今日任务已完成：不再继续学新词（刚答完最后一题时先让结果页走完）
  if (planAllDone && phase === 'study' && picked === null) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-5 text-center">
        <Mascot size={96} mood="excited" bubble="今天已经学完啦！" />
        <div className="title-lg">今日任务已完成 🎉</div>
        <div className="card w-full max-w-xs p-5 text-sm font-semibold text-ink-soft">
          今天的 {today?.plan.length ?? 0} 个新词都过了一遍，剩下的词明天再解锁。现在可以去复习或做个小测验。
        </div>
        <div className="flex gap-3">
          <button className="btn btn-ghost" onClick={() => navigate('/')}>回首页</button>
          <button className="btn btn-candy" onClick={() => navigate('/review')}>去复习</button>
        </div>
      </div>
    )
  }

  if (deck.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4">
        <div className="text-5xl">🫥</div>
        <div className="font-bold">这个主题暂时没有单词</div>
        <button className="btn btn-ghost" onClick={() => navigate('/topics')}>返回主题</button>
      </div>
    )
  }

  async function pick(i: number) {
    if (!word || picked !== null) return
    setPicked(i)
    const known = i === question.correctIndex
    await mark(word.id, known)
    // 走过去就算完成一个计划词（答错也算过了一遍，会进复习）
    if (known) {
      setKnownCount((k) => k + 1)
      setCoins((c) => c + 2)
      setBurst((b) => b + 1)
      void addCoins(2)
    }
    await answerWord(word.id)
  }

  function next() {
    if (qi + 1 >= questions.length) {
      setPhase('done')
    } else {
      setIndex(qi + 1)
      setPicked(null)
    }
  }

  if (phase === 'done') {
    const allDone = planAllDone
    return (
      <div className="flex h-full flex-col items-center justify-center gap-5 text-center">
        <CoinBurst trigger={burst} />
        <Mascot size={96} mood="excited" bubble={allDone ? '今日任务完成！' : '太棒了！'} />
        <div className="title-lg">
          {allDone ? '今日任务已完成 🎉' : `完成「${name}」学习 🎉`}
        </div>
        <div className="card flex w-full max-w-xs flex-col gap-2 p-5 text-left text-sm font-semibold">
          <div>🃏 本轮卡片：{questions.length} 张</div>
          <div>✅ 答对：{knownCount} 个</div>
          <div>❌ 答错：{questions.length - knownCount} 个（已加入复习）</div>
          <div>🪙 本轮金币：+{coins}</div>
          {allDone && <div className="text-mint">回首页可以领取今日任务奖励</div>}
        </div>
        <div className="flex gap-3">
          <button className="btn btn-ghost" onClick={() => navigate(planMode ? '/' : '/topics')}>
            {planMode ? '回首页' : '返回主题'}
          </button>
          <button className="btn btn-candy" onClick={() => navigate('/')}>回首页</button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col gap-4">
      <CoinBurst trigger={burst} />
      {/* 顶部 */}
      <div className="flex items-center gap-3">
        <button
          className="btn btn-ghost !px-3 !py-2"
          onClick={() => navigate(planMode ? '/' : '/topics')}
          aria-label="返回"
        >
          ←
        </button>
        <div className="flex-1">
          <div className="flex items-center gap-2 font-bold">
            {planMode && <span className="rounded-full bg-candy-light px-2 py-0.5 text-xs">今日任务</span>}
            <span>{name}</span>
          </div>
          <div className="flex h-2.5 overflow-hidden rounded-full bg-candy-light">
            <div
              className="bg-candy transition-all"
              style={{ width: `${(qi / Math.max(questions.length, 1)) * 100}%` }}
            />
          </div>
        </div>
        <div className="text-sm font-extrabold text-ink-soft">
          {qi + 1}/{questions.length}
        </div>
        <button
          className={`btn !px-3 !py-2 text-xl ${fav ? 'btn-candy' : 'btn-ghost'}`}
          onClick={() => word && void toggleFavorite(word.id)}
          aria-label="收藏"
        >
          {fav ? '❤️' : '🤍'}
        </button>
      </div>

      {/* 题干：英文 + 音标 + 发音 */}
      <div className="flex flex-1 flex-col justify-center">
        <div className="card mx-auto flex w-full max-w-md flex-col items-center gap-3 p-6 text-center">
          <div data-testid="learn-word" className="text-4xl font-extrabold tracking-wide">
            {word?.english}
          </div>
          <div className="phonetic text-lg">/{word?.phonetic ?? ''}/</div>
          <button
            className="btn btn-sunny mt-2 !px-4 !py-2 text-base"
            onClick={() => word && speak(word.english)}
            aria-label="播放发音"
          >
            🔊 发音
          </button>
          <div className="text-xs text-ink-soft">选出正确的词义</div>
        </div>
      </div>

      <AutoSpeak text={word?.english ?? ''} />

      {/* 选项 */}
      <div className="grid grid-cols-2 gap-3">
        {question?.options.map((opt, i) => {
          const showRight = picked !== null && i === question.correctIndex
          const showWrong = picked === i && i !== question.correctIndex
          return (
            <motion.button
              key={opt + i}
              data-testid="learn-option"
              whileTap={{ scale: picked === null ? 0.96 : 1 }}
              onClick={() => void pick(i)}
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

      {picked !== null && question && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center justify-between gap-3"
        >
          <div className="text-sm font-bold text-ink-soft">
            {word?.english} = {question.options[question.correctIndex]}
          </div>
          <button className="btn btn-candy" onClick={next}>
            {qi + 1 >= questions.length ? '看结果' : '下一词'}
          </button>
        </motion.div>
      )}
      <div className="pb-2" />
    </div>
  )
}

// 切到新卡片时自动播放发音（需在用户已与页面交互后，浏览器才允许）
function AutoSpeak({ text }: { text: string }) {
  useEffect(() => {
    if (text) {
      const t = setTimeout(() => speak(text), 250)
      return () => clearTimeout(t)
    }
  }, [text])
  return null
}
