import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import CoinBurst from '../components/CoinBurst'
import { speak } from '../services/speech'
import { useVocabStore } from '../stores/vocabStore'
import { useTaskStore } from '../stores/taskStore'
import { useUserStore } from '../stores/userStore'
import type { Word } from '../types'

type Tab = 'due' | 'mistakes' | 'favorites'

const TABS: { id: Tab; emoji: string; label: string }[] = [
  { id: 'due', emoji: '⏰', label: '今日复习' },
  { id: 'mistakes', emoji: '📝', label: '错题本' },
  { id: 'favorites', emoji: '❤️', label: '收藏夹' },
]

export default function Review() {
  const dueWords = useVocabStore((s) => s.dueWords)
  const mistakeWords = useVocabStore((s) => s.mistakeWords)
  const favoriteWords = useVocabStore((s) => s.favoriteWords)
  const mark = useVocabStore((s) => s.mark)
  const addReview = useTaskStore((s) => s.addReview)
  const addReviews = useUserStore((s) => s.addReviews)
  const addCoins = useUserStore((s) => s.addCoins)

  const [tab, setTab] = useState<Tab>('due')
  const [active, setActive] = useState<Word | null>(null)
  const [revealed, setRevealed] = useState(false)
  const [burst, setBurst] = useState(0)

  // 直接从响应式数据派生（words/progress 变化时自动重算）
  const lists: Record<Tab, Word[]> = {
    due: dueWords(),
    mistakes: mistakeWords(),
    favorites: favoriteWords(),
  }

  async function answer(word: Word, known: boolean) {
    await mark(word.id, known)
    void addReview(1)
    void addReviews(1)
    if (known) {
      setBurst((b) => b + 1)
      void addCoins(2)
    }
    setActive(null)
    setRevealed(false)
  }

  const list = lists[tab]

  return (
    <div className="flex flex-col gap-4">
      <CoinBurst trigger={burst} />
      <div className="title-lg">🔄 复习中心</div>

      <div className="flex gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`btn flex-1 text-sm ${tab === t.id ? 'btn-candy' : 'btn-ghost'}`}
          >
            {t.emoji} {t.label}
            <span className="ml-1 rounded-full bg-white/40 px-1.5 text-xs">{lists[t.id].length}</span>
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <div className="card flex flex-col items-center gap-2 p-10 text-center">
          <span className="text-5xl">{tab === 'due' ? '🌤️' : tab === 'mistakes' ? '🎉' : '💗'}</span>
          <span className="font-bold text-ink-soft">
            {tab === 'due' && '今天没有待复习的单词，先去学新词吧！'}
            {tab === 'mistakes' && '太棒了，还没有错题！'}
            {tab === 'favorites' && '还没有收藏单词，学习时点 🤍 收藏难词'}
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {list.map((w) => (
            <button key={w.id} onClick={() => { setActive(w); setRevealed(false) }} className="card flex items-center justify-between gap-2 p-3 text-left">
              <span className="min-w-0">
                <span className="block truncate font-bold">{w.english}</span>
                <span className="block truncate text-xs text-ink-soft">{w.meaning}</span>
              </span>
              <span className="text-ink-soft">›</span>
            </button>
          ))}
        </div>
      )}

      {/* 复习弹层 */}
      <AnimatePresence>
        {active && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
            onClick={() => { setActive(null); setRevealed(false) }}
          >
            <motion.div
              initial={{ scale: 0.85, y: 24 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="card w-full max-w-sm p-6 text-center"
            >
              <div className="mb-1 text-xs font-bold text-ink-soft">{active.category}</div>
              <div className="text-3xl font-extrabold">{active.english}</div>
              <div className="phonetic mt-1">/{active.phonetic ?? ''}/</div>
              <button className="btn btn-sunny !px-4 !py-2 text-sm" onClick={() => speak(active.english)}>🔊 发音</button>

              {!revealed ? (
                <button className="btn btn-grape mt-4 w-full" onClick={() => setRevealed(true)}>显示释义</button>
              ) : (
                <>
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-3 rounded-2xl bg-mint-light p-3 text-2xl font-bold">
                    {active.meaning}
                  </motion.div>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <button className="btn btn-mint" onClick={() => void answer(active, true)}>😎 记得</button>
                    <button className="btn btn-candy" onClick={() => void answer(active, false)}>🤔 忘了</button>
                  </div>
                </>
              )}
              <button className="mt-3 text-xs font-bold text-ink-soft" onClick={() => { setActive(null); setRevealed(false) }}>关闭</button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
