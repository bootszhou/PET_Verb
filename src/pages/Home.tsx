import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import Mascot from '../components/Mascot'
import ProgressRing from '../components/ProgressRing'
import { useUserStore } from '../stores/userStore'
import { useTaskStore } from '../stores/taskStore'
import { useVocabStore } from '../stores/vocabStore'

export default function Home() {
  const profile = useUserStore((s) => s.profile)
  const today = useTaskStore((s) => s.today)
  const stats = useVocabStore((s) => s.stats)

  const learnedPct = stats().total ? Math.round((stats().learned / stats().total) * 100) : 0
  const learnLeft = today ? Math.max(today.targetLearn - today.completedLearn, 0) : 0
  const reviewLeft = today ? Math.max(today.targetReview - today.completedReview, 0) : 0
  const hour = new Date().getHours()
  const greet = hour < 12 ? '早上好' : hour < 18 ? '下午好' : '晚上好'

  return (
    <div className="flex flex-col gap-4">
      {/* 顶部问候 */}
      <div className="flex items-center justify-between">
        <div>
          <div className="text-sm text-ink-soft">{greet}，</div>
          <div className="title-lg">
            {profile.avatarId} {profile.nickname}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="card flex items-center gap-1 !rounded-2xl px-3 py-2 text-sm font-extrabold">
            🔥 {profile.streakDays}
          </div>
          <div className="card flex items-center gap-1 !rounded-2xl px-3 py-2 text-sm font-extrabold">
            🪙 {profile.coins}
          </div>
        </div>
      </div>

      {/* 吉祥物 + 今日任务 */}
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="card relative overflow-hidden bg-gradient-to-br from-candy-light to-grape-light p-5">
        <div className="flex items-center gap-4">
          <div className="flex shrink-0 flex-col items-center gap-1.5">
            <div className="whitespace-nowrap rounded-2xl border-2 border-white bg-white/90 px-2.5 py-1 text-xs font-bold shadow">
              {today?.isDone ? '🎉 任务完成啦！' : `加油！再学 ${learnLeft} 个新词`}
            </div>
            <Mascot size={84} mood={today?.isDone ? 'excited' : 'happy'} />
          </div>
          <div className="flex-1">
            <div className="title-md mb-2">今日任务</div>
            <div className="flex flex-col gap-1.5 text-sm font-semibold">
              <div className="flex items-center gap-2">
                <span>🌱 新学 {today?.completedLearn ?? 0}/{today?.targetLearn ?? 10}</span>
                {learnLeft === 0 && <span className="text-mint">✓</span>}
              </div>
              <div className="flex h-2.5 overflow-hidden rounded-full bg-white">
                <div className="bg-candy transition-all" style={{ width: `${Math.min(((today?.completedLearn ?? 0) / Math.max(today?.targetLearn ?? 1, 1)) * 100, 100)}%` }} />
              </div>
              <div className="flex items-center gap-2">
                <span>🔄 复习 {today?.completedReview ?? 0}/{today?.targetReview ?? 20}</span>
                {reviewLeft === 0 && <span className="text-mint">✓</span>}
              </div>
              <div className="flex h-2.5 overflow-hidden rounded-full bg-white">
                <div className="bg-bubbl transition-all" style={{ width: `${Math.min(((today?.completedReview ?? 0) / Math.max(today?.targetReview ?? 1, 1)) * 100, 100)}%` }} />
              </div>
              <div className="text-xs text-ink-soft">✅ 测验一次：{today?.quizDone ? '已完成' : '待完成'} · 全部完成 +20 🪙</div>
            </div>
          </div>
        </div>
      </motion.div>

      {/* 快捷入口 */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { to: '/topics', emoji: '📖', label: '主题学习', color: 'bg-mint-light' },
          { to: '/quiz', emoji: '🎯', label: '趣味测验', color: 'bg-sunny-light' },
          { to: '/spell', emoji: '✏️', label: '拼写挑战', color: 'bg-grape-light' },
        ].map((c) => (
          <Link key={c.to} to={c.to} className={`card flex flex-col items-center gap-1 p-4 ${c.color}`}>
            <span className="text-3xl">{c.emoji}</span>
            <span className="text-sm font-bold">{c.label}</span>
          </Link>
        ))}
      </div>

      {/* 总进度 */}
      <div className="card flex items-center gap-4 p-5">
        <ProgressRing value={stats().learned} total={stats().total} size={86} stroke={10}>
          <span className="text-sm font-extrabold">{learnedPct}%</span>
        </ProgressRing>
        <div className="flex-1">
          <div className="title-md">词汇总进度</div>
          <div className="mt-1 text-sm text-ink-soft">
            已学 {stats().learned} / {stats().total} 词 · 已掌握 {stats().mastered} 词
          </div>
          <div className="mt-1 text-sm text-ink-soft">通关主题 {stats().topicsCleared} / 23 个</div>
        </div>
      </div>
    </div>
  )
}
