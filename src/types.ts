// 全局数据模型（与开发方案 4.3 节一致）
//
// 多账户改造要点：
// - 所有「属于某个学习者」的表都带 uid，主键改成复合键，天然按人隔离
// - 统计字段（累计金币 / 最高分 / 复习次数 / 宝箱日期 / 已解锁头像）从
//   localStorage 搬进 UserProfile，既随账户走，将来也能直接同步
// - uid 用稳定字符串而不是自增数字：自增 id 在跨设备同步时会撞车

export interface Word {
  id: string // `${categoryIndex}-${wordIndex}`
  english: string
  phonetic?: string
  meaning: string
  category: string
  pos?: string | null
}

export type WordStatus = 'new' | 'learning' | 'review' | 'mastered'

export interface UserProgress {
  uid: string // 所属账户
  wordId: string
  status: WordStatus
  mistakeCount: number
  favorite: boolean
  correctCount: number
  seenCount: number
  lastReviewAt?: number // epoch ms
  nextReviewAt?: number // epoch ms
}

export interface DailyTask {
  uid: string // 所属账户
  date: string // YYYY-MM-DD
  /** 今日学习主题（null = 还没选） */
  topic: string | null
  /** 今日按目标分配到的单词 id（顺序即学习顺序） */
  plan: string[]
  /** 今日计划里已经过了一遍的单词 id */
  done: string[]
  targetLearn: number
  targetReview: number
  completedLearn: number
  completedReview: number
  quizDone: boolean
  isDone: boolean
  /** 今日任务奖励是否已领取 */
  rewardClaimed: boolean
}

export interface UserProfile {
  uid: string // 稳定主键（UUID），多账户与将来同步都靠它
  nickname: string
  avatarId: string
  createdAt: number
  lastActiveAt: number
  // 学习与资产
  coins: number
  streakDays: number
  lastStudyDate?: string // YYYY-MM-DD
  unlockedBadges: string[]
  unlockedAvatars: string[]
  themeColor: string
  dailyTargetLearn: number
  dailyTargetReview: number
  // 累计统计（原 localStorage 字段）
  totalCoinsEarned: number
  bestQuizScore: number
  totalReviews: number
  chestDate: string | null // 每日宝箱领取日期
  // 同步预留：schema 版本 / 最后修改时间 / 墓碑标记
  schemaVersion: number
  updatedAt: number
  deleted: boolean
}

// 徽章定义
export interface Badge {
  id: string
  emoji: string
  name: string
  desc: string
}

// 测验题型
export type QuizMode = 'en2zh' | 'zh2en' | 'audio2en'

export interface QuizQuestion {
  word: Word
  options: string[]
  correctIndex: number
  mode: QuizMode
}
