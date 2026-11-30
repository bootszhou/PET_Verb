import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Mascot from '../components/Mascot'
import { db } from '../db'
import { useVocabActions } from '../hooks/useVocabActions'
import { useUserStore, AVATARS } from '../stores/userStore'
import { useVocabStore } from '../stores/vocabStore'

const GOAL_OPTIONS = [5, 10, 15, 20, 30]

export default function Profile() {
  const navigate = useNavigate()
  const profile = useUserStore((s) => s.profile)
  const setNickname = useUserStore((s) => s.setNickname)
  const setAvatar = useUserStore((s) => s.setAvatar)
  const setDailyTargets = useUserStore((s) => s.setDailyTargets)
  const stats = useVocabStore((s) => s.stats)
  const { mistakeCount, favoriteCount } = useVocabActions()

  const [name, setName] = useState(profile.nickname)
  const [confirmClear, setConfirmClear] = useState(false)

  const s = stats()

  async function exportData() {
    const data = {
      exportedAt: new Date().toISOString(),
      profile: await db.profile.toArray(),
      progress: await db.progress.toArray(),
      tasks: await db.tasks.toArray(),
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `pet-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function importData(file: File) {
    const text = await file.text()
    const data = JSON.parse(text) as {
      profile?: { id?: number; nickname: string; avatarId: string; coins: number; streakDays: number; unlockedBadges: string[]; themeColor: string; dailyTargetLearn: number; dailyTargetReview: number; lastStudyDate?: string }[]
      progress?: { wordId: string; status: 'new' | 'learning' | 'review' | 'mastered'; mistakeCount: number; favorite: boolean; correctCount: number; seenCount: number; lastReviewAt?: number; nextReviewAt?: number }[]
      tasks?: { date: string; targetLearn: number; targetReview: number; completedLearn: number; completedReview: number; quizDone: boolean; isDone: boolean }[]
    }
    if (data.profile?.length) {
      const rows = data.profile.map(({ id: _id, ...rest }) => rest)
      await db.profile.clear()
      await db.profile.bulkPut(rows)
    }
    if (data.progress) {
      await db.progress.clear()
      await db.progress.bulkPut(data.progress)
    }
    if (data.tasks) {
      await db.tasks.clear()
      await db.tasks.bulkPut(data.tasks)
    }
    location.reload()
  }

  async function clearAll() {
    await db.delete()
    localStorage.clear()
    location.reload()
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="title-lg">👤 个人中心</div>

      {/* 资料卡 */}
      <div className="card flex items-center gap-4 p-5">
        <Mascot size={72} mood="happy" />
        <div className="flex-1">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => void setNickname(name.trim() || '小学霸')}
            maxLength={12}
            className="w-full rounded-xl bg-cream px-3 py-2 text-lg font-extrabold outline-none"
          />
          <div className="mt-1 text-xs text-ink-soft">连续学习 🔥 {profile.streakDays} 天 · 🪙 {profile.coins}</div>
        </div>
      </div>

      {/* 头像选择 */}
      <div>
        <div className="title-md mb-2">换个头像</div>
        <div className="card flex flex-wrap gap-2 p-4">
          {AVATARS.slice(0, 4).map((a) => (
            <button
              key={a}
              onClick={() => void setAvatar(a)}
              className={`rounded-2xl p-2 text-3xl ${profile.avatarId === a ? 'bg-candy-light' : 'bg-cream'}`}
            >
              {a}
            </button>
          ))}
        </div>
      </div>

      {/* 学习统计 */}
      <div className="card grid grid-cols-3 gap-3 p-4 text-center">
        {[
          { label: '已学单词', value: s.learned, emoji: '🌱' },
          { label: '已掌握', value: s.mastered, emoji: '🌟' },
          { label: '总词汇量', value: s.total, emoji: '📖' },
          { label: '通关主题', value: s.topicsCleared, emoji: '🏅' },
          { label: '错题数量', value: mistakeCount, emoji: '📝' },
          { label: '收藏单词', value: favoriteCount, emoji: '❤️' },
        ].map((it) => (
          <div key={it.label} className="rounded-2xl bg-cream p-3">
            <div className="text-2xl">{it.emoji}</div>
            <div className="text-xl font-extrabold">{it.value}</div>
            <div className="text-xs text-ink-soft">{it.label}</div>
          </div>
        ))}
      </div>

      {/* 每日目标 */}
      <div>
        <div className="title-md mb-2">🎯 每日目标</div>
        <div className="card flex flex-col gap-3 p-4">
          <div>
            <div className="mb-1 text-sm font-bold">新学单词（个/天）</div>
            <div className="flex gap-2">
              {GOAL_OPTIONS.map((n) => (
                <button
                  key={n}
                  onClick={() => void setDailyTargets(n, profile.dailyTargetReview)}
                  className={`btn flex-1 !px-0 text-sm ${profile.dailyTargetLearn === n ? 'btn-candy' : 'btn-ghost'}`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="mb-1 text-sm font-bold">复习单词（个/天）</div>
            <div className="flex gap-2">
              {GOAL_OPTIONS.map((n) => (
                <button
                  key={n}
                  onClick={() => void setDailyTargets(profile.dailyTargetLearn, n)}
                  className={`btn flex-1 !px-0 text-sm ${profile.dailyTargetReview === n ? 'btn-grape' : 'btn-ghost'}`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 数据管理 */}
      <div>
        <div className="title-md mb-2">💾 数据管理</div>
        <div className="card flex flex-col gap-2 p-4">
          <button className="btn btn-mint w-full" onClick={() => void exportData()}>📤 导出学习数据</button>
          <label className="btn btn-ghost w-full cursor-pointer">
            📥 导入学习数据
            <input
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void importData(f)
              }}
            />
          </label>
          {!confirmClear ? (
            <button className="btn btn-ghost w-full !text-candy-dark" onClick={() => setConfirmClear(true)}>🗑️ 清除全部数据</button>
          ) : (
            <div className="flex gap-2">
              <button className="btn btn-ghost flex-1" onClick={() => setConfirmClear(false)}>再想想</button>
              <button className="btn btn-candy flex-1" onClick={() => void clearAll()}>确认清除！</button>
            </div>
          )}
        </div>
      </div>

      <button className="pb-2 text-center text-xs font-bold text-ink-soft" onClick={() => navigate('/rewards')}>
        去奖励页看看徽章 →
      </button>
    </div>
  )
}
