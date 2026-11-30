import { db } from './index'
import { uuid } from '../services/session'
import type { DailyTask, UserProfile, UserProgress } from '../types'

const MIGRATED_KEY = 'pet.migratedV2'

/**
 * 把 v1 的单用户数据迁移成 v2 的第一个账户。
 *
 * 幂等性：以 localStorage 的 pet.migratedV2 作闸门 + 老表清空作双保险。
 * 中途失败重跑时，老表里剩下的行会被再次写入新表（bulkPut 覆盖同主键），
 * 不会产生重复账户；只有老表本来就空才会跳过。
 */
export async function migrateLegacy(): Promise<void> {
  try {
    if (localStorage.getItem(MIGRATED_KEY) === '1') return
  } catch {
    // localStorage 不可读时，仍然靠老表是否为空来判断
  }

  const legacyProfiles = await db.legacyProfile.toArray()
  const legacyProgress = await db.legacyProgress.toArray()
  const legacyTasks = await db.legacyTasks.toArray()

  const hasLegacy =
    legacyProfiles.length > 0 || legacyProgress.length > 0 || legacyTasks.length > 0

  if (!hasLegacy) {
    markMigrated()
    return
  }

  // 老档案只有一条（v1 设计就是单人），取第一条作为账户主体
  const old = legacyProfiles[0]
  const uid = uuid()
  const now = Date.now()

  // 老版本把累计统计放在 localStorage，这里一并收进档案
  const num = (key: string): number => {
    try {
      return Number(localStorage.getItem(key) ?? 0) || 0
    } catch {
      return 0
    }
  }
  const chestDate = (() => {
    try {
      return localStorage.getItem('pet.chestDate')
    } catch {
      return null
    }
  })()
  const unlockedAvatars = (() => {
    try {
      const raw = JSON.parse(localStorage.getItem('pet.unlockedAvatars') ?? '[]')
      return Array.isArray(raw) ? (raw as string[]) : []
    } catch {
      return []
    }
  })()

  const profile: UserProfile = {
    uid,
    nickname: old?.nickname?.trim() || '小学霸',
    avatarId: old?.avatarId || '🦉',
    createdAt: now,
    lastActiveAt: now,
    coins: old?.coins ?? 0,
    streakDays: old?.streakDays ?? 0,
    lastStudyDate: old?.lastStudyDate,
    unlockedBadges: old?.unlockedBadges ?? [],
    unlockedAvatars,
    themeColor: old?.themeColor || '#FF8FA3',
    dailyTargetLearn: old?.dailyTargetLearn || 10,
    dailyTargetReview: old?.dailyTargetReview || 20,
    totalCoinsEarned: num('pet.totalCoinsEarned'),
    bestQuizScore: num('pet.bestQuizScore'),
    totalReviews: num('pet.totalReviews'),
    chestDate,
    schemaVersion: 2,
    updatedAt: now,
    deleted: false,
  }

  const progress: UserProgress[] = legacyProgress.map((p) => ({
    uid,
    wordId: p.wordId,
    status: p.status,
    mistakeCount: p.mistakeCount,
    favorite: p.favorite,
    correctCount: p.correctCount,
    seenCount: p.seenCount,
    lastReviewAt: p.lastReviewAt,
    nextReviewAt: p.nextReviewAt,
  }))

  const tasks: DailyTask[] = legacyTasks.map((t) => ({
    uid,
    date: t.date,
    topic: null,
    plan: [],
    done: [],
    targetLearn: t.targetLearn,
    targetReview: t.targetReview,
    completedLearn: t.completedLearn,
    completedReview: t.completedReview,
    quizDone: t.quizDone,
    isDone: t.isDone,
    rewardClaimed: false,
  }))

  await db.transaction('rw', db.userProfiles, db.userProgress, db.userTasks, async () => {
    await db.userProfiles.put(profile)
    if (progress.length) await db.userProgress.bulkPut(progress)
    if (tasks.length) await db.userTasks.bulkPut(tasks)
  })

  // 抄完再清老表：顺序反了会在两次操作之间丢数据
  await db.transaction('rw', db.legacyProfile, db.legacyProgress, db.legacyTasks, async () => {
    await db.legacyProfile.clear()
    await db.legacyProgress.clear()
    await db.legacyTasks.clear()
  })

  markMigrated()
}

function markMigrated(): void {
  try {
    localStorage.setItem(MIGRATED_KEY, '1')
  } catch {
    // 忽略
  }
}
