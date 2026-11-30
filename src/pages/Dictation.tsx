import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import CoinBurst from '../components/CoinBurst'
import Mascot from '../components/Mascot'
import ShareCard from '../components/ShareCard'
import { shuffle } from '../services/quizEngine'
import { useVocabStore } from '../stores/vocabStore'
import { useTaskStore } from '../stores/taskStore'
import { useUserStore } from '../stores/userStore'
import type { Word } from '../types'

type Stage = 'menu' | 'dictate' | 'done'

const ROUND = 10
const COIN_PER_WORD = 6

function normalize(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, ' ')
}

/**
 * 听写模式：看中文写英文，一轮 10 词，提交后一次性写回学习进度。
 * 与「拼写挑战」的区别：不给发音（只听回忆），并且整轮批量提交（markMany），
 * 避免一次听写触发 10 次 IndexedDB 写入与徽章重算。
 */
export default function Dictation() {
  const navigate = useNavigate()
  const words = useVocabStore((s) => s.words)
  const progress = useVocabStore((s) => s.progress)
  const markMany = useVocabStore((s) => s.markMany)
  const setPracticeDone = useTaskStore((s) => s.setPracticeDone)
  const addCoins = useUserStore((s) => s.addCoins)

  const [stage, setStage] = useState<Stage>('menu')
  const [deck, setDeck] = useState<Word[]>([])
  const [qi, setQi] = useState(0)
  const [input, setInput] = useState('')
  const [results, setResults] = useState<{ wordId: string; known: boolean; typed: string }[]>([])
  const [revealed, setRevealed] = useState(false)
  const [burst, setBurst] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  const pool = useMemo(() => {
    const learned = words.filter((w) => progress[w.id]?.status !== 'new')
    return learned.length >= ROUND ? learned : words
  }, [words, progress])

  function start() {
    const d = shuffle(pool).slice(0, ROUND)
    if (!d.length) return
    setDeck(d)
    setQi(0)
    setInput('')
    setResults([])
    setRevealed(false)
    setStage('dictate')
    window.setTimeout(() => inputRef.current?.focus(), 300)
  }

  const word = deck[qi]

  function commit(typed: string) {
    if (!word) return
    const known = normalize(typed) === normalize(word.english)
    setResults((r) => [...r, { wordId: word.id, known, typed }])
    setRevealed(true)
    setInput(typed)
  }

  function submit() {
    if (!word || revealed) return
    commit(input)
  }

  function skip() {
    if (!word || revealed) return
    commit('')
  }

  async function next() {
    if (qi + 1 >= deck.length) {
      const all = results
      const right = all.filter((r) => r.known).length
      // 一次性批量落库：间隔重复 + 徽章只算一次
      await markMany(all.map((r) => ({ wordId: r.wordId, known: r.known })))
      if (right > 0) await addCoins(right * COIN_PER_WORD)
      setBurst((b) => b + 1)
      void setPracticeDone()
      setStage('done')
    } else {
      setQi((i) => i + 1)
      setInput('')
      setRevealed(false)
      window.setTimeout(() => inputRef.current?.focus(), 250)
    }
  }

  if (stage === 'menu') {
    return (
      <div className="flex flex-col gap-4">
        <div className="title-lg">📝 听写模式</div>
        <div className="text-sm text-ink-soft">
          看中文，把英文默写出来 · 一轮 {ROUND} 词 · 写对 +{COIN_PER_WORD} 🪙
        </div>
        <button
          className="card flex items-center gap-4 p-4 text-left active:scale-[0.98]"
          data-testid="dictation-start"
          onClick={start}
        >
          <span className="text-4xl">📝</span>
          <span className="flex-1">
            <span className="block font-bold">开始本轮听写</span>
            <span className="block text-sm text-ink-soft">{pool.length} 个候选词</span>
          </span>
          <span className="text-ink-soft">›</span>
        </button>
        <div className="card p-4 text-xs leading-relaxed text-ink-soft">
          💡 听写会在整轮结束后一次性提交，答错的词自动进入「今日复习」队列。
        </div>
      </div>
    )
  }

  if (stage === 'done') {
    const right = results.filter((r) => r.known).length
    const coins = right * COIN_PER_WORD
    return (
      <div className="flex h-full flex-col items-center justify-center gap-5 text-center">
        <CoinBurst trigger={burst} />
        <Mascot
          size={96}
          mood={right >= 8 ? 'excited' : right >= 5 ? 'happy' : 'thinking'}
          bubble={right === deck.length ? '全对！太强了！' : right >= 5 ? '不错，继续加油！' : '错词已进复习队列'}
        />
        <div className="title-lg">听写完成 🎉</div>
        <div className="card flex w-full max-w-xs flex-col gap-2 p-5 text-left text-sm font-semibold">
          <div>✅ 写对 {right} / {deck.length}</div>
          <div>🪙 获得金币 +{coins}</div>
          <div className="text-mint">今日测验任务完成 ✓</div>
        </div>
        {right < deck.length && (
          <div className="w-full max-w-xs text-left text-xs font-semibold text-ink-soft">
            <div className="mb-1">需要加强：</div>
            <div className="flex flex-wrap gap-1.5">
              {results
                .filter((r) => !r.known)
                .map((r) => {
                  const w = deck.find((d) => d.id === r.wordId)
                  return (
                    <span key={r.wordId} className="rounded-full bg-candy-light px-2 py-0.5 text-candy-dark">
                      {w?.english}
                    </span>
                  )
                })}
            </div>
          </div>
        )}
        <ShareCard title="听写战绩" lines={[`写对 ${right}/${deck.length} 个单词`, `收获 ${coins} 金币`]} />
        <div className="flex gap-3">
          <button className="btn btn-ghost" onClick={() => navigate('/')}>回首页</button>
          <button className="btn btn-candy" onClick={() => setStage('menu')}>再来一轮</button>
        </div>
      </div>
    )
  }

  if (!word) return null

  return (
    <div className="flex h-full flex-col gap-4">
      <CoinBurst trigger={burst} />
      <div className="flex items-center gap-3">
        <button className="btn btn-ghost !px-3 !py-2" onClick={() => setStage('menu')}>←</button>
        <div className="flex-1">
          <div className="flex h-2.5 overflow-hidden rounded-full bg-sunny-light">
            <div className="bg-sunny transition-all" style={{ width: `${(qi / deck.length) * 100}%` }} />
          </div>
        </div>
        <div className="text-sm font-extrabold text-ink-soft">{qi + 1}/{deck.length}</div>
      </div>

      <div className="card flex flex-col items-center gap-2 p-6 text-center">
        <div className="text-xs text-ink-soft">写出对应的英文单词</div>
        <div data-testid="dictation-meaning" className="text-2xl font-extrabold">{word.meaning}</div>
        {revealed && <div className="phonetic text-sm">/{word.phonetic ?? ''}/</div>}
      </div>

      <motion.div
        key={String(revealed)}
        animate={revealed && normalize(input) !== normalize(word.english) ? { x: [0, -8, 8, -6, 6, 0] } : {}}
        className="flex flex-col gap-2"
      >
        <input
          ref={inputRef}
          data-testid="dictation-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            if (revealed) void next()
            else submit()
          }}
          disabled={revealed}
          placeholder="输入英文单词…"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          className={`card w-full px-4 py-3 text-lg font-bold outline-none placeholder:text-ink-soft/50 ${
            revealed
              ? normalize(input) === normalize(word.english)
                ? '!border-mint !bg-mint-light'
                : '!border-candy !bg-candy-light'
              : ''
          }`}
        />
        <div className="flex gap-2">
          {!revealed ? (
            <>
              <button className="btn btn-ghost flex-1" onClick={skip}>不会，跳过</button>
              <button className="btn btn-candy flex-1" data-testid="dictation-submit" onClick={submit}>提交</button>
            </>
          ) : (
            <button className="btn btn-mint w-full" data-testid="dictation-next" onClick={() => void next()}>
              {qi + 1 >= deck.length ? '完成' : '下一题'}
            </button>
          )}
        </div>
      </motion.div>

      {revealed && (
        <div className="text-center font-bold">
          {normalize(input) === normalize(word.english) ? (
            <span className="text-mint">写对啦！+{COIN_PER_WORD} 🪙</span>
          ) : (
            <span className="text-candy-dark">
              正确拼写：<span className="underline">{word.english}</span>
            </span>
          )}
        </div>
      )}

      <div className="pb-2" />
    </div>
  )
}
