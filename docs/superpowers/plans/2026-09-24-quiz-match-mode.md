# 趣味测验中英配对模式 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 趣味测验新增第四模式「中英配对」：左列 10 个英文、右列打乱的 10 个中文，点选配对，可重试直到全对，完成计入今日测验任务。

**Architecture:** Quiz 页模式菜单加第四项；答题阶段 `mode === 'match'` 时渲染新组件 `MatchingBoard`（纯交互组件，回调 `onPair`/`onDone`），金币累计与结算留在 Quiz 页。`quizEngine.ts` 新增 `buildMatchRound` 纯函数负责按词义去重选 10 个目标词。不改 `QuizQuestion` 模型、不改 types.ts（组件内 `type Mode = QuizMode | 'match'`）。

**Tech Stack:** React 19 + TS + Tailwind 4 + framer-motion；测试为 puppeteer-core + chrome-headless-shell（`scripts/browser.mjs` 解析），E2E 文件 `scripts/e2e-learn.mjs`。

**Spec:** `docs/superpowers/specs/2026-09-24-quiz-match-mode-design.md`

**关键事实（执行者无需重新调研）：**
- 主题色令牌（index.css）：`mint/mint-light`（对）、`candy/candy-light`（错）、`sunny/sunny-light`（选中高亮），卡片基类 `card`，按钮基类 `btn`
- `Quiz.tsx` 现状：`MODES` 数组渲染菜单；`stage: 'menu'|'quiz'|'result'`；`start(m)` 用 `buildQuiz` 出题；`learnedWords` memo（已学 ≥4 用已学否则全词库）；结算 `coins/burst`、`setQuizDone`、`setQuizScore`（Math.max 语义）
- 配对模式的词池规则不同：已学词 ≥10 用已学，否则全词库（由 Quiz 选池后传入 `buildMatchRound`）
- 词库 293 组重复词义、75 个同词不同义词形 —— 目标词必须词形（保留词表首条）+ 词义双重去重，否则判定歧义且 E2E 映射失效（质量审查实测：不去重约 61% 的随机板卡死测试）
- 英文按钮与中文按钮的配对键是同一个 `Word.id`（正确对共享 id）
- 测试环境：先 `npm run build`，preview 服务 `npm run preview -- --port 4173 --strictPort`（后台），`node scripts/e2e-learn.mjs`；旧 preview 进程可能残留占用 4173，需先 taskkill
- tsconfig 无 strict；`verbatimModuleSyntax: true` 要求 `import type`

---

### Task 1: E2E 新增第 8 步配对模式断言（先红）

**Files:**
- Modify: `scripts/e2e-learn.mjs`

- [ ] **Step 1: 在 `scripts/e2e-learn.mjs` 的 `// 7. 测验页...` 段之后、`if (errors.length)` 之前，插入以下代码：**

```js
// 8. 测验页「中英配对」模式：先故意错配验证可重试，再全部配对成功
// 第 7 步已停在 /#/quiz 答题阶段，再次 goto 相同 URL 是空操作，必须刷新回到测验菜单
await page.reload({ waitUntil: 'networkidle0' })
await sleep(1500)
check('配对模式菜单入口', await clickButton('中英配对'))
await sleep(1000)
const enCount = await page.evaluate(
  () => document.querySelectorAll('[data-testid="match-en"]').length,
)
const zhCount = await page.evaluate(
  () => document.querySelectorAll('[data-testid="match-zh"]').length,
)
check(`配对板出题 10 对 (en=${enCount}, zh=${zhCount})`, enCount === 10 && zhCount === 10)

// 左列剩余未配对英文
async function remainingEn() {
  return page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="match-en"]:not([disabled])')].map((b) =>
      b.textContent.trim(),
    ),
  )
}
async function clickEn(word) {
  return page.evaluate((t) => {
    const b = [...document.querySelectorAll('[data-testid="match-en"]:not([disabled])')].find(
      (x) => x.textContent.trim() === t,
    )
    if (b) {
      b.click()
      return true
    }
    return false
  }, word)
}
async function clickZhByMeaning(m) {
  return page.evaluate((t) => {
    const b = [...document.querySelectorAll('[data-testid="match-zh"]:not([disabled])')].find(
      (x) => x.textContent.trim() === t,
    )
    if (b) {
      b.click()
      return true
    }
    return false
  }, m)
}
async function clickWrongZh(correct) {
  return page.evaluate((c) => {
    const others = [...document.querySelectorAll('[data-testid="match-zh"]:not([disabled])')].filter(
      (x) => x.textContent.trim() !== c,
    )
    if (others.length) {
      others[0].click()
      return true
    }
    return false
  }, correct)
}

const firstEn = (await remainingEn())[0]
const firstMeaning = meaningOf.get(firstEn)
// 故意错配：点英文 → 点错误中文 → 断言英文未被锁定（可重试）
await clickEn(firstEn)
await sleep(300)
await clickWrongZh(firstMeaning)
await sleep(700)
const stillEnabled = await page.evaluate((t) => {
  const b = [...document.querySelectorAll('[data-testid="match-en"]:not([disabled])')].find(
    (x) => x.textContent.trim() === t,
  )
  return Boolean(b)
}, firstEn)
check('错配后可重试（英文未锁定）', stillEnabled)
// 重新点同一英文，点正确中文完成第 1 对
await clickEn(firstEn)
await sleep(300)
await clickZhByMeaning(firstMeaning)
await sleep(500)
// 剩余 9 对全部配对
for (let i = 1; i < 10; i++) {
  const en = (await remainingEn())[0]
  if (!en) break
  if (!meaningOf.has(en)) {
    check(`第 ${i + 1} 对词「${en}」在词表中`, false)
    break
  }
  await clickEn(en)
  await sleep(250)
  await clickZhByMeaning(meaningOf.get(en))
  await sleep(400)
}
// 最后一对成功后组件 setTimeout(onDone, 600) 才切结算页，显式等待避免竞速
let matchSettled = false
try {
  await page.waitForFunction(() => document.body.innerText.includes('全部配对成功'), { timeout: 5000 })
  matchSettled = true
} catch {
  matchSettled = false
}
check('配对完成出现结算', matchSettled)
check('配对计入今日测验任务', matchSettled && (await page.evaluate(() => document.body.innerText.includes('今日测验任务完成'))))
```

说明：本流程在 fresh profile 下已学词只有 6 个（前序步骤产生）< 10，词池自动落到全词库，保证必然出满 10 对。

- [ ] **Step 2: 跑测试确认「红」**

`dist/` 是旧构建。启动 preview（后台，若 4173 被旧进程占用先 `taskkill //F //PID <pid>`），运行：

```bash
node scripts/e2e-learn.mjs
```

预期：原 14 项全 ✅（含第 7 步测验出题），新增「配对模式菜单入口」「配对板出题 10 对」「错配后可重试」「配对完成出现结算」「配对计入今日测验任务」❌——RED 确认。

- [ ] **Step 3: 提交**

```bash
git add scripts/e2e-learn.mjs
git commit -m "test(e2e): 测验配对模式断言（先红）

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 2: buildMatchRound 与 MatchingBoard 组件

**Files:**
- Modify: `src/services/quizEngine.ts`
- Create: `src/components/MatchingBoard.tsx`

- [ ] **Step 1: quizEngine.ts 追加 buildMatchRound**

在 `buildLearnQuestions` 之后、`streakBonus` 之前插入：

```ts
/**
 * 生成配对局目标词，双重去重：
 * 1) 同一词形（不区分大小写）只保留词表顺序的第一个词条——词库有 75 个
 *    同词不同义词形（fall=落下/秋天、watch=手表/观看），不去重会让板上出现
 *    两个 "watch"，既困扰孩子，也让「英文→词义」映射无法消歧
 * 2) 入选词之间词义互不相同——否则两个相同中文都"正确"，判定歧义
 */
export function buildMatchRound(words: Word[], count = 10): Word[] {
  const byForm = new Map<string, Word>()
  for (const w of words) {
    const form = w.english.trim().toLowerCase()
    if (!byForm.has(form)) byForm.set(form, w)
  }
  const picked: Word[] = []
  const seen = new Set<string>()
  for (const w of shuffle([...byForm.values()])) {
    const m = w.meaning.trim()
    if (seen.has(m)) continue
    seen.add(m)
    picked.push(w)
    if (picked.length === count) break
  }
  return picked
}
```

- [ ] **Step 2: 创建 MatchingBoard.tsx**，完整内容：

```tsx
import { useMemo, useState } from 'react'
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
        setTimeout(onDone, 600) // 等最后一对的绿色动画播完再结算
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
```

- [ ] **Step 3: 类型检查与静态检查**

```bash
npx tsc -b
npm run lint
```

预期：无错误（新增导出暂无调用方不影响 noUnusedLocals）。

- [ ] **Step 4: 提交**

```bash
git add src/services/quizEngine.ts src/components/MatchingBoard.tsx
git commit -m "feat(quiz): buildMatchRound 出题函数与 MatchingBoard 配对组件

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 3: Quiz.tsx 集成第四模式（转绿）

**Files:**
- Modify: `src/pages/Quiz.tsx`

- [ ] **Step 1: 整体替换 Quiz.tsx 为以下内容**（未列出的函数体与原版逐字相同）：

```tsx
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import CoinBurst from '../components/CoinBurst'
import Mascot from '../components/Mascot'
import MatchingBoard from '../components/MatchingBoard'
import { buildMatchRound, buildQuiz, streakBonus } from '../services/quizEngine'
import { speak } from '../services/speech'
import { useVocabStore } from '../stores/vocabStore'
import { useTaskStore } from '../stores/taskStore'
import { useUserStore } from '../stores/userStore'
import type { QuizMode, QuizQuestion, Word } from '../types'

type Mode = QuizMode | 'match'

const MODES: { id: Mode; emoji: string; label: string; desc: string }[] = [
  { id: 'en2zh', emoji: '🇬🇧', label: '看英文选中文', desc: '读出单词，选对释义' },
  { id: 'zh2en', emoji: '🇨🇳', label: '看中文选英文', desc: '看到中文，选出单词' },
  { id: 'audio2en', emoji: '👂', label: '听发音选单词', desc: '竖起小耳朵听一听' },
  { id: 'match', emoji: '🔗', label: '中英配对', desc: '10 个单词找到它的意思' },
]

type Stage = 'menu' | 'quiz' | 'result'

export default function Quiz() {
  const navigate = useNavigate()
  const words = useVocabStore((s) => s.words)
  const progress = useVocabStore((s) => s.progress)
  const setQuizDone = useTaskStore((s) => s.setQuizDone)
  const addCoins = useUserStore((s) => s.addCoins)
  const setQuizScore = useUserStore((s) => s.setQuizScore)

  const [stage, setStage] = useState<Stage>('menu')
  const [mode, setMode] = useState<Mode>('en2zh')
  const [questions, setQuestions] = useState<QuizQuestion[]>([])
  const [matchWords, setMatchWords] = useState<Word[]>([])
  const [qi, setQi] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  const [correctCount, setCorrectCount] = useState(0)
  const [streak, setStreak] = useState(0)
  const [maxStreak, setMaxStreak] = useState(0)
  const [coins, setCoins] = useState(0)
  const [burst, setBurst] = useState(0)

  // 优先用已学单词出题，不足时用全部词库
  const learnedWords = useMemo(() => {
    const lw = words.filter((w) => progress[w.id]?.status !== 'new')
    return lw.length >= 4 ? lw : words
  }, [words, progress])

  function start(m: Mode) {
    if (m === 'match') {
      // 配对模式需 10 个词义唯一的目标词
      const pool = learnedWords.length >= 10 ? learnedWords : words
      const mw = buildMatchRound(pool, 10)
      if (!mw.length) return
      setMode(m)
      setMatchWords(mw)
      setCoins(0)
      setStage('quiz')
      return
    }
    const qs = buildQuiz(learnedWords, m, 10)
    if (!qs.length) return
    setMode(m)
    setQuestions(qs)
    setQi(0)
    setPicked(null)
    setCorrectCount(0)
    setStreak(0)
    setCoins(0)
    setStage('quiz')
    if (m === 'audio2en') setTimeout(() => speak(qs[0].word.english), 300)
  }

  function pick(i: number) {
    if (picked !== null) return
    setPicked(i)
    const q = questions[qi]
    const ok = i === q.correctIndex
    if (ok) {
      const newStreak = streak + 1
      const gain = 5 + streakBonus(newStreak)
      setStreak(newStreak)
      setMaxStreak((m) => Math.max(m, newStreak))
      setCorrectCount((c) => c + 1)
      setCoins((c) => c + gain)
      setBurst((b) => b + 1)
      void addCoins(gain)
    } else {
      setStreak(0)
    }
  }

  function next() {
    if (qi + 1 >= questions.length) {
      const score = Math.round((correctCount / questions.length) * 100)
      void setQuizScore(score)
      if (score >= 60) void setQuizDone()
      setStage('result')
    } else {
      const nq = qi + 1
      setQi(nq)
      setPicked(null)
      if (mode === 'audio2en') setTimeout(() => speak(questions[nq].word.english), 250)
    }
  }

  // 配对模式：每对 +5 金币（不发 CoinBurst，避免 10 连发）
  function handlePair() {
    setCoins((c) => c + 5)
    void addCoins(5)
  }

  // 配对模式完成：必然全对，不写 bestQuizScore（避免满分稀释），计入今日任务
  function handleMatchDone() {
    setBurst((b) => b + 1)
    void setQuizDone()
    setStage('result')
  }

  if (stage === 'menu') {
    return (
      <div className="flex flex-col gap-4">
        <div className="title-lg">🎯 趣味测验</div>
        <div className="text-sm text-ink-soft">选择题型，每轮 10 题 · 答对 +5 🪙 · 五连对额外 +2 🪙</div>
        {MODES.map((m) => (
          <button key={m.id} onClick={() => start(m.id)} className="card flex items-center gap-4 p-4 text-left active:scale-[0.98]">
            <span className="text-4xl">{m.emoji}</span>
            <span className="flex-1">
              <span className="block font-bold">{m.label}</span>
              <span className="block text-sm text-ink-soft">{m.desc}</span>
            </span>
            <span className="text-ink-soft">›</span>
          </button>
        ))}
      </div>
    )
  }

  if (stage === 'result') {
    if (mode === 'match') {
      return (
        <div className="flex h-full flex-col items-center justify-center gap-5 text-center">
          <CoinBurst trigger={burst} />
          <Mascot size={96} mood="excited" bubble="全部配对成功，太棒了！" />
          <div className="title-lg">全部配对成功 🎉</div>
          <div className="card flex w-full max-w-xs flex-col gap-2 p-5 text-left text-sm font-semibold">
            <div>🔗 配对 {matchWords.length}/{matchWords.length} 对</div>
            <div>🪙 获得金币 +{coins}</div>
            <div className="text-mint">今日测验任务完成 ✓</div>
          </div>
          <div className="flex gap-3">
            <button className="btn btn-ghost" onClick={() => navigate('/')}>回首页</button>
            <button className="btn btn-candy" onClick={() => setStage('menu')}>再来一轮</button>
          </div>
        </div>
      )
    }
    const score = Math.round((correctCount / questions.length) * 100)
    return (
      <div className="flex h-full flex-col items-center justify-center gap-5 text-center">
        <CoinBurst trigger={burst} />
        <Mascot size={96} mood={score >= 60 ? 'excited' : 'thinking'} bubble={score === 100 ? '满分！太厉害了！' : score >= 60 ? '不错哦，继续加油！' : '别灰心，再来一次！'} />
        <div className="title-lg">本轮得分 {score} 分</div>
        <div className="card flex w-full max-w-xs flex-col gap-2 p-5 text-left text-sm font-semibold">
          <div>✅ 答对 {correctCount} / {questions.length} 题</div>
          <div>🔥 最高连对 {maxStreak}</div>
          <div>🪙 获得金币 +{coins}</div>
          {score >= 60 && <div className="text-mint">今日测验任务完成 ✓</div>}
        </div>
        <div className="flex gap-3">
          <button className="btn btn-ghost" onClick={() => navigate('/')}>回首页</button>
          <button className="btn btn-candy" onClick={() => setStage('menu')}>再来一轮</button>
        </div>
      </div>
    )
  }

  // 配对模式答题页（须在 questions[qi] 取值之前提前返回，此时 questions 为空数组）
  if (mode === 'match') {
    return (
      <div className="flex h-full flex-col gap-4">
        <CoinBurst trigger={burst} />
        <div className="flex items-center gap-3">
          <button className="btn btn-ghost !px-3 !py-2" onClick={() => setStage('menu')}>←</button>
          <div className="flex-1 font-bold">🔗 中英配对</div>
        </div>
        <div className="flex-1 overflow-y-auto pb-2">
          <MatchingBoard words={matchWords} onPair={handlePair} onDone={handleMatchDone} />
        </div>
      </div>
    )
  }

  const q = questions[qi]
  if (!q) return null

  return (
    <div className="flex h-full flex-col gap-4">
      <CoinBurst trigger={burst} />
      <div className="flex items-center gap-3">
        <button className="btn btn-ghost !px-3 !py-2" onClick={() => setStage('menu')}>←</button>
        <div className="flex-1">
          <div className="flex h-2.5 overflow-hidden rounded-full bg-candy-light">
            <div className="bg-candy transition-all" style={{ width: `${(qi / questions.length) * 100}%` }} />
          </div>
        </div>
        <div className="text-sm font-extrabold text-ink-soft">{qi + 1}/{questions.length}</div>
        {streak >= 2 && <div className="text-sm font-extrabold text-candy-dark">🔥{streak}</div>}
      </div>

      {/* 题干 */}
      <div className="card flex flex-col items-center gap-3 p-6 text-center">
        {mode === 'en2zh' && (
          <>
            <div className="text-3xl font-extrabold">{q.word.english}</div>
            <div className="phonetic">/{q.word.phonetic ?? ''}/</div>
            <button className="btn btn-sunny !px-4 !py-2 text-sm" onClick={() => speak(q.word.english)}>🔊 发音</button>
          </>
        )}
        {mode === 'zh2en' && <div className="text-3xl font-extrabold">{q.word.meaning}</div>}
        {mode === 'audio2en' && (
          <>
            <button className="btn btn-sunny !px-6 !py-3 text-lg" onClick={() => speak(q.word.english)}>🔊 点击听发音</button>
            <div className="text-sm text-ink-soft">你听到了哪个单词？</div>
          </>
        )}
      </div>

      {/* 选项 */}
      <div className="grid grid-cols-2 gap-3">
        {q.options.map((opt, i) => {
          const showRight = picked !== null && i === q.correctIndex
          const showWrong = picked === i && i !== q.correctIndex
          return (
            <motion.button
              key={opt + i}
              whileTap={{ scale: picked === null ? 0.96 : 1 }}
              onClick={() => pick(i)}
              className={`card p-4 text-center text-lg font-bold transition-colors ${
                showRight
                  ? '!border-mint !bg-mint-light'
                  : showWrong
                    ? '!border-candy !bg-candy-light'
                    : ''
              }`}
            >
              {opt}
              {showRight && ' ✓'}
              {showWrong && ' ✗'}
            </motion.button>
          )
        })}
      </div>

      {picked !== null && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex items-center justify-between gap-3">
          <div className="text-sm font-bold text-ink-soft">
            {q.word.english} = {q.word.meaning}
          </div>
          <button className="btn btn-candy" onClick={next}>{qi + 1 >= questions.length ? '看结果' : '下一题'}</button>
        </motion.div>
      )}
      <div className="pb-2" />
    </div>
  )
}
```

要点说明：
- `mode === 'match'` 的答题页分支必须位于 `const q = questions[qi]` 之前（配对模式下 questions 为空数组，否则落入 `if (!q) return null`）
- result 阶段先分支配对模式（避免 `correctCount / 0` 的 NaN 得分）
- 配对模式菜单固定在最后一项，第一项仍是「看英文选中文」（E2E 第 7 步依赖）

- [ ] **Step 2: 构建 + 静态检查**

```bash
npm run build
npm run lint
```

预期：构建成功、lint 无错误。

- [ ] **Step 3: 跑 E2E 确认「绿」**

preview 服务保持运行（代码已变，需重新 `npm run build` 后由 preview 自动服务新 dist——vite preview 每次请求实时读 dist，build 覆盖即可）：

```bash
npm run build
node scripts/e2e-learn.mjs
```

预期：18 项检查全 ✅（原 14 + 新增 4），结尾 `🎉 E2E: 18 通过, 0 失败`。

- [ ] **Step 4: 跑全量测试**

```bash
npm test
```

预期：冒烟 7 页 ✅ + E2E 18 项 ✅。

- [ ] **Step 5: 提交**

```bash
git add src/pages/Quiz.tsx
git commit -m "feat(quiz): 趣味测验新增中英配对模式

- 左列 10 英文、右列打乱中文，点选配对，可重试直到全对
- 每对 +5 金币；完成计入今日测验任务但不写 bestQuizScore
- 出题按词义去重，避免两个正确中文

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

## Self-Review 记录

- **Spec 覆盖**：出题去重→Task 2 Step 1；配对交互三态/发音/错配重试/进度/onDone→Task 2 Step 2；金币+5/不写 setQuizScore/setQuizDone/结果页分支→Task 3；菜单文案→Task 3 MODES；E2E 第 8 步（含故意错配验证可重试）→Task 1。无遗漏。
- **占位符扫描**：所有代码步骤完整给出，无 TBD/「适当处理」类描述。
- **类型一致性**：`buildMatchRound(words, count=10): Word[]`、`MatchingBoard({words, onPair, onDone})`、`data-testid`（`match-en`/`match-zh`）与 disabled 锁定语义在 Task 1（E2E）与 Task 2（实现）间一致；`Mode`/`handlePair`/`handleMatchDone`/`matchWords` 命名在 Task 3 全文一致；`meaningOf` 映射在 e2e 第 8 步复用既有定义。
- **与既有测试的兼容性**：E2E 第 7 步点击第一个 `button.card`，配对卡片在 MODES 末位，不受影响（已核对）。
