import type { Badge } from '../types'

export const BADGES: Badge[] = [
  { id: 'first-steps', emoji: '👣', name: '第一步', desc: '完成第一次学习' },
  { id: 'streak-3', emoji: '🔥', name: '三日坚持', desc: '连续学习 3 天' },
  { id: 'streak-7', emoji: '🌈', name: '一周达人', desc: '连续学习 7 天' },
  { id: 'streak-30', emoji: '🏆', name: '月度之星', desc: '连续学习 30 天' },
  { id: 'quiz-ace', emoji: '🎯', name: '百发百中', desc: '测验获得满分' },
  { id: 'coin-100', emoji: '💰', name: '小富翁', desc: '累计获得 100 金币' },
  { id: 'coin-500', emoji: '💎', name: '大富翁', desc: '累计获得 500 金币' },
  { id: 'topic-clear', emoji: '📚', name: '主题通关', desc: '学完一个主题' },
  { id: 'review-50', emoji: '⭐', name: '复习之星', desc: '累计完成 50 次复习' },
]

export function badgeById(id: string): Badge | undefined {
  return BADGES.find((b) => b.id === id)
}

/** 根据统计数据计算应解锁的徽章 id 列表 */
export function computeBadges(stats: {
  hasLearned: boolean
  streakDays: number
  bestQuizScore: number // 百分制
  totalCoinsEarned: number
  topicsCleared: number
  totalReviews: number
}): string[] {
  const out: string[] = []
  if (stats.hasLearned) out.push('first-steps')
  if (stats.streakDays >= 3) out.push('streak-3')
  if (stats.streakDays >= 7) out.push('streak-7')
  if (stats.streakDays >= 30) out.push('streak-30')
  if (stats.bestQuizScore >= 100) out.push('quiz-ace')
  if (stats.totalCoinsEarned >= 100) out.push('coin-100')
  if (stats.totalCoinsEarned >= 500) out.push('coin-500')
  if (stats.topicsCleared >= 1) out.push('topic-clear')
  if (stats.totalReviews >= 50) out.push('review-50')
  return out
}
