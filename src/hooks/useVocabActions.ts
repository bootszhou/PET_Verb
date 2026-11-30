import { useMemo } from 'react'
import { useNow } from '../services/clock'
import { isDue } from '../services/spacedRepetition'
import { useVocabStore } from '../stores/vocabStore'
import type { Word } from '../types'

/**
 * 词库派生数据集中出口。
 * 关键点：所有依赖"当前时间"的计算都走 useNow()，
 * 而不是在 render 里直接 Date.now()——后者会被 React Compiler 判为
 * impure 调用（purity 违规），而且不会随时间自动刷新。
 */
export function useVocabActions() {
  const words = useVocabStore((s) => s.words)
  const progress = useVocabStore((s) => s.progress)
  const now = useNow()

  const dueWords = useMemo<Word[]>(
    () =>
      words.filter((w) => {
        const p = progress[w.id]
        return p ? isDue(p, now) : false
      }),
    [words, progress, now],
  )

  const mistakeWords = useMemo<Word[]>(
    () => words.filter((w) => (progress[w.id]?.mistakeCount ?? 0) > 0),
    [words, progress],
  )

  const favoriteWords = useMemo<Word[]>(
    () => words.filter((w) => progress[w.id]?.favorite),
    [words, progress],
  )

  const learnedWords = useMemo<Word[]>(
    () => words.filter((w) => (progress[w.id]?.status ?? 'new') !== 'new'),
    [words, progress],
  )

  return {
    dueWords,
    dueCount: dueWords.length,
    mistakeWords,
    mistakeCount: mistakeWords.length,
    favoriteWords,
    favoriteCount: favoriteWords.length,
    learnedWords,
    learnedCount: learnedWords.length,
  }
}
