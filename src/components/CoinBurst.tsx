import { useMemo } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

// 答对时的金币 + 彩纸庆祝动画（emoji 粒子，零素材依赖）。
// 用 trigger 做 key 直接挂载一批粒子，不在 effect 里 setState——
// 既避免 set-state-in-effect 造成的级联渲染，也让动画随 trigger 变化自然重播。
function seeded(seed: number): () => number {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

export default function CoinBurst({ trigger }: { trigger: number }) {
  const items = useMemo(() => {
    if (!trigger) return []
    const rand = seeded(trigger * 7919 + 13)
    const emojis = ['🪙', '✨', '🎉', '⭐', '🪙']
    return Array.from({ length: 10 }, (_, i) => ({
      id: `${trigger}-${i}`,
      x: (rand() - 0.5) * 260,
      emoji: emojis[i % emojis.length],
      delay: rand() * 0.12,
    }))
  }, [trigger])

  if (!items.length) return null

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
