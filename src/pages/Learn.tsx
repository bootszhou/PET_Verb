import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import FlashCard from '../components/FlashCard'
import CoinBurst from '../components/CoinBurst'
import Mascot from '../components/Mascot'
import { useVocabStore } from '../stores/vocabStore'
import { useTaskStore } from '../stores/taskStore'
import { useUserStore } from '../stores/userStore'
import { speak } from '../services/speech'
import type { Word } from '../types'

type Phase = 'study' | 'done'

export default function Learn() {
  const { category = '' } = useParams()
  const navigate = useNavigate()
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

  const [index, setIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [phase, setPhase] = useState<Phase>('study')
  const [knownCount, setKnownCount] = useState(0)
  const [burst, setBurst] = useState(0)
  const coinsRef = useRef(0)

  const word = deck[index]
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

  async function answer(known: boolean) {
    if (!word) return
    await mark(word.id, known)
    void addLearn(1)
    if (known) {
      setKnownCount((k) => k + 1)
      coinsRef.current += 2
      setBurst((b) => b + 1)
      void addCoins(2)
    }
    if (index + 1 >= deck.length) {
      setPhase('done')
    } else {
      setIndex((i) => i + 1)
      setFlipped(false)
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
          <div>😎 认识：{knownCount} 个</div>
          <div>🤔 不认识：{deck.length - knownCount} 个（已加入复习）</div>
          <div>🪙 本轮金币：+{coinsRef.current}</div>
        </div>
        <div className="flex gap-3">
          <button className="btn btn-ghost" onClick={() => navigate('/topics')}>返回主题</button>
          <button
            className="btn btn-candy"
            onClick={() => {
              setIndex(0)
              setFlipped(false)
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
            <div className="bg-candy transition-all" style={{ width: `${(index / deck.length) * 100}%` }} />
          </div>
        </div>
        <div className="text-sm font-extrabold text-ink-soft">{index + 1}/{deck.length}</div>
        <button
          className={`btn !px-3 !py-2 text-xl ${fav ? 'btn-candy' : 'btn-ghost'}`}
          onClick={() => word && void toggleFavorite(word.id)}
          aria-label="收藏"
        >
          {fav ? '❤️' : '🤍'}
        </button>
      </div>

      {/* 闪卡 */}
      <div className="flex flex-1 flex-col justify-center">
        {word && <FlashCard key={word.id} word={word} flipped={flipped} onFlip={() => setFlipped((f) => !f)} />}
      </div>

      {/* 自动发音一次 */}
      <AutoSpeak text={flipped ? '' : word?.english ?? ''} />

      {/* 操作按钮 */}
      <div className="grid grid-cols-2 gap-3">
        <button className="btn btn-mint !py-4 text-lg" onClick={() => void answer(true)}>
          😎 认识
        </button>
        <motion.button
          whileTap={{ x: [0, -6, 6, -4, 0] }}
          className="btn btn-candy !py-4 text-lg"
          onClick={() => void answer(false)}
        >
          🤔 不认识
        </motion.button>
      </div>
      <div className="pb-2 text-center text-xs text-ink-soft">点 🔊 听发音 · 点卡片看释义</div>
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
