import { motion } from 'framer-motion'
import type { Word } from '../types'
import { speak } from '../services/speech'

// 闪卡：正面英文+音标+发音，背面中文释义，点击翻转
export default function FlashCard({
  word,
  flipped,
  onFlip,
  showMeaning = true,
}: {
  word: Word
  flipped: boolean
  onFlip: () => void
  showMeaning?: boolean
}) {
  return (
    <div className="mx-auto w-full max-w-md" style={{ perspective: 1200 }}>
      <motion.div
        animate={{ rotateY: flipped ? 180 : 0 }}
        transition={{ duration: 0.45, ease: 'easeInOut' }}
        onClick={onFlip}
        className="relative h-72 w-full cursor-pointer select-none"
        style={{ transformStyle: 'preserve-3d' }}
      >
        {/* 正面 */}
        <div
          className="card absolute inset-0 flex flex-col items-center justify-center gap-3 p-6"
          style={{ backfaceVisibility: 'hidden' }}
        >
          <div className="text-4xl font-extrabold tracking-wide">{word.english}</div>
          {word.phonetic && <div className="phonetic text-lg">/{word.phonetic}/</div>}
          <button
            onClick={(e) => {
              e.stopPropagation()
              speak(word.english)
            }}
            className="btn btn-sunny mt-2 !px-4 !py-2 text-base"
            aria-label="播放发音"
          >
            🔊 发音
          </button>
          <div className="absolute bottom-4 text-xs text-ink-soft">点击卡片查看释义</div>
        </div>

        {/* 背面 */}
        <div
          className="card absolute inset-0 flex flex-col items-center justify-center gap-2 bg-mint-light p-6"
          style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
        >
          {word.pos && <span className="rounded-full bg-white px-3 py-0.5 text-sm font-bold text-ink-soft">{word.pos}</span>}
          {showMeaning ? (
            <div className="text-3xl font-bold">{word.meaning}</div>
          ) : (
            <div className="text-3xl font-bold tracking-widest">{word.meaning.replace(/[^，、/()（）\s]/g, '＿')}</div>
          )}
          <div className="phonetic mt-1 text-base">/{word.phonetic ?? ''}/</div>
          <div className="text-lg font-semibold text-ink">{word.english}</div>
        </div>
      </motion.div>
    </div>
  )
}
