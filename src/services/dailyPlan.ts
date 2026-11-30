import type { UserProgress, Word } from '../types'

/** 该主题里还没学过（status 为 new 或没有记录）的词，按原始顺序 */
export function remainingWords(
  words: Word[],
  progress: Record<string, UserProgress>,
  topic: string,
): Word[] {
  return words.filter((w) => w.category === topic && (progress[w.id]?.status ?? 'new') === 'new')
}

/** 主题总词数 / 剩余词数 */
export function topicCounts(
  words: Word[],
  progress: Record<string, UserProgress>,
  topic: string,
): { total: number; remaining: number } {
  return {
    total: words.filter((w) => w.category === topic).length,
    remaining: remainingWords(words, progress, topic).length,
  }
}

/**
 * 按每日目标给今天分配单词：只取该主题里还没学过的，最多 target 个。
 * 剩余不足 target 时有多少给多少（调用方负责提示换主题）。
 */
export function buildDailyPlan(
  words: Word[],
  progress: Record<string, UserProgress>,
  topic: string,
  target: number,
): string[] {
  return remainingWords(words, progress, topic)
    .slice(0, Math.max(target, 0))
    .map((w) => w.id)
}
