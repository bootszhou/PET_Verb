import { create } from 'zustand'
import { db } from '../db'
import { applyTheme, restoreTheme, THEME_COLORS } from '../services/theme'
import type { UserProfile } from '../types'

export const AVATARS = ['🦉', '🦊', '🐼', '🐱', '🐯', '🦁', '🐸', '🐰']
export { THEME_COLORS }

const DEFAULT_THEME = THEME_COLORS[0].hex

const DEFAULT_PROFILE: Omit<UserProfile, 'id'> = {
  nickname: '小学霸',
  avatarId: '🦉',
  coins: 0,
  streakDays: 0,
  unlockedBadges: [],
  themeColor: DEFAULT_THEME,
  dailyTargetLearn: 10,
  dailyTargetReview: 20,
}

const CHEST_KEY = 'pet.chestDate'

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

function todayStr(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function yesterdayStr(): string {
  const d = new Date(Date.now() - 86400000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function readChestDate(): string | null {
  try {
    return localStorage.getItem(CHEST_KEY)
  } catch {
    return null
  }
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

interface UserState {
  profile: UserProfile
  hydrated: boolean
  totalCoinsEarned: number
  bestQuizScore: number
  totalReviews: number
  chestDate: string | null

  init: () => Promise<void>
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
}

export const useUserStore = create<UserState>((set, get) => ({
  profile: { ...DEFAULT_PROFILE },
  hydrated: false,
  totalCoinsEarned: 0,
  bestQuizScore: 0,
  totalReviews: 0,
  chestDate: null,

  init: async () => {
    let p = await db.profile.toCollection().first()
    if (!p) {
      const id = await db.profile.add({ ...DEFAULT_PROFILE })
      p = { ...DEFAULT_PROFILE, id: id as number }
    }
    set({
      profile: p,
      hydrated: true,
      totalCoinsEarned: Number(localStorage.getItem('pet.totalCoinsEarned') ?? 0),
      bestQuizScore: Number(localStorage.getItem('pet.bestQuizScore') ?? 0),
      totalReviews: Number(localStorage.getItem('pet.totalReviews') ?? 0),
      chestDate: readChestDate(),
    })
    // 皮肤：优先 localStorage（更快），否则用档案里的主色
    const hex = restoreTheme(p.themeColor || DEFAULT_THEME)
    if (hex !== p.themeColor) {
      const updated = { ...p, themeColor: hex }
      await db.profile.put(updated)
      set({ profile: updated })
      p = updated
    }

    // 启动时刷新连续天数（昨天没学则清零）
    const today = todayStr()
    if (p.lastStudyDate) {
      if (p.lastStudyDate !== today && p.lastStudyDate !== yesterdayStr()) {
        const updated = { ...p, streakDays: 0 }
        await db.profile.put(updated)
        set({ profile: updated })
      }
    }
  },

  addCoins: async (n) => {
    const { profile } = get()
    const updated = { ...profile, coins: profile.coins + n }
    // 先同步更新内存态，再把落库排进队列：UI 立刻看到金币变化，
    // 且与 recordStudyToday 等并发写不会互相覆盖。
    set({ profile: updated })
    const total = get().totalCoinsEarned + Math.max(n, 0)
    localStorage.setItem('pet.totalCoinsEarned', String(total))
    set({ totalCoinsEarned: total })
    await enqueueProfile(() => db.profile.put(updated))
  },

  spendCoins: (n) => {
    const { profile } = get()
    if (profile.coins < n) return false
    const updated = { ...profile, coins: profile.coins - n }
    set({ profile: updated })
    void enqueueProfile(() => db.profile.put(updated))
    return true
  },

  recordStudyToday: async () => {
    const { profile } = get()
    const today = todayStr()
    if (profile.lastStudyDate === today) return
    const streak = profile.lastStudyDate === yesterdayStr() ? profile.streakDays + 1 : 1
    const updated = { ...profile, streakDays: streak, lastStudyDate: today }
    set({ profile: updated })
    await enqueueProfile(() => db.profile.put(updated))
  },

  setNickname: async (nickname) => {
    const updated = { ...get().profile, nickname }
    set({ profile: updated })
    await enqueueProfile(() => db.profile.put(updated))
  },

  setAvatar: async (avatarId) => {
    const updated = { ...get().profile, avatarId }
    set({ profile: updated })
    await enqueueProfile(() => db.profile.put(updated))
  },

  setThemeColor: async (themeColor) => {
    const updated = { ...get().profile, themeColor }
    set({ profile: updated })
    await enqueueProfile(() => db.profile.put(updated))
    applyTheme(themeColor)
  },

  setDailyTargets: async (learn, review) => {
    const updated = { ...get().profile, dailyTargetLearn: learn, dailyTargetReview: review }
    set({ profile: updated })
    await enqueueProfile(() => db.profile.put(updated))
  },

  unlockBadges: async (ids) => {
    const { profile } = get()
    const fresh = ids.filter((id) => !profile.unlockedBadges.includes(id))
    if (!fresh.length) return []
    const updated = { ...profile, unlockedBadges: [...profile.unlockedBadges, ...fresh] }
    set({ profile: updated })
    await enqueueProfile(() => db.profile.put(updated))
    return fresh
  },

  setQuizScore: async (score) => {
    const best = Math.max(get().bestQuizScore, score)
    localStorage.setItem('pet.bestQuizScore', String(best))
    set({ bestQuizScore: best })
  },

  addReviews: async (n) => {
    const total = get().totalReviews + n
    localStorage.setItem('pet.totalReviews', String(total))
    set({ totalReviews: total })
  },

  /** 领取每日宝箱；今天已领过返回 0 */
  claimChest: async () => {
    const today = todayStr()
    if (get().chestDate === today) return 0
    const reward = chestReward(get().profile.streakDays, today)
    try {
      localStorage.setItem(CHEST_KEY, today)
    } catch {
      // localStorage 不可写时仍允许本次领取
    }
    set({ chestDate: today })
    await get().addCoins(reward)
    return reward
  },
}))

export { todayStr, yesterdayStr }
