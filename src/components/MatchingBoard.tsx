import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import type { Word } from '../types'
import { speak } from '../services/speech'
import { shuffle } from '../services/quizEngine'

// 中英配对板：左列英文、右列打乱的中文，点左词再点右义配对，可重试直到全对
// 配对键是 Word.id（正确对的英文按钮与中文按钮共享同一 id）
export default function MatchingBoard({
  words,
  onPair,
  onDone,
}: {
  words: Word[]
  onPair: () => void
  onDone: () => void
}) {
  const zhColumn = useMemo(() => shuffle(words), [words])
  const doneTimer = useRef<number | null>(null)
  useEffect(() => {
    return () => {
      if (doneTimer.current !== null) window.clearTimeout(doneTimer.current)
    }
  }, [])
  const [selectedEn, setSelectedEn] = useState<string | null>(null)
  const [wrongPair, setWrongPair] = useState<{ en: string; zh: string } | null>(null)
  // 配对成功的 Word.id（每对存 en、zh 两个相同 id），length/2 = 已配对数
  const [matched, setMatched] = useState<string[]>([])

  const matchedCount = matched.length / 2

  function pickEn(id: string) {
    if (matched.includes(id) || wrongPair) return
    speak(words.find((w) => w.id === id)?.english ?? '')
    setSelectedEn(id)
  }

  function pickZh(id: string) {
    if (!selectedEn || matched.includes(id) || wrongPair) return
    if (id === selectedEn) {
      const next = [...matched, selectedEn, id]
      setMatched(next)
      setSelectedEn(null)
      onPair()
      if (next.length === words.length * 2) {
        doneTimer.current = window.setTimeout(onDone, 600) // 等最后一对的绿色动画播完再结算
      }
    } else {
      setWrongPair({ en: selectedEn, zh: id })
      setSelectedEn(null)
      setTimeout(() => setWrongPair(null), 500)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="text-center text-sm font-extrabold text-ink-soft">
        已配对 {matchedCount}/{words.length}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {/* 左列英文 */}
        <div className="flex flex-col gap-2">
          {words.map((w) => {
            const done = matched.includes(w.id)
            const selected = selectedEn === w.id
            const wrong = wrongPair?.en === w.id
            return (
              <motion.button
                key={w.id}
                data-testid="match-en"
                data-word-id={w.id}
                disabled={done}
                whileTap={{ scale: done ? 1 : 0.96 }}
                onClick={() => pickEn(w.id)}
                className={`card p-3 text-base font-bold transition-colors ${
                  done
                    ? '!border-mint !bg-mint-light'
                    : wrong
                      ? '!border-candy !bg-candy-light'
                      : selected
                        ? '!border-sunny !bg-sunny-light'
                        : ''
                }`}
              >
                {w.english}
              </motion.button>
            )
          })}
        </div>
        {/* 右列中文（独立打乱，与左列错位） */}
        <div className="flex flex-col gap-2">
          {zhColumn.map((w) => {
            const done = matched.includes(w.id)
            const wrong = wrongPair?.zh === w.id
            return (
              <motion.button
                key={w.id}
                data-testid="match-zh"
                data-word-id={w.id}
                disabled={done}
                whileTap={{ scale: done ? 1 : 0.96 }}
                onClick={() => pickZh(w.id)}
                className={`card p-3 text-base font-bold transition-colors ${
                  done
                    ? '!border-mint !bg-mint-light'
                    : wrong
                      ? '!border-candy !bg-candy-light'
                      : ''
                }`}
              >
                {w.meaning}
              </motion.button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
