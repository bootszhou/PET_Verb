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

/**
 * 生成主题学习题：deck 中每个词一题（保持 deck 顺序），
 * 干扰项优先同主题（deck 内）抽取，词义去重；不足 3 个时从全词库补足
 */
export function buildLearnQuestions(deck: Word[], allWords: Word[]): QuizQuestion[] {
  return deck.map((word) => {
    const sameTheme = deck.filter((w) => w.id !== word.id && !sameMeaning(w, word))
    const rest = allWords.filter(
      (w) => w.category !== word.category && w.id !== word.id && !sameMeaning(w, word),
    )
    // 干扰项词义互不相同且不与目标词相同，保证 4 个选项唯一
    const seen = new Set<string>([word.meaning.trim()])
    const picked: Word[] = []
    for (const w of [...sameTheme, ...rest]) {
      const m = w.meaning.trim()
      if (seen.has(m)) continue
      seen.add(m)
      picked.push(w)
      if (picked.length === 3) break
    }
    const all = shuffle([word, ...picked])
    return {
      word,
      mode: 'en2zh',
      options: all.map((w) => w.meaning),
      correctIndex: all.findIndex((w) => w.id === word.id),
    }
  })
}

/** 答对连击加成：每 5 连击额外 +2 金币 */
export function streakBonus(streak: number): number {
  return streak > 0 && streak % 5 === 0 ? 2 : 0
}
