import { create } from 'zustand'
import { db } from '../db'
import { migrateLegacy } from '../db/migrate'
import { applyTheme, restoreTheme, THEME_COLORS } from '../services/theme'
import { clearActiveUid, readActiveUid, uuid, writeActiveUid } from '../services/session'
import type { UserProfile } from '../types'

export const AVATARS = ['🦉', '🦊', '🐼', '🐱', '🐯', '🦁', '🐸', '🐰']
export { THEME_COLORS }

const DEFAULT_THEME = THEME_COLORS[0].hex
const MAX_USERS = 8

/** 新账户模板（uid / createdAt 在创建时填） */
function newProfile(uid: string, nickname: string, avatarId: string): UserProfile {
  const now = Date.now()
  return {
    uid,
    nickname,
    avatarId,
    createdAt: now,
    lastActiveAt: now,
    coins: 0,
    streakDays: 0,
    unlockedBadges: [],
    unlockedAvatars: [],
    themeColor: DEFAULT_THEME,
    dailyTargetLearn: 10,
    dailyTargetReview: 20,
    totalCoinsEarned: 0,
    bestQuizScore: 0,
    totalReviews: 0,
    chestDate: null,
    schemaVersion: 2,
    updatedAt: now,
    deleted: false,
  }
}

/** 尚无活动账户时的占位档案：页面仍可渲染，只是数值全 0 */
const PLACEHOLDER: UserProfile = { ...newProfile('', '小学霸', '🦉'), uid: '' }

/**
 * profile 写入串行队列。
 * 档案是「整条记录覆盖写」，而一次答题会同时触发 addCoins 与 recordStudyToday，
 * 两者若并发读旧快照再各自 put，后写的会把先写的金币覆盖掉（lost update）。
 * 所有档案写操作都排进同一条链，保证「读最新 → 改 → 写」不被打断。
 */
let profileQueue: Promise<unknown> = Promise.resolve()

function enqueueProfile<T>(fn: () => Promise<T>): Promise<T> {
  const next = profileQueue.then(fn, fn)
  profileQueue = next.catch(() => undefined)
  return next
}

/**
 * 账户切换钩子：vocabStore / taskStore 在这里登记「换人后重新加载」。
 * 用登记而不是直接 import，避免 userStore ↔ vocabStore 循环依赖。
 */
type UserChangeHandler = (uid: string | null) => Promise<void> | void
const userChangeHandlers: UserChangeHandler[] = []

export function onUserChange(fn: UserChangeHandler): void {
  userChangeHandlers.push(fn)
}

async function runUserChangeHandlers(uid: string | null): Promise<void> {
  for (const fn of userChangeHandlers) {
    try {
      await fn(uid)
    } catch {
      // 单个模块加载失败不应阻断切换
    }
  }
}

export function todayStr(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function yesterdayStr(): string {
  const d = new Date(Date.now() - 86400000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * 每日宝箱奖励：按「连续天数 + 当天日期」确定，同一天重复打开金额不变
 * （避免刷新页面反复摇奖），区间 10~40 金币。
 */
export function chestReward(streakDays: number, date: string): number {
  let h = 0
  for (const ch of `${date}#${streakDays}`) h = (h * 31 + ch.charCodeAt(0)) % 9973
  const base = 10 + (h % 16) // 10 ~ 25
  const streakBonus = Math.min(streakDays, 7) * 2 // 0 ~ 14
  return Math.min(base + streakBonus, 40)
}

/** 连续天数：昨天没学则清零 */
function refreshStreak(p: UserProfile): UserProfile {
  if (!p.lastStudyDate) return p
  const today = todayStr()
  if (p.lastStudyDate === today || p.lastStudyDate === yesterdayStr()) return p
  return { ...p, streakDays: 0 }
}

interface UserState {
  /** 全部未删除账户，按最近活动排序 */
  profiles: UserProfile[]
  /** 当前活动账户 uid；null 表示还没选人 */
  activeUid: string | null
  /** 当前账户档案（未选人时为占位） */
  profile: UserProfile
  hydrated: boolean
  /** 有多个账户、且本次会话还没选人 → 展示选择页 */
  needsSelect: boolean

  init: () => Promise<void>
  switchUser: (uid: string) => Promise<void>
  createUser: (nickname: string, avatarId: string) => Promise<void>
  deleteUser: (uid: string) => Promise<void>

  addCoins: (n: number) => Promise<void>
  spendCoins: (n: number) => boolean
  recordStudyToday: () => Promise<void>
  setNickname: (n: string) => Promise<void>
  setAvatar: (a: string) => Promise<void>
  setThemeColor: (c: string) => Promise<void>
  setDailyTargets: (learn: number, review: number) => Promise<void>
  unlockBadges: (ids: string[]) => Promise<string[]>
  setQuizScore: (score: number) => Promise<void>
  addReviews: (n: number) => Promise<void>
  claimChest: () => Promise<number>
  unlockAvatar: (avatar: string) => Promise<void>
}

export const useUserStore = create<UserState>((set, get) => {
  /** 统一的档案落地：先同步内存，再排队落库 */
  async function persist(updated: UserProfile): Promise<void> {
    set((s) => ({
      profile: s.activeUid === updated.uid ? updated : s.profile,
      profiles: s.profiles.map((p) => (p.uid === updated.uid ? updated : p)),
    }))
    await enqueueProfile(() => db.userProfiles.put({ ...updated, updatedAt: Date.now() }))
  }

  /** 以当前 profile 为底做一次改动并落库 */
  async function patchProfile(fn: (p: UserProfile) => UserProfile): Promise<void> {
    const { profile, activeUid } = get()
    if (!activeUid) return
    await persist(fn(profile))
  }

  async function enterUser(p: UserProfile): Promise<void> {
    const fresh = refreshStreak(p)
    writeActiveUid(fresh.uid)
    set({ activeUid: fresh.uid, profile: fresh, needsSelect: false })
    if (fresh.streakDays !== p.streakDays) {
      await persist({ ...fresh, updatedAt: Date.now() })
    }
    // 皮肤按账户档案恢复（不再读 localStorage，否则会串成上一个用户的颜色）
    applyTheme(fresh.themeColor || DEFAULT_THEME)
    await runUserChangeHandlers(fresh.uid)
  }

  async function loadProfiles(): Promise<UserProfile[]> {
    const all = await db.userProfiles.toArray()
    return all.filter((p) => !p.deleted).sort((a, b) => b.lastActiveAt - a.lastActiveAt)
  }

  return {
    profiles: [],
    activeUid: null,
    profile: PLACEHOLDER,
    hydrated: false,
    needsSelect: false,

    init: async () => {
      await migrateLegacy()
      let all = await loadProfiles()

      // 首次使用：自动建一个默认账户，保持「打开就能学」的体验
      if (all.length === 0) {
        const p = newProfile(uuid(), '小学霸', '🦉')
        await db.userProfiles.put(p)
        all = [p]
      }

      set({ profiles: all })

      if (all.length === 1) {
        await enterUser(all[0])
        set({ hydrated: true })
        return
      }

      // 多账户：本次会话未选人则先展示选择页
      const saved = readActiveUid()
      const target = saved ? all.find((p) => p.uid === saved) : undefined
      set({ hydrated: true, needsSelect: true, profile: target ?? PLACEHOLDER })
      applyTheme(restoreTheme(DEFAULT_THEME))
    },

    switchUser: async (uid) => {
      const all = await loadProfiles()
      const target = all.find((p) => p.uid === uid)
      if (!target) return
      const touched = { ...target, lastActiveAt: Date.now() }
      await db.userProfiles.put(touched)
      set({ profiles: all.map((p) => (p.uid === uid ? touched : p)) })
      await enterUser(touched)
    },

    createUser: async (nickname, avatarId) => {
      const all = await loadProfiles()
      if (all.length >= MAX_USERS) return
      const p = newProfile(uuid(), nickname.trim() || `学习者${all.length + 1}`, avatarId)
      await db.userProfiles.put(p)
      set({ profiles: [...all, p] })
      await enterUser(p)
    },

    deleteUser: async (uid) => {
      const all = await loadProfiles()
      const target = all.find((p) => p.uid === uid)
      if (!target) return
      // 墓碑标记：保留档案行，将来同步时别的设备能知道「这个人被删了」
      await db.userProfiles.put({ ...target, deleted: true, updatedAt: Date.now() })
      await db.userProgress.where('uid').equals(uid).delete()
      await db.userTasks.where('uid').equals(uid).delete()

      const rest = all.filter((p) => p.uid !== uid)
      set({ profiles: rest })

      // 删掉的不是当前账户：什么都不用变
      if (get().activeUid !== uid) return

      clearActiveUid()
      set({ activeUid: null, profile: PLACEHOLDER })
      await runUserChangeHandlers(null)

      if (rest.length === 0) {
        // 一个都不剩：重新建个默认账户，别把用户丢在空页面上
        const p = newProfile(uuid(), '小学霸', '🦉')
        await db.userProfiles.put(p)
        set({ profiles: [p] })
        await enterUser(p)
        return
      }
      if (rest.length === 1) {
        // 只剩一个人：直接进，不用再点一次
        await enterUser(rest[0])
        return
      }
      set({ needsSelect: true })
    },

    addCoins: async (n) => {
      const { profile, activeUid } = get()
      if (!activeUid) return
      const gained = Math.max(n, 0)
      await persist({
        ...profile,
        coins: profile.coins + n,
        totalCoinsEarned: profile.totalCoinsEarned + gained,
      })
    },

    spendCoins: (n) => {
      const { profile, activeUid } = get()
      if (!activeUid || profile.coins < n) return false
      void persist({ ...profile, coins: profile.coins - n })
      return true
    },

    recordStudyToday: async () => {
      const { profile, activeUid } = get()
      if (!activeUid) return
      const today = todayStr()
      if (profile.lastStudyDate === today) return
      const streak = profile.lastStudyDate === yesterdayStr() ? profile.streakDays + 1 : 1
      await persist({ ...profile, streakDays: streak, lastStudyDate: today })
    },

    setNickname: (nickname) => patchProfile((p) => ({ ...p, nickname })),
    setAvatar: (avatarId) => patchProfile((p) => ({ ...p, avatarId })),

    setThemeColor: async (themeColor) => {
      await patchProfile((p) => ({ ...p, themeColor }))
      applyTheme(themeColor)
    },

    setDailyTargets: (learn, review) =>
      patchProfile((p) => ({ ...p, dailyTargetLearn: learn, dailyTargetReview: review })),

    unlockBadges: async (ids) => {
      const { profile, activeUid } = get()
      if (!activeUid) return []
      const fresh = ids.filter((id) => !profile.unlockedBadges.includes(id))
      if (!fresh.length) return []
      await persist({ ...profile, unlockedBadges: [...profile.unlockedBadges, ...fresh] })
      return fresh
    },

    setQuizScore: async (score) => {
      const { profile, activeUid } = get()
      if (!activeUid) return
      if (score <= profile.bestQuizScore) return
      await persist({ ...profile, bestQuizScore: score })
    },

    addReviews: async (n) => {
      const { profile, activeUid } = get()
      if (!activeUid) return
      await persist({ ...profile, totalReviews: profile.totalReviews + n })
    },

    /** 领取每日宝箱；今天已领过返回 0 */
    claimChest: async () => {
      const { profile, activeUid } = get()
      if (!activeUid) return 0
      const today = todayStr()
      if (profile.chestDate === today) return 0
      const reward = chestReward(profile.streakDays, today)
      await persist({ ...profile, chestDate: today, coins: profile.coins + reward, totalCoinsEarned: profile.totalCoinsEarned + reward })
      return reward
    },

    unlockAvatar: async (avatar) => {
      const { profile } = get()
      if (profile.unlockedAvatars.includes(avatar)) return
      await patchProfile((p) => ({ ...p, unlockedAvatars: [...p.unlockedAvatars, avatar] }))
    },
  }
})
