import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import CoinBurst from '../components/CoinBurst'
import Mascot from '../components/Mascot'
import { shuffle } from '../services/quizEngine'
import { speak } from '../services/speech'
import ShareCard from '../components/ShareCard'
import { useVocabStore } from '../stores/vocabStore'
import { useTaskStore } from '../stores/taskStore'
import { useUserStore } from '../stores/userStore'
import type { Word } from '../types'

type Stage = 'menu' | 'spell' | 'done'

export default function Spell() {
  const navigate = useNavigate()
  const words = useVocabStore((s) => s.words)
  const progress = useVocabStore((s) => s.progress)
  const mark = useVocabStore((s) => s.mark)
  const setPracticeDone = useTaskStore((s) => s.setPracticeDone)
  const addCoins = useUserStore((s) => s.addCoins)
  const spendCoins = useUserStore((s) => s.spendCoins)

  const [stage, setStage] = useState<Stage>('menu')
  const [deck, setDeck] = useState<Word[]>([])
  const [qi, setQi] = useState(0)
  const [input, setInput] = useState('')
  const [checked, setChecked] = useState<null | boolean>(null)
  const [hintUsed, setHintUsed] = useState(false)
  const [rightCount, setRightCount] = useState(0)
  const [coins, setCoins] = useState(0)
  const [burst, setBurst] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  const learnedWords = useMemo(() => {
    const lw = words.filter((w) => progress[w.id]?.status !== 'new')
    return lw.length >= 5 ? lw : words
  }, [words, progress])

  function start(list: Word[]) {
    const d = shuffle(list).slice(0, 10)
    if (!d.length) return
    setDeck(d)
    setQi(0)
    setInput('')
    setChecked(null)
    setHintUsed(false)
    setRightCount(0)
    setCoins(0)
    setStage('spell')
    setTimeout(() => speak(d[0].english), 300)
    setTimeout(() => inputRef.current?.focus(), 400)
  }

  const word = deck[qi]

  function normalize(s: string): string {
    return s.trim().toLowerCase().replace(/\s+/g, ' ')
  }

  function check() {
    if (checked !== null || !word) return
    const ok = normalize(input) === normalize(word.english)
    setChecked(ok)
    if (ok) {
      setRightCount((c) => c + 1)
      setCoins((c) => c + 5)
      setBurst((b) => b + 1)
      void addCoins(5)
      void mark(word.id, true)
    } else {
      void mark(word.id, false)
    }
  }

  function useHint() {
    if (hintUsed || !word) return
    if (spendCoins(1)) {
      setHintUsed(true)
      setInput(word.english[0])
    }
  }

  function next() {
    if (qi + 1 >= deck.length) {
      // 一轮拼写完成即计入今日练习任务（此前完全没写，拼写等于白练）
      void setPracticeDone()
      setStage('done')
    } else {
      setQi((i) => i + 1)
      setInput('')
      setChecked(null)
      setHintUsed(false)
      setTimeout(() => speak(deck[qi + 1].english), 250)
      setTimeout(() => inputRef.current?.focus(), 300)
    }
  }

  if (stage === 'menu') {
    return (
      <div className="flex flex-col gap-4">
        <div className="title-lg">✏️ 拼写挑战</div>
        <div className="text-sm text-ink-soft">听发音，把单词拼出来！拼对 +5 🪙 · 提示首字母消耗 1 🪙</div>
        <button className="card flex items-center gap-4 p-4 text-left active:scale-[0.98]" onClick={() => start(learnedWords)}>
          <span className="text-4xl">🎲</span>
          <span className="flex-1">
            <span className="block font-bold">随机 10 个单词</span>
            <span className="block text-sm text-ink-soft">{learnedWords.length} 个候选词</span>
          </span>
          <span className="text-ink-soft">›</span>
        </button>
      </div>
    )
  }

  if (stage === 'done') {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-5 text-center">
        <CoinBurst trigger={burst} />
        <Mascot size={96} mood={rightCount >= 8 ? 'excited' : 'happy'} bubble={rightCount === 10 ? '完美拼写！' : '拼写小达人！'} />
        <div className="title-lg">拼写完成 🎉</div>
        <div className="card flex w-full max-w-xs flex-col gap-2 p-5 text-left text-sm font-semibold">
          <div>✅ 拼对 {rightCount} / {deck.length}</div>
          <div>🪙 获得金币 +{coins}</div>
          <div className="text-mint">今日测验任务完成 ✓</div>
        </div>
        <ShareCard title="拼写挑战完成" lines={[`拼对 ${rightCount}/${deck.length} 个单词`, `收获 ${coins} 金币`]} />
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
          <div className="flex h-2.5 overflow-hidden rounded-full bg-grape-light">
            <div className="bg-grape transition-all" style={{ width: `${(qi / deck.length) * 100}%` }} />
          </div>
        </div>
        <div className="text-sm font-extrabold text-ink-soft">{qi + 1}/{deck.length}</div>
      </div>

      <div className="card flex flex-col items-center gap-3 p-6 text-center">
        <button className="btn btn-sunny !px-6 !py-3 text-lg" onClick={() => speak(word.english)}>🔊 播放发音</button>
        <div className="phonetic text-lg">/{word.phonetic ?? ''}/</div>
        <div className="text-sm text-ink-soft">中文：{word.meaning}</div>
      </div>

      <motion.div
        key={String(checked)}
        animate={checked === false ? { x: [0, -8, 8, -6, 6, 0] } : {}}
        className="flex gap-2"
      >
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && (checked === null ? check() : next())}
          disabled={checked !== null}
          placeholder="输入你听到的单词…"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          className={`card w-full flex-1 px-4 py-3 text-lg font-bold outline-none placeholder:text-ink-soft/50 ${
            checked === true ? '!border-mint !bg-mint-light' : checked === false ? '!border-candy !bg-candy-light' : ''
          }`}
        />
        {checked === null ? (
          <button className="btn btn-candy !px-5" onClick={check}>检查</button>
        ) : (
          <button className="btn btn-mint !px-5" onClick={next}>{qi + 1 >= deck.length ? '完成' : '下一题'}</button>
        )}
      </motion.div>

      {checked === null && (
        <button className="btn btn-ghost self-center text-sm" onClick={useHint}>💡 提示首字母（-1 🪙）</button>
      )}
      {checked === true && <div className="text-center font-bold text-mint">拼对啦！+5 🪙</div>}
      {checked === false && (
        <div className="text-center font-bold text-candy-dark">
          正确拼写：<span className="underline">{word.english}</span>
        </div>
      )}

      <div className="pb-2" />
    </div>
  )
}
