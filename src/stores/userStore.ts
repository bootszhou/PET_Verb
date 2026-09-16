import { create } from 'zustand'
import { db } from '../db'
import type { UserProfile } from '../types'

export const AVATARS = ['🦉', '🦊', '🐼', '🐱', '🐯', '🦁', '🐸', '🐰']
export const THEME_COLORS = [
  { id: 'candy', hex: '#FF8FA3', name: '樱花粉' },
  { id: 'mint', hex: '#6FC7B7', name: '薄荷绿' },
  { id: 'grape', hex: '#9A86F0', name: '葡萄紫' },
  { id: 'bubbl', hex: '#74C0FC', name: '泡泡蓝' },
]

const DEFAULT_PROFILE: Omit<UserProfile, 'id'> = {
  nickname: '小学霸',
  avatarId: '🦉',
  coins: 0,
  streakDays: 0,
  unlockedBadges: [],
  themeColor: '#FF8FA3',
  dailyTargetLearn: 10,
  dailyTargetReview: 20,
}

function todayStr(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

interface UserState {
  profile: UserProfile
  hydrated: boolean
  totalCoinsEarned: number
  bestQuizScore: number
  totalReviews: number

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
}

export const useUserStore = create<UserState>((set, get) => ({
  profile: { ...DEFAULT_PROFILE },
  hydrated: false,
  totalCoinsEarned: 0,
  bestQuizScore: 0,
  totalReviews: 0,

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
    })
    // 启动时刷新连续天数（昨天没学则清零）
    const today = todayStr()
    if (p.lastStudyDate) {
      const yesterday = new Date(Date.now() - 86400000)
      const yStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`
      if (p.lastStudyDate !== today && p.lastStudyDate !== yStr) {
        const updated = { ...p, streakDays: 0 }
        await db.profile.put(updated)
        set({ profile: updated })
      }
    }
  },

  addCoins: async (n) => {
    const { profile } = get()
    const updated = { ...profile, coins: profile.coins + n }
    await db.profile.put(updated)
    const total = get().totalCoinsEarned + Math.max(n, 0)
    localStorage.setItem('pet.totalCoinsEarned', String(total))
    set({ profile: updated, totalCoinsEarned: total })
  },

  spendCoins: (n) => {
    const { profile } = get()
    if (profile.coins < n) return false
    const updated = { ...profile, coins: profile.coins - n }
    void db.profile.put(updated)
    set({ profile: updated })
    return true
  },

  recordStudyToday: async () => {
    const { profile } = get()
    const today = todayStr()
    if (profile.lastStudyDate === today) return
    const yesterday = new Date(Date.now() - 86400000)
    const yStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`
    const streak = profile.lastStudyDate === yStr ? profile.streakDays + 1 : 1
    const updated = { ...profile, streakDays: streak, lastStudyDate: today }
    await db.profile.put(updated)
    set({ profile: updated })
  },

  setNickname: async (nickname) => {
    const updated = { ...get().profile, nickname }
    await db.profile.put(updated)
    set({ profile: updated })
  },

  setAvatar: async (avatarId) => {
    const updated = { ...get().profile, avatarId }
    await db.profile.put(updated)
    set({ profile: updated })
  },

  setThemeColor: async (themeColor) => {
    const updated = { ...get().profile, themeColor }
    await db.profile.put(updated)
    set({ profile: updated })
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeColor)
  },

  setDailyTargets: async (learn, review) => {
    const updated = { ...get().profile, dailyTargetLearn: learn, dailyTargetReview: review }
    await db.profile.put(updated)
    set({ profile: updated })
  },

  unlockBadges: async (ids) => {
    const { profile } = get()
    const fresh = ids.filter((id) => !profile.unlockedBadges.includes(id))
    if (!fresh.length) return []
    const updated = { ...profile, unlockedBadges: [...profile.unlockedBadges, ...fresh] }
    await db.profile.put(updated)
    set({ profile: updated })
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
}))

export { todayStr }
