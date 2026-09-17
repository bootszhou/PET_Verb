import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import CoinBurst from '../components/CoinBurst'
import Mascot from '../components/Mascot'
import { buildLearnQuestions } from '../services/quizEngine'
import { useVocabStore } from '../stores/vocabStore'
import { useTaskStore } from '../stores/taskStore'
import { useUserStore } from '../stores/userStore'
import { speak } from '../services/speech'
import type { Word } from '../types'

type Phase = 'study' | 'done'

export default function Learn() {
  const { category = '' } = useParams()
  const navigate = useNavigate()
  const words = useVocabStore((s) => s.words)
  const wordsOfCategory = useVocabStore((s) => s.wordsOfCategory)
  const progressOf = useVocabStore((s) => s.progressOf)
  const mark = useVocabStore((s) => s.mark)
  const toggleFavorite = useVocabStore((s) => s.toggleFavorite)
  const addLearn = useTaskStore((s) => s.addLearn)
  const addCoins = useUserStore((s) => s.addCoins)

  // 排序：没学过的优先，其次待复习，最后已掌握的
  const deck = useMemo<Word[]>(() => {
    const list = wordsOfCategory(decodeURIComponent(category))
    const rank = (w: Word): number => {
      const p = progressOf(w.id)
      if (!p || p.status === 'new') return 0
      if (p.nextReviewAt !== undefined && p.nextReviewAt <= Date.now()) return 1
      if (p.status === 'learning') return 2
      return 3
    }
    return [...list].sort((a, b) => rank(a) - rank(b))
  }, [wordsOfCategory, progressOf, category])

  // 整轮题目一次生成：每词 4 个词义选项（3 个同主题干扰项）
  const questions = useMemo(() => buildLearnQuestions(deck, words), [deck, words])

  const [index, setIndex] = useState(0)
  const [phase, setPhase] = useState<Phase>('study')
  const [picked, setPicked] = useState<number | null>(null)
  const [knownCount, setKnownCount] = useState(0)
  const [burst, setBurst] = useState(0)
  const coinsRef = useRef(0)

  const question = questions[index]
  const word = question?.word
  const fav = word ? (progressOf(word.id)?.favorite ?? false) : false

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
    void addLearn(1)
    if (known) {
      setKnownCount((k) => k + 1)
      coinsRef.current += 2
      setBurst((b) => b + 1)
      void addCoins(2)
    }
  }

  function next() {
    if (index + 1 >= questions.length) {
      setPhase('done')
    } else {
      setIndex((i) => i + 1)
      setPicked(null)
    }
  }

  if (phase === 'done') {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-5 text-center">
        <CoinBurst trigger={burst} />
        <Mascot size={96} mood="excited" bubble="太棒了！" />
        <div className="title-lg">完成「{decodeURIComponent(category)}」学习 🎉</div>
        <div className="card flex w-full max-w-xs flex-col gap-2 p-5 text-left text-sm font-semibold">
          <div>🃏 本轮卡片：{deck.length} 张</div>
          <div>✅ 答对：{knownCount} 个</div>
          <div>❌ 答错：{deck.length - knownCount} 个（已加入复习）</div>
          <div>🪙 本轮金币：+{coinsRef.current}</div>
        </div>
        <div className="flex gap-3">
          <button className="btn btn-ghost" onClick={() => navigate('/topics')}>返回主题</button>
          <button
            className="btn btn-candy"
            onClick={() => {
              setIndex(0)
              setPicked(null)
              setKnownCount(0)
              coinsRef.current = 0
              setPhase('study')
            }}
          >
            再学一遍
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col gap-4">
      <CoinBurst trigger={burst} />
      {/* 顶部 */}
      <div className="flex items-center gap-3">
        <button className="btn btn-ghost !px-3 !py-2" onClick={() => navigate('/topics')}>←</button>
        <div className="flex-1">
          <div className="font-bold">{decodeURIComponent(category)}</div>
          <div className="flex h-2.5 overflow-hidden rounded-full bg-candy-light">
            <div className="bg-candy transition-all" style={{ width: `${(index / questions.length) * 100}%` }} />
          </div>
        </div>
        <div className="text-sm font-extrabold text-ink-soft">{index + 1}/{questions.length}</div>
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
          <div data-testid="learn-word" className="text-4xl font-extrabold tracking-wide">{word?.english}</div>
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

      {/* 自动发音一次 */}
      <AutoSpeak text={word?.english ?? ''} />

      {/* 选项 */}
      <div className="grid grid-cols-2 gap-3">
        {question.options.map((opt, i) => {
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

      {picked !== null && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex items-center justify-between gap-3">
          <div className="text-sm font-bold text-ink-soft">
            {word?.english} = {question.options[question.correctIndex]}
          </div>
          <button className="btn btn-candy" onClick={next}>
            {index + 1 >= questions.length ? '看结果' : '下一词'}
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
