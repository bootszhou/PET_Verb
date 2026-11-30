import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Mascot from '../components/Mascot'
import { db } from '../db'
import { useVocabActions } from '../hooks/useVocabActions'
import { AVATARS, useUserStore } from '../stores/userStore'
import { useVocabStore } from '../stores/vocabStore'
import type { DailyTask, UserProfile, UserProgress } from '../types'

const GOAL_OPTIONS = [5, 10, 15, 20, 30]
const MAX_USERS = 8

export default function Profile() {
  const navigate = useNavigate()
  const profile = useUserStore((s) => s.profile)
  const profiles = useUserStore((s) => s.profiles)
  const activeUid = useUserStore((s) => s.activeUid)
  const setNickname = useUserStore((s) => s.setNickname)
  const setAvatar = useUserStore((s) => s.setAvatar)
  const setDailyTargets = useUserStore((s) => s.setDailyTargets)
  const createUser = useUserStore((s) => s.createUser)
  const deleteUser = useUserStore((s) => s.deleteUser)
  const stats = useVocabStore((s) => s.stats)
  const { mistakeCount, favoriteCount } = useVocabActions()

  const [name, setName] = useState(profile.nickname)
  const [confirmClear, setConfirmClear] = useState(false)
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [newAvatar, setNewAvatar] = useState(AVATARS[1])
  const [deleting, setDeleting] = useState(false)

  const s = stats()

  /** 导出当前账户；带上账户元信息，方便跨设备恢复 */
  async function exportData() {
    const data = {
      exportedAt: new Date().toISOString(),
      schemaVersion: 2,
      profile: [profile],
      progress: await db.userProgress.where('uid').equals(profile.uid).toArray(),
      tasks: await db.userTasks.where('uid').equals(profile.uid).toArray(),
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `pet-${profile.nickname}-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  /**
   * 导入到当前账户。
   * 兼容两种文件：v2（带 profile[0].uid）与 v1（无 uid、profile 带自增 id）。
   * 无论哪种，数据都会改写成「当前账户的 uid」，不会串到别人身上。
   */
  async function importData(file: File) {
    const text = await file.text()
    const data = JSON.parse(text) as {
      profile?: Partial<UserProfile>[]
      progress?: Partial<UserProgress>[]
      tasks?: Partial<DailyTask>[]
    }
    if (!data.progress && !data.tasks && !data.profile) {
      throw new Error('文件里没有可导入的数据')
    }
    const uid = profile.uid

    if (data.profile?.length) {
      const src = data.profile[0]
      await useUserStore.getState().setNickname(src.nickname?.trim() || profile.nickname)
      const merged = useUserStore.getState().profile
      const restored: UserProfile = {
        ...merged,
        avatarId: src.avatarId ?? merged.avatarId,
        coins: typeof src.coins === 'number' ? src.coins : merged.coins,
        streakDays: typeof src.streakDays === 'number' ? src.streakDays : merged.streakDays,
        lastStudyDate: src.lastStudyDate ?? merged.lastStudyDate,
        unlockedBadges: src.unlockedBadges ?? merged.unlockedBadges,
        unlockedAvatars: src.unlockedAvatars ?? merged.unlockedAvatars,
        themeColor: src.themeColor ?? merged.themeColor,
        dailyTargetLearn: src.dailyTargetLearn ?? merged.dailyTargetLearn,
        dailyTargetReview: src.dailyTargetReview ?? merged.dailyTargetReview,
        totalCoinsEarned: src.totalCoinsEarned ?? merged.totalCoinsEarned,
        bestQuizScore: src.bestQuizScore ?? merged.bestQuizScore,
        totalReviews: src.totalReviews ?? merged.totalReviews,
        chestDate: src.chestDate ?? merged.chestDate,
      }
      await db.userProfiles.put(restored)
      useUserStore.setState({ profile: restored })
    }

    if (data.progress?.length) {
      const rows: UserProgress[] = data.progress.map((p) => ({
        uid,
        wordId: p.wordId as string,
        status: p.status ?? 'new',
        mistakeCount: p.mistakeCount ?? 0,
        favorite: Boolean(p.favorite),
        correctCount: p.correctCount ?? 0,
        seenCount: p.seenCount ?? 0,
        lastReviewAt: p.lastReviewAt,
        nextReviewAt: p.nextReviewAt,
      }))
      await db.userProgress.where('uid').equals(uid).delete()
      await db.userProgress.bulkPut(rows)
    }

    if (data.tasks?.length) {
      const rows: DailyTask[] = data.tasks.map((t) => ({
        uid,
        date: t.date as string,
        topic: (t.topic as string | null) ?? null,
        plan: (t.plan as string[]) ?? [],
        done: (t.done as string[]) ?? [],
        targetLearn: t.targetLearn ?? 10,
        targetReview: t.targetReview ?? 20,
        completedLearn: t.completedLearn ?? 0,
        completedReview: t.completedReview ?? 0,
        quizDone: Boolean(t.quizDone),
        isDone: Boolean(t.isDone),
        rewardClaimed: Boolean(t.rewardClaimed),
      }))
      await db.userTasks.where('uid').equals(uid).delete()
      await db.userTasks.bulkPut(rows)
    }

    location.reload()
  }

  /** 只清除当前账户的学习记录，其他账户不受影响 */
  async function clearAccount() {
    const uid = profile.uid
    await db.userProgress.where('uid').equals(uid).delete()
    await db.userTasks.where('uid').equals(uid).delete()
    await useUserStore.getState().setNickname(profile.nickname)
    const fresh: UserProfile = {
      ...profile,
      coins: 0,
      streakDays: 0,
      lastStudyDate: undefined,
      unlockedBadges: [],
      totalCoinsEarned: 0,
      bestQuizScore: 0,
      totalReviews: 0,
      chestDate: null,
    }
    await db.userProfiles.put(fresh)
    location.reload()
  }

  async function clearAll() {
    await db.delete()
    try {
      localStorage.clear()
    } catch {
      // 忽略
    }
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

      {/* 账号管理 */}
      <div>
        <div className="title-md mb-2">👥 账号管理</div>
        <div className="card flex flex-col gap-3 p-4">
          <div className="text-xs text-ink-soft">
            当前：<span className="font-extrabold text-ink">{profile.nickname}</span>
            {' · '}共 {profiles.length} 个账号
          </div>

          <div className="flex flex-wrap gap-2">
            {profiles.map((p) => (
              <button
                key={p.uid}
                onClick={() => {
                  if (p.uid === activeUid) return
                  void useUserStore.getState().switchUser(p.uid).then(() => navigate('/'))
                }}
                data-testid="account-chip"
                className={`flex items-center gap-1 rounded-2xl px-3 py-2 text-sm font-bold ${
                  p.uid === activeUid ? 'bg-candy-light text-ink' : 'bg-cream text-ink-soft'
                }`}
              >
                <span className="text-xl">{p.avatarId}</span>
                {p.nickname}
                {p.uid === activeUid && <span className="text-[10px]">当前</span>}
              </button>
            ))}
          </div>

          {!creating ? (
            <div className="flex gap-2">
              <button
                className="btn btn-mint flex-1 text-sm"
                onClick={() => setCreating(true)}
                disabled={profiles.length >= MAX_USERS}
                data-testid="profile-add-account"
              >
                ＋ 新建账号
              </button>
              {profiles.length > 1 && (
                <button className="btn btn-ghost !text-candy-dark text-sm" onClick={() => setDeleting(true)}>
                  删除当前
                </button>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-2 rounded-2xl bg-cream p-3">
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="名字"
                maxLength={12}
                className="w-full rounded-xl bg-white px-3 py-2 font-bold outline-none"
              />
              <div className="flex flex-wrap gap-1">
                {AVATARS.map((a) => (
                  <button
                    key={a}
                    onClick={() => setNewAvatar(a)}
                    className={`rounded-xl p-1.5 text-xl ${newAvatar === a ? 'bg-candy-light' : 'bg-white'}`}
                  >
                    {a}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <button className="btn btn-ghost flex-1 text-sm" onClick={() => setCreating(false)}>取消</button>
                <button
                  className="btn btn-candy flex-1 text-sm"
                  onClick={() => {
                    const n = newName
                    setCreating(false)
                    setNewName('')
                    void createUser(n, newAvatar).then(() => navigate('/'))
                  }}
                >
                  创建并切换
                </button>
              </div>
            </div>
          )}

          {deleting && (
            <div className="rounded-2xl bg-cream p-3">
              <div className="mb-2 text-sm font-bold">删除「{profile.nickname}」？进度和金币会一起消失。</div>
              <div className="flex gap-2">
                <button className="btn btn-ghost flex-1 text-sm" onClick={() => setDeleting(false)}>再想想</button>
                <button
                  className="btn btn-candy flex-1 text-sm"
                  onClick={() => {
                    const uid = activeUid
                    setDeleting(false)
                    if (uid) void deleteUser(uid)
                  }}
                >
                  确认删除
                </button>
              </div>
            </div>
          )}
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
          <div className="text-xs text-ink-soft">以下操作只影响当前账号「{profile.nickname}」</div>
          <button className="btn btn-mint w-full" onClick={() => void exportData()}>📤 导出当前账号</button>
          <label className="btn btn-ghost w-full cursor-pointer">
            📥 导入到当前账号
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
            <button className="btn btn-ghost w-full !text-candy-dark" onClick={() => setConfirmClear(true)}>
              🗑️ 清空当前账号记录
            </button>
          ) : (
            <div className="flex gap-2">
              <button className="btn btn-ghost flex-1" onClick={() => setConfirmClear(false)}>再想想</button>
              <button className="btn btn-candy flex-1" onClick={() => void clearAccount()}>确认清空！</button>
            </div>
          )}
          <button className="mt-1 text-xs font-bold text-ink-soft underline" onClick={() => void clearAll()}>
            删除全部账号与数据
          </button>
        </div>
      </div>

      <button className="pb-2 text-center text-xs font-bold text-ink-soft" onClick={() => navigate('/rewards')}>
        去奖励页看看徽章 →
      </button>
    </div>
  )
}
