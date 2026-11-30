import Dexie, { type Table } from 'dexie'
import type { DailyTask, UserProfile, UserProgress, Word } from '../types'

/**
 * 数据库结构
 *
 * v1（单用户）：progress 主键 wordId、tasks 主键 date、profile 自增 id
 * v2（多账户）：
 *   userProfiles  uid
 *   userProgress  [uid+wordId]
 *   userTasks     [uid+date]
 *
 * 为什么不是直接改老表的主键：IndexedDB 不支持「改主键」，改了等于重建
 * object store，老数据在升级事务里拿不到，1836 条学习记录会直接消失。
 * 所以 v2 新增带 uid 的表，老表原样保留，由 migrateLegacy() 在启动时
 * 把老数据抄进新表、再清空老表。这样即便迁移中途断电，重跑也只会重复
 * 抄写（幂等），不会丢数据。
 */

/** v1 遗留档案（自增 id，无 uid） */
export interface LegacyProfile {
  id?: number
  nickname: string
  avatarId: string
  coins: number
  streakDays: number
  lastStudyDate?: string
  unlockedBadges: string[]
  themeColor: string
  dailyTargetLearn: number
  dailyTargetReview: number
}

/** v1 遗留学习进度（无 uid） */
export interface LegacyProgress {
  wordId: string
  status: UserProgress['status']
  mistakeCount: number
  favorite: boolean
  correctCount: number
  seenCount: number
  lastReviewAt?: number
  nextReviewAt?: number
}

/** v1 遗留每日任务（无 uid） */
export interface LegacyTask {
  date: string
  targetLearn: number
  targetReview: number
  completedLearn: number
  completedReview: number
  quizDone: boolean
  isDone: boolean
}

export class PetDB extends Dexie {
  words!: Table<Word, string>
  /** v1 遗留表，仅用于迁移读取 */
  legacyProgress!: Table<LegacyProgress, string>
  legacyTasks!: Table<LegacyTask, string>
  legacyProfile!: Table<LegacyProfile, number>

  userProfiles!: Table<UserProfile, string>
  userProgress!: Table<UserProgress, [string, string]>
  userTasks!: Table<DailyTask, [string, string]>

  constructor() {
    super('pet-vocab-db')
    this.version(1).stores({
      words: 'id, category, english',
      progress: 'wordId, status, nextReviewAt',
      tasks: 'date',
      profile: '++id',
    })
    this.version(2).stores({
      words: 'id, category, english',
      // 老表保留，供迁移读取
      progress: 'wordId, status, nextReviewAt',
      tasks: 'date',
      profile: '++id',
      // 多账户表
      userProfiles: 'uid, lastActiveAt, deleted',
      userProgress: '[uid+wordId], uid, wordId, status, nextReviewAt',
      userTasks: '[uid+date], uid, date, isDone',
    })
    this.legacyProgress = this.table('progress')
    this.legacyTasks = this.table('tasks')
    this.legacyProfile = this.table('profile')
  }
}

export const db = new PetDB()
