import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { topicEmojiMap } from '../data/topicEmoji'
import { buildDailyPlan, topicCounts } from '../services/dailyPlan'
import ProgressRing from '../components/ProgressRing'
import { useTaskStore } from '../stores/taskStore'
import { useUserStore } from '../stores/userStore'
import { useVocabStore } from '../stores/vocabStore'

/**
 * 今日任务的入口页：
 * - 有可用主题 → 展示今日要学的词数与主题，点开始进入学习
 * - 本主题剩下的词不够今天的目标 → 提示换一个主题
 * - 今日已学完 → 显示完成态与领取奖励，不再进入学习
 */
export default function Daily() {
  const navigate = useNavigate()
  const words = useVocabStore((s) => s.words)
  const progress = useVocabStore((s) => s.progress)
  const today = useTaskStore((s) => s.today)
  const setPlan = useTaskStore((s) => s.setPlan)
  const clearPlan = useTaskStore((s) => s.clearPlan)
  const claimReward = useTaskStore((s) => s.claimReward)
  const profile = useUserStore((s) => s.profile)

  const [busy, setBusy] = useState(false)
  // 点到的主题词不够今天的目标：先提示，不直接开课
  const [shortfall, setShortfall] = useState<{ topic: string; remaining: number } | null>(null)

  const emojis = useMemo(() => topicEmojiMap(words), [words])
  // 分配用的目标来自用户设置；today.targetLearn 会随实际分配量收窄，只用于展示
  const goal = profile.dailyTargetLearn || 10
  const target = goal

  // 所有还有剩余词汇的主题（按剩余量从多到少）
  const topics = useMemo(() => {
    const names = new Set(words.map((w) => w.category))
    return [...names]
      .map((n) => ({ name: n, emoji: emojis.get(n) ?? '📘', ...topicCounts(words, progress, n) }))
      .filter((t) => t.remaining > 0)
      .sort((a, b) => b.remaining - a.remaining)
  }, [words, progress, emojis])

  const current = today?.topic ?? null
  const currentCounts = current ? topicCounts(words, progress, current) : null
  // 今日已分配的计划词 + 当前主题剩余未学的词，是否够一天的量
  const plannedLeft = today ? today.plan.filter((id) => !today.done.includes(id)).length : 0
  const enoughForToday = plannedLeft > 0 || (currentCounts?.remaining ?? 0) >= target

  async function startWith(topic: string) {
    const left = topicCounts(words, progress, topic).remaining
    // 剩余不够今日目标时，先弹提示让用户确认或换主题
    if (left < target) {
      setShortfall({ topic, remaining: left })
      return
    }
    setShortfall(null)
    setBusy(true)
    // 只写计划，停在本页展示「今日目标 N 个 + 开始学习」，
    // 学习由用户点「开始学习」触发（符合「点击今日任务后开始学习」）
    await setPlan(topic, buildDailyPlan(words, progress, topic, target))
    setBusy(false)
  }

  /** 主题不够时确认「就学剩下的这几个」 */
  async function startPartial() {
    if (!shortfall) return
    setBusy(true)
    await setPlan(shortfall.topic, buildDailyPlan(words, progress, shortfall.topic, target))
    setShortfall(null)
    setBusy(false)
  }

  async function claim() {
    const gained = await claimReward()
    if (gained > 0) navigate('/')
  }

  // 今日已完成：锁住，不再继续学
  if (today?.isDone) {
    return (
      <div className="flex flex-col gap-4">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="card flex flex-col items-center gap-3 bg-gradient-to-br from-mint-light to-bubbl-light p-6 text-center"
        >
          <div className="text-5xl">🎉</div>
          <div className="title-lg">今日任务已完成</div>
          <div className="text-sm font-semibold text-ink-soft">
            {today.topic} · 今天这 {today.plan.length} 个新词都过了一遍
          </div>
          <div className="text-xs text-ink-soft">剩下的词明天再解锁，今天不用再学新词啦</div>

          {today.rewardClaimed ? (
            <div className="mt-1 rounded-2xl bg-white px-4 py-2 text-sm font-bold text-ink-soft">
              ✅ 今日奖励已领取
            </div>
          ) : (
            <motion.button
              whileTap={{ scale: 0.97 }}
              data-testid="claim-daily-reward"
              disabled={busy}
              onClick={() => void claim()}
              className="btn btn-candy mt-1 w-full max-w-xs"
            >
              🎁 领取今日奖励 +20 🪙
            </motion.button>
          )}
        </motion.div>

        <div className="grid grid-cols-2 gap-3">
          <button className="card flex items-center gap-3 bg-sunny-light p-4 text-left" onClick={() => navigate('/review')}>
            <span className="text-3xl">🔄</span>
            <span className="text-sm font-bold">去复习</span>
          </button>
          <button className="card flex items-center gap-3 bg-grape-light p-4 text-left" onClick={() => navigate('/quiz')}>
            <span className="text-3xl">🎯</span>
            <span className="text-sm font-bold">做个小测验</span>
          </button>
        </div>
      </div>
    )
  }

  // 还没选主题，或当前主题剩下的不够今天学 → 让用户挑
  if (!current || !enoughForToday) {
    const leftNow = currentCounts?.remaining ?? 0
    const notEnough = Boolean(current) && leftNow < target
    return (
      <div className="flex flex-col gap-4">
        <div className="title-lg">今天学哪个主题？</div>

        {/* 当前主题不够今日目标：提示换主题 */}
        {notEnough && !shortfall && (
          <div className="card flex items-start gap-3 border-2 !border-sunny bg-sunny-light/60 p-4">
            <span className="text-2xl">💡</span>
            <div className="text-sm font-semibold">
              「{current}」只剩 {leftNow} 个新词，不够今天的目标（{target} 个）。
              <div className="mt-1 text-xs text-ink-soft">请在下面选一个新主题继续。</div>
            </div>
          </div>
        )}

        {/* 点了某个不够的主题：确认弹层 */}
        {shortfall && (
          <div className="card flex flex-col gap-3 border-2 !border-sunny bg-sunny-light/70 p-4" data-testid="daily-shortfall">
            <div className="flex items-start gap-3">
              <span className="text-2xl">⚠️</span>
              <div className="text-sm font-semibold">
                「{shortfall.topic}」只剩 {shortfall.remaining} 个新词，不够今天的目标（{target} 个）。
                <div className="mt-1 text-xs text-ink-soft">先学掉这些，或者换一个主题。</div>
              </div>
            </div>
            <div className="flex gap-2">
              {shortfall.remaining > 0 && (
                <button
                  data-testid="daily-start-partial"
                  disabled={busy}
                  className="btn btn-candy flex-1 !py-2 !text-sm"
                  onClick={() => void startPartial()}
                >
                  就学这剩下 {shortfall.remaining} 个
                </button>
              )}
              <button
                data-testid="daily-pick-other"
                disabled={busy}
                className="btn btn-ghost flex-1 !py-2 !text-sm"
                onClick={() => setShortfall(null)}
              >
                换一个主题
              </button>
            </div>
          </div>
        )}

        <div className="text-sm text-ink-soft">
          每天按目标分配 {target} 个新词，学完今天就不再解锁新的
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {topics.map((t) => (
            <motion.button
              key={t.name}
              data-testid="daily-topic"
              whileTap={{ scale: 0.97 }}
              disabled={busy}
              onClick={() => void startWith(t.name)}
              className={`card flex h-full flex-col items-center gap-2 p-4 text-center ${
                shortfall?.topic === t.name ? 'ring-2 ring-sunny' : ''
              }`}
            >
              <div className="text-4xl">{t.emoji}</div>
              <div className="w-full truncate font-bold" title={t.name}>{t.name}</div>
              <ProgressRing value={t.total - t.remaining} total={t.total} size={54} stroke={6} color={t.remaining >= target ? '#6FC7B7' : '#FFD166'}>
                <span className="text-[10px] font-extrabold">{t.remaining}</span>
              </ProgressRing>
              <div className="text-xs text-ink-soft">
                {t.remaining >= target ? `可学 ${target} 个` : `仅剩 ${t.remaining} 个`}
              </div>
            </motion.button>
          ))}
        </div>

        {topics.length === 0 && (
          <div className="py-10 text-center text-ink-soft">所有主题都学完啦，去复习巩固一下吧 🎉</div>
        )}
      </div>
    )
  }

  // 已有可用计划：展示今天要学什么，点开始进入学习
  return (
    <div className="flex flex-col gap-4">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="card flex flex-col items-center gap-3 bg-gradient-to-br from-candy-light to-grape-light p-6 text-center"
      >
        <div className="text-5xl">{emojis.get(current ?? '') ?? '📘'}</div>
        <div className="title-lg">{current}</div>
        <div className="text-sm font-semibold text-ink-soft">
          今日目标 {plannedLeft || Math.min(target, currentCounts?.remaining ?? 0)} 个新词
        </div>
        <div className="flex h-2.5 w-full max-w-xs overflow-hidden rounded-full bg-white">
          <div
            className="bg-candy transition-all"
            style={{
              width: `${Math.min(((today?.done.length ?? 0) / Math.max(today?.plan.length ?? 1, 1)) * 100, 100)}%`,
            }}
          />
        </div>
        <div className="text-xs text-ink-soft">
          已过 {today?.done.length ?? 0} / {today?.plan.length ?? 0} 个
        </div>
        <motion.button
          whileTap={{ scale: 0.97 }}
          data-testid="start-daily-learn"
          disabled={busy}
          onClick={() => navigate(`/learn/${encodeURIComponent(current ?? '')}?plan=1`)}
          className="btn btn-candy mt-1 w-full max-w-xs"
        >
          {(today?.done.length ?? 0) > 0 ? '继续学习' : '开始学习'}
        </motion.button>
        <button
          className="text-xs font-semibold text-ink-soft underline"
          onClick={() => void clearPlan()}
        >
          换个主题
        </button>
      </motion.div>
    </div>
  )
}
