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

/** 由字符串生成稳定的 32 位种子 */
function hashSeed(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/**
 * 确定性洗牌：同一个 seed 永远得到同一个顺序。
 * 学习页需要它——选项顺序必须对「同一个词」保持不变，
 * 否则题目重算时正在作答的选项会整体换位，点中的正确项被判成错的。
 */
export function seededShuffle<T>(arr: T[], seed: string): T[] {
  const a = [...arr]
  let s = hashSeed(seed)
  const next = (): number => {
    // xorshift32
    s ^= s << 13
    s >>>= 0
    s ^= s >>> 17
    s ^= s << 5
    s >>>= 0
    return s / 4294967296
  }
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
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
 *
 * 选项顺序按「词 id」种子确定性打乱：同一个词的四个选项位置永远一致。
 * 这样即便页面重算题目（答题会触发 progress 写入、deck 重新创建），
 * 屏幕上正在显示的选项也不会换位。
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
    const all = seededShuffle([word, ...picked], word.id)
    return {
      word,
      mode: 'en2zh',
      options: all.map((w) => w.meaning),
      correctIndex: all.findIndex((w) => w.id === word.id),
    }
  })
}

/**
 * 生成配对局目标词，双重去重：
 * 1) 同一词形（不区分大小写）只保留词表顺序的第一个词条——词库有 75 个
 *    同词不同义词形（fall=落下/秋天、watch=手表/观看），不去重会让板上出现
 *    两个 "watch"，既困扰孩子，也让「英文→词义」映射无法消歧
 * 2) 入选词之间词义互不相同——否则两个相同中文都"正确"，判定歧义
 */
export function buildMatchRound(words: Word[], count = 10): Word[] {
  const byForm = new Map<string, Word>()
  for (const w of words) {
    const form = w.english.trim().toLowerCase()
    if (!byForm.has(form)) byForm.set(form, w)
  }
  const picked: Word[] = []
  const seen = new Set<string>()
  for (const w of shuffle([...byForm.values()])) {
    const m = w.meaning.trim()
    if (seen.has(m)) continue
    seen.add(m)
    picked.push(w)
    if (picked.length === count) break
  }
  return picked
}

/** 答对连击加成：每 5 连击额外 +2 金币 */
export function streakBonus(streak: number): number {
  return streak > 0 && streak % 5 === 0 ? 2 : 0
}
