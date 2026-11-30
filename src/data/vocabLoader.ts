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
