import type { Word } from '../types'

// 给每个主题配一个 emoji（视觉区分，儿童友好）
export const CAT_EMOJI = [
  '👗', '🎨', '📱', '🏫', '🎬', '🌍', '🍔', '💪', '🎮', '🏠',
  '🗣️', '💭', '🏢', '🌾', '🏙️', '🛎️', '🛒', '⚽', '🌲', '⏰',
  '✈️', '🌦️', '💼',
]

/** 按主题在词表中首次出现的顺序分配 emoji */
export function topicEmojiMap(words: Word[]): Map<string, string> {
  const map = new Map<string, string>()
  let i = 0
  for (const w of words) {
    if (map.has(w.category)) continue
    map.set(w.category, CAT_EMOJI[i] ?? '📘')
    i++
  }
  return map
}
