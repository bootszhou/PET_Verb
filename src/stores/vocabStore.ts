import { create } from 'zustand'
import { db } from '../db'
import { loadVocab } from '../data/vocabLoader'
import { computeBadges } from '../data/badges'
import { emptyProgress, scheduleNext } from '../services/spacedRepetition'
import { tickNow } from '../services/clock'
import type { UserProgress, Word } from '../types'
import { useUserStore } from './userStore'

interface VocabState {
  ready: boolean
  words: Word[]
  progress: Record<string, UserProgress>

  init: () => Promise<void>
  progressOf: (wordId: string) => UserProgress | undefined
  /** 记录一次作答：写间隔重复进度，返回新进度 */
  mark: (wordId: string, known: boolean) => Promise<UserProgress>
  /** 批量记录（听写等一次提交多词的场景），只落库一次 */
  markMany: (answers: { wordId: string; known: boolean }[]) => Promise<void>
  toggleFavorite: (wordId: string) => Promise<void>
  wordsOfCategory: (category: string) => Word[]
  stats: () => { learned: number; mastered: number; total: number; topicsCleared: number }
}

async function refreshBadges(
  progress: Record<string, UserProgress>,
  topicsCleared: number,
): Promise<void> {
  const user = useUserStore.getState()
  const learned = Object.values(progress).filter((p) => p.status !== 'new').length
  const ids = computeBadges({
    hasLearned: learned > 0,
    streakDays: user.profile.streakDays,
    bestQuizScore: user.bestQuizScore,
    totalCoinsEarned: user.totalCoinsEarned,
    topicsCleared,
    totalReviews: user.totalReviews,
  })
  await user.unlockBadges(ids)
}

export const useVocabStore = create<VocabState>((set, get) => ({
  ready: false,
  words: [],
  progress: {},

  init: async () => {
    if (get().ready) return
    const words = await loadVocab()
    const all = await db.progress.toArray()
    const progress: Record<string, UserProgress> = {}
    for (const p of all) progress[p.wordId] = p
    set({ words, progress, ready: true })
    const cleared = countClearedTopics(words, progress)
    void refreshBadges(progress, cleared)
  },

  progressOf: (wordId) => get().progress[wordId],

  mark: async (wordId, known) => {
    const prev = get().progress[wordId] ?? emptyProgress(wordId)
    const next = scheduleNext(prev, known)
    await db.progress.put(next)
    const progress = { ...get().progress, [wordId]: next }
    set({ progress })
    // 答错时 nextReviewAt 就是「此刻」，而时钟每 30s 才走一格；
    // 不推进的话这个词最多要等半分钟才出现在今日复习里。
    tickNow()
    const cleared = countClearedTopics(get().words, progress)
    void refreshBadges(progress, cleared)
    return next
  },

  markMany: async (answers) => {
    if (!answers.length) return
    const prevAll = get().progress
    const patch: Record<string, UserProgress> = {}
    for (const a of answers) {
      patch[a.wordId] = scheduleNext(prevAll[a.wordId] ?? emptyProgress(a.wordId), a.known)
    }
    await db.progress.bulkPut(Object.values(patch))
    const progress = { ...prevAll, ...patch }
    set({ progress })
    tickNow()
    const cleared = countClearedTopics(get().words, progress)
    void refreshBadges(progress, cleared)
  },

  toggleFavorite: async (wordId) => {
    const prev = get().progress[wordId] ?? emptyProgress(wordId)
    const next = { ...prev, favorite: !prev.favorite }
    await db.progress.put(next)
    set({ progress: { ...get().progress, [wordId]: next } })
  },

  wordsOfCategory: (category) => get().words.filter((w) => w.category === category),

  stats: () => {
    const { words, progress } = get()
    let learned = 0
    let mastered = 0
    for (const w of words) {
      const p = progress[w.id]
      if (p && p.status !== 'new') learned += 1
      if (p && p.status === 'mastered') mastered += 1
    }
    return {
      learned,
      mastered,
      total: words.length,
      topicsCleared: countClearedTopics(words, progress),
    }
  },
}))

function countClearedTopics(words: Word[], progress: Record<string, UserProgress>): number {
  const byCat = new Map<string, { total: number; seen: number }>()
  for (const w of words) {
    const e = byCat.get(w.category) ?? { total: 0, seen: 0 }
    e.total += 1
    const p = progress[w.id]
    if (p && p.seenCount > 0) e.seen += 1
    byCat.set(w.category, e)
  }
  let cleared = 0
  for (const e of byCat.values()) {
    if (e.total > 0 && e.seen >= Math.ceil(e.total * 0.9)) cleared += 1
  }
  return cleared
}
