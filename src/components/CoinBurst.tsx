import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

// 答对时的金币 + 彩纸庆祝动画（emoji 粒子，零素材依赖）
export default function CoinBurst({ trigger }: { trigger: number }) {
  const [items, setItems] = useState<{ id: number; x: number; emoji: string; delay: number }[]>([])

  useEffect(() => {
    if (!trigger) return
    const emojis = ['🪙', '✨', '🎉', '⭐', '🪙']
    const burst = Array.from({ length: 10 }, (_, i) => ({
      id: trigger * 100 + i,
      x: (Math.random() - 0.5) * 260,
      emoji: emojis[i % emojis.length],
      delay: Math.random() * 0.12,
    }))
    setItems(burst)
    const t = setTimeout(() => setItems([]), 1400)
    return () => clearTimeout(t)
  }, [trigger])

  return (
    <div className="pointer-events-none fixed inset-x-0 top-1/3 z-50 flex justify-center">
      <AnimatePresence>
        {items.map((it) => (
          <motion.span
            key={it.id}
            initial={{ opacity: 0, y: 0, scale: 0.3, x: 0 }}
            animate={{ opacity: [0, 1, 1, 0], y: -140, x: it.x, scale: [0.6, 1.2, 1, 0.8], rotate: it.x / 3 }}
            transition={{ duration: 1.2, delay: it.delay, ease: 'easeOut' }}
            className="absolute text-3xl"
          >
            {it.emoji}
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  )
}
