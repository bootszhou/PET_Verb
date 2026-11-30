import type { UserProgress, WordStatus } from '../types'

// 简化版间隔重复（艾宾浩斯思想）：答对按 1/3/7/14/30/60 天推进；答错立即回到今日复习队列
const INTERVALS_DAYS = [1, 3, 7, 14, 30, 60]

export function statusFromCorrectCount(correctCount: number): WordStatus {
  if (correctCount >= 4) return 'mastered'
  if (correctCount >= 2) return 'review'
  if (correctCount >= 1) return 'learning'
  return 'new'
}

/**
 * 新建一条空进度。
 * uid 由调用方回填（store 知道当前是谁在用），这里只负责字段齐全。
 */
export function emptyProgress(wordId: string, uid = ''): UserProgress {
  return {
    uid,
    wordId,
    status: 'new',
    mistakeCount: 0,
    favorite: false,
    correctCount: 0,
    seenCount: 0,
  }
}

/** 根据答题结果调度下一次复习时间，返回新的进度对象 */
export function scheduleNext(p: UserProgress, known: boolean): UserProgress {
  const now = Date.now()
  if (known) {
    const correctCount = p.correctCount + 1
    const level = Math.min(correctCount - 1, INTERVALS_DAYS.length - 1)
    const days = INTERVALS_DAYS[Math.max(level, 0)]
    return {
      ...p,
      status: statusFromCorrectCount(correctCount),
      correctCount,
      seenCount: p.seenCount + 1,
      lastReviewAt: now,
      nextReviewAt: now + days * 24 * 60 * 60 * 1000,
    }
  }
  return {
    ...p,
    status: 'learning',
    mistakeCount: p.mistakeCount + 1,
    correctCount: 0,
    seenCount: p.seenCount + 1,
    lastReviewAt: now,
    nextReviewAt: now, // 答错立即进入今日复习队列，当天可反复巩固
  }
}

/** 今日待复习：已到 nextReviewAt 且不是全新词 */
export function isDue(p: UserProgress, now = Date.now()): boolean {
  if (p.status === 'new') return false
  if (p.nextReviewAt === undefined) return true
  return p.nextReviewAt <= now
}

export function isMastered(p: UserProgress): boolean {
  return p.status === 'mastered'
}
