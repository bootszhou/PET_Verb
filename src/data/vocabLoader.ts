import { db } from '../db'
import type { Word } from '../types'

interface RawEntry {
  word: string
  phonetic: string | null
  pos: string | null
  meaning: string
}

interface RawCategory {
  category: string
  expected: number
  entries: RawEntry[]
}

/** 加载词表：优先读 IndexedDB，首次从 public/vocab.json 导入并缓存 */
export async function loadVocab(): Promise<Word[]> {
  const cached = await db.words.count()
  if (cached > 0) {
    return db.words.toArray()
  }
  const res = await fetch('./vocab.json')
  if (!res.ok) throw new Error('词表加载失败')
  const raw: RawCategory[] = await res.json()
  const words: Word[] = []
  raw.forEach((cat, ci) => {
    cat.entries.forEach((e, wi) => {
      words.push({
        id: `${ci}-${wi}`,
        english: e.word,
        phonetic: e.phonetic ?? undefined,
        meaning: e.meaning,
        category: cat.category,
        pos: e.pos ?? undefined,
      })
    })
  })
  await db.words.bulkPut(words)
  return words
}

export interface CategorySummary {
  name: string
  total: number
  learned: number
  mastered: number
}

/** 主题汇总（含学习进度），供主题列表页使用 */
export async function getCategorySummaries(
  progressOf: (wordId: string) => UserProgressLike | undefined,
): Promise<CategorySummary[]> {
  const words = await db.words.toArray()
  const map = new Map<string, CategorySummary>()
  for (const w of words) {
    let s = map.get(w.category)
    if (!s) {
      s = { name: w.category, total: 0, learned: 0, mastered: 0 }
      map.set(w.category, s)
    }
    s.total += 1
    const p = progressOf(w.id)
    if (p && p.status !== 'new') s.learned += 1
    if (p && p.status === 'mastered') s.mastered += 1
  }
  return [...map.values()]
}

// 避免循环依赖的最小类型
export interface UserProgressLike {
  status: string
}
