import { motion } from 'framer-motion'

// 学习伙伴：小猫头鹰（纯 CSS/Framer Motion 动画，无需外部素材）
export default function Mascot({
  size = 72,
  mood = 'happy',
  bubble,
}: {
  size?: number
  mood?: 'happy' | 'excited' | 'thinking'
  bubble?: string
}) {
  const face = mood === 'thinking' ? '🤔' : mood === 'excited' ? '🤩' : '😊'
  return (
    <div className="relative inline-block">
      {bubble && (
        <motion.div
          initial={{ opacity: 0, scale: 0.6, y: 6 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          className="absolute -top-10 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-2xl border-2 border-candy-light bg-white px-3 py-1 text-sm font-bold text-ink shadow"
        >
          {bubble}
          <span className="absolute -bottom-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-b-2 border-r-2 border-candy-light bg-white" />
        </motion.div>
      )}
      <motion.div
        animate={{ y: [0, -8, 0] }}
        transition={{ repeat: Infinity, duration: 2.2, ease: 'easeInOut' }}
        className="select-none"
        style={{ fontSize: size, lineHeight: 1 }}
      >
        🦉
      </motion.div>
      <motion.span
        key={mood}
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        className="absolute bottom-1 right-1"
        style={{ fontSize: size * 0.38 }}
      >
        {face}
      </motion.span>
    </div>
  )
}
