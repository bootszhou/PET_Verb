import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import ProgressRing from '../components/ProgressRing'
import { useVocabStore } from '../stores/vocabStore'

// 给每个主题配一个 emoji（视觉区分，儿童友好）
const CAT_EMOJI = [
  '👗', '🎨', '📱', '🏫', '🎬', '🌍', '🍔', '💪', '🎮', '🏠',
  '🗣️', '💭', '🏢', '🌾', '🏙️', '🛎️', '🛒', '⚽', '🌲', '⏰',
  '✈️', '🌦️', '💼',
]

export default function Topics() {
  const words = useVocabStore((s) => s.words)
  const progress = useVocabStore((s) => s.progress)
  const [query, setQuery] = useState('')

  const summaries = useMemo(() => {
    const map = new Map<string, { total: number; learned: number; mastered: number; emoji: string }>()
    words.forEach((w, i) => {
      let s = map.get(w.category)
      if (!s) {
        s = { total: 0, learned: 0, mastered: 0, emoji: CAT_EMOJI[i] ?? '📘' }
        map.set(w.category, s)
      }
      s.total += 1
      const p = progress[w.id]
      if (p && p.status !== 'new') s.learned += 1
      if (p && p.status === 'mastered') s.mastered += 1
    })
    return [...map.entries()].map(([name, s]) => ({ name, ...s }))
  }, [words, progress])

  const filtered = query
    ? summaries.filter((s) => s.name.includes(query))
    : summaries

  return (
    <div className="flex flex-col gap-4">
      <div className="title-lg">📚 主题词书</div>
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="搜索主题…"
        className="card w-full px-4 py-3 font-semibold outline-none placeholder:text-ink-soft/60"
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {filtered.map((s, i) => (
          <motion.div key={s.name} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
            <Link to={`/learn/${encodeURIComponent(s.name)}`} className="card flex h-full flex-col items-center gap-2 p-4 text-center">
              <div className="text-4xl">{s.emoji}</div>
              <div className="w-full truncate font-bold" title={s.name}>{s.name}</div>
              <ProgressRing value={s.learned} total={s.total} size={54} stroke={6} color={s.learned === s.total ? '#6FC7B7' : '#FF8FA3'}>
                <span className="text-[10px] font-extrabold">{s.learned}/{s.total}</span>
              </ProgressRing>
              {s.mastered > 0 && <div className="text-xs text-ink-soft">已掌握 {s.mastered}</div>}
            </Link>
          </motion.div>
        ))}
      </div>
      {filtered.length === 0 && <div className="py-10 text-center text-ink-soft">没有找到这个主题 😅</div>}
    </div>
  )
}
