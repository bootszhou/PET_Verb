import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import CoinBurst from '../components/CoinBurst'
import Mascot from '../components/Mascot'
import ProgressRing from '../components/ProgressRing'
import { useUserStore, chestReward, todayStr } from '../stores/userStore'
import { useTaskStore } from '../stores/taskStore'
import { useVocabStore } from '../stores/vocabStore'

export default function Home() {
  const profile = useUserStore((s) => s.profile)
  const claimChest = useUserStore((s) => s.claimChest)
  const today = useTaskStore((s) => s.today)
  const stats = useVocabStore((s) => s.stats)

  const [chestOpen, setChestOpen] = useState(false)
  const [chestGain, setChestGain] = useState(0)
  const [burst, setBurst] = useState(0)

  const chestTomorrow = chestReward(profile.streakDays, todayStr())
  const chestClaimed = profile.chestDate === todayStr()

  async function openChest() {
    if (chestClaimed) return
    const reward = await claimChest()
    if (reward > 0) {
      setChestGain(reward)
      setChestOpen(true)
      setBurst((b) => b + 1)
    }
  }

  const s = stats()
  const learnedPct = s.total ? Math.round((s.learned / s.total) * 100) : 0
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

      {/* 吉祥物 + 今日任务（点击进入今日任务） */}
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
        <Link
          to="/daily"
          data-testid="daily-task-card"
          className="card relative block overflow-hidden bg-gradient-to-br from-candy-light to-grape-light p-5"
        >
          <div className="flex items-center gap-4">
            <div className="flex shrink-0 flex-col items-center gap-1.5">
              <div className="whitespace-nowrap rounded-2xl border-2 border-white bg-white/90 px-2.5 py-1 text-xs font-bold shadow">
                {today?.isDone ? '🎉 任务完成啦！' : `加油！再学 ${learnLeft} 个新词`}
              </div>
              <Mascot size={84} mood={today?.isDone ? 'excited' : 'happy'} />
            </div>
            <div className="flex-1">
              <div className="mb-1 flex items-center justify-between">
                <div className="title-md">今日任务</div>
                <span className="text-xs font-bold text-ink-soft">
                  {today?.isDone ? '已完成' : today?.topic ? '继续 ›' : '去选择 ›'}
                </span>
              </div>
              {today?.topic && (
                <div className="mb-1.5 text-xs font-bold text-candy-dark">📖 {today.topic}</div>
              )}
              <div className="flex flex-col gap-1.5 text-sm font-semibold">
                <div className="flex items-center gap-2">
                  <span>🌱 新学 {today?.completedLearn ?? 0}/{today?.targetLearn ?? 10}</span>
                  {learnLeft === 0 && <span className="text-mint">✓</span>}
                </div>
                <div className="flex h-2.5 overflow-hidden rounded-full bg-white">
                  <div
                    className="bg-candy transition-all"
                    style={{
                      width: `${Math.min(((today?.completedLearn ?? 0) / Math.max(today?.targetLearn ?? 1, 1)) * 100, 100)}%`,
                    }}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span>🔄 复习 {today?.completedReview ?? 0}/{today?.targetReview ?? 20}</span>
                  {reviewLeft === 0 && <span className="text-mint">✓</span>}
                </div>
                <div className="flex h-2.5 overflow-hidden rounded-full bg-white">
                  <div
                    className="bg-bubbl transition-all"
                    style={{
                      width: `${Math.min(((today?.completedReview ?? 0) / Math.max(today?.targetReview ?? 1, 1)) * 100, 100)}%`,
                    }}
                  />
                </div>
                <div className="text-xs text-ink-soft">
                  ✅ 测验一次：{today?.quizDone ? '已完成' : '待完成'}
                  {today?.isDone && !today.rewardClaimed && ' · 🎁 奖励可领'}
                  {today?.rewardClaimed && ' · 奖励已领'}
                </div>
              </div>
            </div>
          </div>
        </Link>
      </motion.div>

      {/* 快捷入口 */}
      <div className="grid grid-cols-2 gap-3">
        {[
          { to: '/topics', emoji: '📖', label: '主题学习', color: 'bg-mint-light' },
          { to: '/quiz', emoji: '🎯', label: '趣味测验', color: 'bg-sunny-light' },
          { to: '/spell', emoji: '✏️', label: '拼写挑战', color: 'bg-grape-light' },
          { to: '/dictation', emoji: '📝', label: '听写模式', color: 'bg-bubbl-light' },
        ].map((c) => (
          <Link key={c.to} to={c.to} className={`card flex items-center gap-3 p-4 ${c.color}`}>
            <span className="text-3xl">{c.emoji}</span>
            <span className="text-sm font-bold">{c.label}</span>
          </Link>
        ))}
      </div>

      {/* 每日宝箱 */}
      <CoinBurst trigger={burst} />
      <motion.button
        whileTap={{ scale: chestClaimed ? 1 : 0.98 }}
        data-testid="daily-chest"
        onClick={() => void openChest()}
        disabled={chestClaimed}
        className={`card flex items-center gap-4 p-4 text-left ${
          chestClaimed ? 'opacity-70' : 'bg-gradient-to-r from-sunny-light to-candy-light'
        }`}
      >
        <motion.span
          animate={chestClaimed ? {} : { rotate: [0, -10, 10, 0], scale: [1, 1.1, 1] }}
          transition={{ repeat: Infinity, duration: 2.4 }}
          className="text-4xl"
        >
          {chestClaimed ? '📭' : '🎁'}
        </motion.span>
        <span className="flex-1">
          <span className="block font-bold">{chestClaimed ? '今日宝箱已领取' : '每日宝箱待领取'}</span>
          <span className="block text-xs text-ink-soft">
            {chestClaimed ? '明天再来开一个' : `最高 ${chestTomorrow} 🪙 · 连续打卡越多给得越多`}
          </span>
        </span>
        {!chestClaimed && <span className="text-ink-soft">›</span>}
      </motion.button>

      {chestOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-6"
          onClick={() => setChestOpen(false)}
        >
          <motion.div
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="card flex w-full max-w-xs flex-col items-center gap-3 p-6 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-6xl">🪙</div>
            <div className="title-md">宝箱开启！</div>
            <div className="text-3xl font-extrabold text-candy-dark">+{chestGain} 金币</div>
            <button className="btn btn-candy w-full" onClick={() => setChestOpen(false)}>收下</button>
          </motion.div>
        </div>
      )}

      {/* 总进度 */}
      <div className="card flex items-center gap-4 p-5">
        <ProgressRing value={s.learned} total={s.total} size={86} stroke={10}>
          <span className="text-sm font-extrabold">{learnedPct}%</span>
        </ProgressRing>
        <div className="flex-1">
          <div className="title-md">词汇总进度</div>
          <div className="mt-1 text-sm text-ink-soft">
            已学 {s.learned} / {s.total} 词 · 已掌握 {s.mastered} 词
          </div>
          <div className="mt-1 text-sm text-ink-soft">通关主题 {s.topicsCleared} / 23 个</div>
        </div>
      </div>
    </div>
  )
}
