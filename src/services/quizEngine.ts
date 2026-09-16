import type { QuizMode, QuizQuestion, Word } from '../types'

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function sameMeaning(a: Word, b: Word): boolean {
  return a.meaning.trim() === b.meaning.trim()
}

/**
 * 生成测验题：从词库抽 count 个目标词，每个配 3 个干扰项
 * en2zh: 看英文选中文；zh2en: 看中文选英文；audio2en: 听发音选英文
 */
export function buildQuiz(words: Word[], mode: QuizMode, count = 10): QuizQuestion[] {
  const targets = shuffle(words).slice(0, Math.min(count, words.length))
  return targets.map((word) => {
    const distractors = shuffle(
      words.filter((w) => w.id !== word.id && !sameMeaning(w, word)),
    ).slice(0, 3)
    const all = shuffle([word, ...distractors])
    return {
      word,
      mode,
      options: all.map((w) => (mode === 'en2zh' ? w.meaning : w.english)),
      correctIndex: all.findIndex((w) => w.id === word.id),
    }
  })
}

/** 答对连击加成：每 5 连击额外 +2 金币 */
export function streakBonus(streak: number): number {
  return streak > 0 && streak % 5 === 0 ? 2 : 0
}
