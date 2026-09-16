// 全局数据模型（与开发方案 4.3 节一致）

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
  date: string // YYYY-MM-DD
  targetLearn: number
  targetReview: number
  completedLearn: number
  completedReview: number
  quizDone: boolean
  isDone: boolean
}

export interface UserProfile {
  id?: number // Dexie 自增主键
  nickname: string
  avatarId: string
  coins: number
  streakDays: number
  lastStudyDate?: string // YYYY-MM-DD
  unlockedBadges: string[]
  themeColor: string
  dailyTargetLearn: number
  dailyTargetReview: number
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
