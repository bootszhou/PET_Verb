import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import ProgressRing from '../components/ProgressRing'
import { topicEmojiMap } from '../data/topicEmoji'
import { buildDailyPlan, topicCounts } from '../services/dailyPlan'
import { useTaskStore } from '../stores/taskStore'
import { useUserStore } from '../stores/userStore'
import { useVocabStore } from '../stores/vocabStore'

export default function Topics() {
  const words = useVocabStore((s) => s.words)
  const progress = useVocabStore((s) => s.progress)
  const profile = useUserStore((s) => s.profile)
  const today = useTaskStore((s) => s.today)
  const setPlan = useTaskStore((s) => s.setPlan)
  const navigate = useNavigate()
  const [query, setQuery] = useState('')

  const emojis = useMemo(() => topicEmojiMap(words), [words])
  const target = profile.dailyTargetLearn || 10

  const summaries = useMemo(() => {
    const names = new Set(words.map((w) => w.category))
    return [...names].map((name) => {
      const c = topicCounts(words, progress, name)
      return {
        name,
        emoji: emojis.get(name) ?? '📘',
        total: c.total,
        remaining: c.remaining,
        learned: c.total - c.remaining,
      }
    })
  }, [words, progress, emojis])

  const filtered = query ? summaries.filter((s) => s.name.includes(query)) : summaries

  /** 选主题 = 按今日目标分配今天的单词，然后回到今日任务开始 */
  async function chooseTopic(name: string) {
    // 今天已学完：只带去今日任务页看，不再分配新词
    if (today?.isDone) {
      navigate('/daily')
      return
    }
    // 已经是今天的主题且还没学完：直接接着学
    if (today?.topic === name && today.plan.some((id) => !today.done.includes(id))) {
      navigate(`/learn/${encodeURIComponent(name)}?plan=1`)
      return
    }
    await setPlan(name, buildDailyPlan(words, progress, name, target))
    navigate('/daily')
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="title-lg">📚 主题词书</div>
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="搜索主题…"
        className="card w-full px-4 py-3 font-semibold outline-none placeholder:text-ink-soft/60"
      />
      {today && !today.isDone && (
        <div className="rounded-2xl bg-sunny-light/70 px-4 py-2.5 text-xs font-semibold text-ink-soft">
          🎯 今天的目标是 {target} 个新词，选好主题后会自动分配
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {filtered.map((s, i) => {
          const isToday = today?.topic === s.name && !today?.isDone
          return (
            <motion.button
              key={s.name}
              data-testid="topic-card"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => void chooseTopic(s.name)}
              className={`card relative flex h-full flex-col items-center gap-2 p-4 text-center ${
                isToday ? 'ring-2 ring-candy' : ''
              }`}
            >
              {isToday && (
                <span className="absolute right-1.5 top-1.5 rounded-full bg-candy px-1.5 py-0.5 text-[10px] font-bold text-white">
                  今日
                </span>
              )}
              <div className="text-4xl">{s.emoji}</div>
              <div className="w-full truncate font-bold" title={s.name}>{s.name}</div>
              <ProgressRing
                value={s.learned}
                total={s.total}
                size={54}
                stroke={6}
                color={s.learned === s.total ? '#6FC7B7' : '#FF8FA3'}
              >
                <span className="text-[10px] font-extrabold">{s.learned}/{s.total}</span>
              </ProgressRing>
              <div className="text-xs text-ink-soft">
                {s.remaining === 0 ? '已学完' : `剩 ${s.remaining} 个`}
              </div>
            </motion.button>
          )
        })}
      </div>
      {filtered.length === 0 && <div className="py-10 text-center text-ink-soft">没有找到这个主题 😅</div>}
    </div>
  )
}
