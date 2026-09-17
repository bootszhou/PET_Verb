# 主题学习 4 选 1 词义选择 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 主题学习页（Learn）由「闪卡 + 认识/不认识自评」改为「看英文选中文词义的 4 选 1 测验」，选对记已认识、选错记不认识并进复习队列。

**Architecture:** 复用现有 Quiz 页的出题与交互模式。`quizEngine.ts` 新增 `buildLearnQuestions(deck, allWords)` 纯函数（每词 4 个词义选项：1 正确 + 3 个同主题干扰项，词义去重，不足时全词库补足）；`Learn.tsx` 重写为题干卡 + 2×2 选项 + ✓/✗ 反馈 + 「下一词」；`FlashCard.tsx` 删除。E2E 测试先行改写（红），再实现（绿）。

**Tech Stack:** React 19 + TS + Vite + Tailwind 4 + framer-motion；测试为 puppeteer-core 驱动本机 Edge 的 E2E 脚本（本项目无单元测试运行器，TDD 以 E2E 作为红-绿信号，符合仓库既有约定）。

**Spec:** `docs/superpowers/specs/2026-09-17-theme-learn-quiz-design.md`

**关键事实（执行者无需重新调研）：**
- `QuizQuestion` 类型：`{ word: Word; options: string[]; correctIndex: number; mode: QuizMode }`（`src/types.ts`）
- `mark(wordId, known)` 内部走 `scheduleNext`：known=true → `nextReviewAt = +1 天`；known=false → `nextReviewAt = now`（立即进今日复习）
- E2E 重进主题时，已答对的词 status='learning' 且明日才到期（排序 rank 2/3），未学新词 rank 0 排最前 —— 答错路径必然命中全新词，不受前一轮污染
- 词库 293 组重复词义，`sameMeaning` 去重必须保留；本计划额外做干扰项之间互不去重的防护（Set 去重）
- 测试/预览服务：`npm run preview`（默认 4173 端口，服务 `dist/`）；每次改代码后须重新 `npm run build`
- tsconfig 无 `strict`/`noUncheckedIndexedAccess`；`verbatimModuleSyntax: true` 要求类型导入必须 `import type`

---

### Task 1: 改写 E2E 测试为 4 选 1 流程（先红）

**Files:**
- Modify: `scripts/e2e-learn.mjs`

- [ ] **Step 1: 整体重写 e2e-learn.mjs**

文件完整内容：

```js
// 核心学习流程 E2E：主题学习 4 选 1 → 选对金币/进度增加 → 选错进入今日复习
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer-core'

const BASE = process.env.BASE_URL ?? 'http://localhost:4173'
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'

// 英文 → 词义 映射（App 首次导入与测试读的是同一份 public/vocab.json，数据一致）
const here = dirname(fileURLToPath(import.meta.url))
const raw = JSON.parse(readFileSync(join(here, '../public/vocab.json'), 'utf8'))
const meaningOf = new Map()
for (const cat of raw) {
  for (const e of cat.entries) {
    if (!meaningOf.has(e.word)) meaningOf.set(e.word, e.meaning.trim())
  }
}

const browser = await puppeteer.launch({
  executablePath: EDGE,
  headless: 'new',
  args: ['--mute-audio', '--window-size=414,896'],
})
const page = await browser.newPage()
await page.setViewport({ width: 414, height: 896 })
const errors = []
page.on('pageerror', (err) => errors.push(err.message))

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function clickButton(text) {
  return page.evaluate((t) => {
    const btns = [...document.querySelectorAll('button')]
    const b = btns.find((x) => x.textContent.includes(t) && !x.disabled)
    if (b) {
      b.click()
      return true
    }
    return false
  }, text)
}
// 读取当前题干单词
async function currentWord() {
  return page.evaluate(
    () => document.querySelector('[data-testid="learn-word"]')?.textContent?.trim() ?? '',
  )
}
// 点击与正确词义精确匹配的选项（trim 后全等，避免"包"误配"书包"）
async function clickCorrect() {
  const meaning = meaningOf.get(await currentWord())
  if (!meaning) return false
  return page.evaluate((m) => {
    const opts = [...document.querySelectorAll('[data-testid="learn-option"]')]
    const b = opts.find((x) => x.textContent.trim() === m)
    if (b) {
      b.click()
      return true
    }
    return false
  }, meaning)
}
// 故意点击一个错误选项（词义与正确答案不同）
async function clickWrong() {
  const meaning = meaningOf.get(await currentWord())
  if (!meaning) return false
  return page.evaluate((m) => {
    const opts = [...document.querySelectorAll('[data-testid="learn-option"]')]
    const others = opts.filter((x) => x.textContent.trim() !== m)
    if (others.length) {
      others[0].click()
      return true
    }
    return false
  }, meaning)
}
let pass = 0
let fail = 0
function check(name, ok) {
  if (ok) {
    pass++
    console.log(`✅ ${name}`)
  } else {
    fail++
    console.log(`❌ ${name}`)
  }
}

const THEME_URL = `${BASE}/#/learn/%E6%9C%8D%E8%A3%85%E5%92%8C%E9%85%8D%E9%A5%B0`

// 1. 打开首页等待加载
await page.goto(BASE + '/#/topics', { waitUntil: 'networkidle0' })
await sleep(2500)
const hasTopics = await page.evaluate(() => document.body.innerText.includes('服装和配饰'))
check('主题列表加载（23 个主题）', hasTopics)

// 2. 进入第一个主题学习（应为 4 选 1 出题）
await page.click('a[href="#/learn/%E6%9C%8D%E8%A3%85%E5%92%8C%E9%85%8D%E9%A5%B0"]')
await sleep(1500)
const optionCount = await page.evaluate(
  () => document.querySelectorAll('[data-testid="learn-option"]').length,
)
check('学习页以 4 选 1 出题', optionCount === 4)

// 3. 连续 3 词选对
for (let i = 0; i < 3; i++) {
  check(`第 ${i + 1} 词选对`, await clickCorrect())
  await sleep(500)
  await clickButton('下一词')
  await sleep(700)
}

// 4. 验证金币与进度（回到首页）
await page.goto(BASE + '/#/', { waitUntil: 'networkidle0' })
await sleep(2000)
const homeText = await page.evaluate(() => document.body.innerText)
check('今日任务已记录新学 3 词', homeText.includes('新学 3/10'))
check('金币增加 (>=6)', /🪙\s*[6-9]|🪙\s*\d{2,}/.test(homeText))

// 5. 答错路径：再次进入主题，前 3 张是未学过的新词（答对的词明日才到期，排序靠后），故意选错
await page.goto(THEME_URL, { waitUntil: 'networkidle0' })
await sleep(1500)
for (let i = 0; i < 3; i++) {
  check(`第 ${i + 1} 词选错`, await clickWrong())
  await sleep(500)
  await clickButton('下一词')
  await sleep(700)
}

// 6. 复习页：答错的词立即到期，应进入今日复习
await page.goto(BASE + '/#/review', { waitUntil: 'networkidle0' })
await sleep(2000)
const reviewText = await page.evaluate(() => document.body.innerText)
check('错题本收录了答错的词', reviewText.includes('今日复习') && !reviewText.includes('还没有错题'))
const dueOpened = await page.evaluate(() => {
  const tabs = [...document.querySelectorAll('button')]
  const dueTab = tabs.find((b) => b.textContent.includes('今日复习'))
  const m = dueTab?.textContent.match(/(\d+)/)
  return m ? Number(m[1]) : 0
})
check(`答错的词出现在今日复习 (${dueOpened} 个待复习)`, dueOpened >= 3)
const chipClicked = await page.evaluate(() => {
  const grid = document.querySelectorAll('.grid button')
  const first = grid[0]
  if (first) {
    first.click()
    return true
  }
  return false
})
await sleep(600)
check('复习弹层可打开', chipClicked && (await page.evaluate(() => document.body.innerText.includes('显示释义'))))

// 7. 测验页能开始一轮（选择"看英文选中文"）
await page.goto(BASE + '/#/quiz', { waitUntil: 'networkidle0' })
await sleep(1500)
await page.click('button.card')
await sleep(800)
const quizText = await page.evaluate(() => document.body.innerText)
check('测验出题（出现选项与进度）', quizText.includes('10') && (quizText.includes('✓') || quizText.length > 50))

if (errors.length) {
  console.log('\n页面错误:')
  errors.forEach((e) => console.log(`  ${e}`))
}
console.log(`\n${fail === 0 ? '🎉' : '💥'} E2E: ${pass} 通过, ${fail} 失败`)
await browser.close()
process.exit(fail ? 1 : 0)
```

- [ ] **Step 2: 跑测试确认「红」**

当前 `dist/` 是旧实现（闪卡 + 认识/不认识按钮，无 `data-testid`）。启动预览并在后台运行：

```bash
cd d:/作业/PET/pet-vocab-web
npm run preview -- --port 4173 --strictPort
```

另开终端运行（预览服务保持运行，后续任务复用）：

```bash
node scripts/e2e-learn.mjs
```

预期：「学习页以 4 选 1 出题」「第 1~3 词选对」等学习流程检查 ❌ 失败（旧 UI 无对应 testid），首页金币/新学检查也 ❌；主题列表、测验页检查 ✅。这是预期的 RED 状态。

- [ ] **Step 3: 提交**

```bash
git add scripts/e2e-learn.mjs
git commit -m "test(e2e): 学习流程改写为 4 选 1 断言（先红）

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 2: quizEngine 新增 buildLearnQuestions

**Files:**
- Modify: `src/services/quizEngine.ts`

- [ ] **Step 1: 在 `buildQuiz` 函数后追加新函数**

在 `src/services/quizEngine.ts` 中，`streakBonus` 函数之前，插入：

```ts
/**
 * 生成主题学习题：deck 中每个词一题（保持 deck 顺序），
 * 干扰项优先同主题（deck 内）抽取，词义去重；不足 3 个时从全词库补足
 */
export function buildLearnQuestions(deck: Word[], allWords: Word[]): QuizQuestion[] {
  return deck.map((word) => {
    const sameTheme = deck.filter((w) => w.id !== word.id && !sameMeaning(w, word))
    const rest = allWords.filter(
      (w) => w.category !== word.category && w.id !== word.id && !sameMeaning(w, word),
    )
    // 干扰项词义互不相同且不与目标词相同，保证 4 个选项唯一
    const seen = new Set<string>([word.meaning.trim()])
    const picked: Word[] = []
    for (const w of [...sameTheme, ...rest]) {
      const m = w.meaning.trim()
      if (seen.has(m)) continue
      seen.add(m)
      picked.push(w)
      if (picked.length === 3) break
    }
    const all = shuffle([word, ...picked])
    return {
      word,
      mode: 'en2zh',
      options: all.map((w) => w.meaning),
      correctIndex: all.findIndex((w) => w.id === word.id),
    }
  })
}
```

说明：`sameMeaning` 与 `shuffle` 是文件内已有私有函数，直接复用；返回类型 `QuizQuestion` 的 `mode: 'en2zh'` 由返回值类型上下文推断，无需 `as` 断言（与 `buildQuiz` 一致）。

- [ ] **Step 2: 类型检查与静态检查通过**

```bash
npx tsc -b
npm run lint
```

预期：均无错误（函数暂无调用方，`noUnusedLocals` 不约束导出函数）。

- [ ] **Step 3: 提交**

```bash
git add src/services/quizEngine.ts
git commit -m "feat(quizEngine): 新增 buildLearnQuestions 主题学习出题函数

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

### Task 3: 重写 Learn.tsx 并删除 FlashCard.tsx（转绿）

**Files:**
- Modify: `src/pages/Learn.tsx`
- Delete: `src/components/FlashCard.tsx`

- [ ] **Step 1: 整体替换 Learn.tsx**

文件完整内容：

```tsx
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import CoinBurst from '../components/CoinBurst'
import Mascot from '../components/Mascot'
import { buildLearnQuestions } from '../services/quizEngine'
import { useVocabStore } from '../stores/vocabStore'
import { useTaskStore } from '../stores/taskStore'
import { useUserStore } from '../stores/userStore'
import { speak } from '../services/speech'
import type { Word } from '../types'

type Phase = 'study' | 'done'

export default function Learn() {
  const { category = '' } = useParams()
  const navigate = useNavigate()
  const words = useVocabStore((s) => s.words)
  const wordsOfCategory = useVocabStore((s) => s.wordsOfCategory)
  const progressOf = useVocabStore((s) => s.progressOf)
  const mark = useVocabStore((s) => s.mark)
  const toggleFavorite = useVocabStore((s) => s.toggleFavorite)
  const addLearn = useTaskStore((s) => s.addLearn)
  const addCoins = useUserStore((s) => s.addCoins)

  // 排序：没学过的优先，其次待复习，最后已掌握的
  const deck = useMemo<Word[]>(() => {
    const list = wordsOfCategory(decodeURIComponent(category))
    const rank = (w: Word): number => {
      const p = progressOf(w.id)
      if (!p || p.status === 'new') return 0
      if (p.nextReviewAt !== undefined && p.nextReviewAt <= Date.now()) return 1
      if (p.status === 'learning') return 2
      return 3
    }
    return [...list].sort((a, b) => rank(a) - rank(b))
  }, [wordsOfCategory, progressOf, category])

  // 整轮题目一次生成：每词 4 个词义选项（3 个同主题干扰项）
  const questions = useMemo(() => buildLearnQuestions(deck, words), [deck, words])

  const [index, setIndex] = useState(0)
  const [phase, setPhase] = useState<Phase>('study')
  const [picked, setPicked] = useState<number | null>(null)
  const [knownCount, setKnownCount] = useState(0)
  const [burst, setBurst] = useState(0)
  const coinsRef = useRef(0)

  const question = questions[index]
  const word = question?.word
  const fav = word ? (progressOf(word.id)?.favorite ?? false) : false

  if (deck.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4">
        <div className="text-5xl">🫥</div>
        <div className="font-bold">这个主题暂时没有单词</div>
        <button className="btn btn-ghost" onClick={() => navigate('/topics')}>返回主题</button>
      </div>
    )
  }

  async function pick(i: number) {
    if (!word || picked !== null) return
    setPicked(i)
    const known = i === question.correctIndex
    await mark(word.id, known)
    void addLearn(1)
    if (known) {
      setKnownCount((k) => k + 1)
      coinsRef.current += 2
      setBurst((b) => b + 1)
      void addCoins(2)
    }
  }

  function next() {
    if (index + 1 >= questions.length) {
      setPhase('done')
    } else {
      setIndex((i) => i + 1)
      setPicked(null)
    }
  }

  if (phase === 'done') {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-5 text-center">
        <CoinBurst trigger={burst} />
        <Mascot size={96} mood="excited" bubble="太棒了！" />
        <div className="title-lg">完成「{decodeURIComponent(category)}」学习 🎉</div>
        <div className="card flex w-full max-w-xs flex-col gap-2 p-5 text-left text-sm font-semibold">
          <div>🃏 本轮卡片：{deck.length} 张</div>
          <div>✅ 答对：{knownCount} 个</div>
          <div>❌ 答错：{deck.length - knownCount} 个（已加入复习）</div>
          <div>🪙 本轮金币：+{coinsRef.current}</div>
        </div>
        <div className="flex gap-3">
          <button className="btn btn-ghost" onClick={() => navigate('/topics')}>返回主题</button>
          <button
            className="btn btn-candy"
            onClick={() => {
              setIndex(0)
              setPicked(null)
              setKnownCount(0)
              coinsRef.current = 0
              setPhase('study')
            }}
          >
            再学一遍
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col gap-4">
      <CoinBurst trigger={burst} />
      {/* 顶部 */}
      <div className="flex items-center gap-3">
        <button className="btn btn-ghost !px-3 !py-2" onClick={() => navigate('/topics')}>←</button>
        <div className="flex-1">
          <div className="font-bold">{decodeURIComponent(category)}</div>
          <div className="flex h-2.5 overflow-hidden rounded-full bg-candy-light">
            <div className="bg-candy transition-all" style={{ width: `${(index / questions.length) * 100}%` }} />
          </div>
        </div>
        <div className="text-sm font-extrabold text-ink-soft">{index + 1}/{questions.length}</div>
        <button
          className={`btn !px-3 !py-2 text-xl ${fav ? 'btn-candy' : 'btn-ghost'}`}
          onClick={() => word && void toggleFavorite(word.id)}
          aria-label="收藏"
        >
          {fav ? '❤️' : '🤍'}
        </button>
      </div>

      {/* 题干：英文 + 音标 + 发音 */}
      <div className="flex flex-1 flex-col justify-center">
        <div className="card mx-auto flex w-full max-w-md flex-col items-center gap-3 p-6 text-center">
          <div data-testid="learn-word" className="text-4xl font-extrabold tracking-wide">{word?.english}</div>
          <div className="phonetic text-lg">/{word?.phonetic ?? ''}/</div>
          <button
            className="btn btn-sunny mt-2 !px-4 !py-2 text-base"
            onClick={() => word && speak(word.english)}
            aria-label="播放发音"
          >
            🔊 发音
          </button>
          <div className="text-xs text-ink-soft">选出正确的词义</div>
        </div>
      </div>

      {/* 自动发音一次 */}
      <AutoSpeak text={word?.english ?? ''} />

      {/* 选项 */}
      <div className="grid grid-cols-2 gap-3">
        {question.options.map((opt, i) => {
          const showRight = picked !== null && i === question.correctIndex
          const showWrong = picked === i && i !== question.correctIndex
          return (
            <motion.button
              key={opt + i}
              data-testid="learn-option"
              whileTap={{ scale: picked === null ? 0.96 : 1 }}
              onClick={() => void pick(i)}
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
            {word?.english} = {question.options[question.correctIndex]}
          </div>
          <button className="btn btn-candy" onClick={next}>
            {index + 1 >= questions.length ? '看结果' : '下一词'}
          </button>
        </motion.div>
      )}
      <div className="pb-2" />
    </div>
  )
}

// 切到新卡片时自动播放发音（需在用户已与页面交互后，浏览器才允许）
function AutoSpeak({ text }: { text: string }) {
  useEffect(() => {
    if (text) {
      const t = setTimeout(() => speak(text), 250)
      return () => clearTimeout(t)
    }
  }, [text])
  return null
}
```

要点说明：
- `data-testid="learn-word"` / `"learn-option"` 是 E2E 的定位锚点（Task 1 已依赖）
- 答错时 `mark(id, false)` 由 `scheduleNext` 安排立即到期，行为与旧「不认识」一致
- 每张词无论对错都 `addLearn(1)`，与旧逻辑一致
- 不再有 `flipped` 状态，闪卡翻转彻底移除

- [ ] **Step 2: 删除 FlashCard.tsx**

```bash
git rm src/components/FlashCard.tsx
```

（该组件仅被 Learn.tsx 引用；Grep 确认全仓库无其他引用。）

- [ ] **Step 3: 构建 + 静态检查**

```bash
npm run build
npm run lint
```

预期：构建成功、lint 无错误。

- [ ] **Step 4: 跑 E2E 确认「绿」**

预览服务仍在后台运行（若已停止则重新 `npm run preview -- --port 4173 --strictPort`）：

```bash
node scripts/e2e-learn.mjs
```

预期：全部检查 ✅（约 12 项），结尾 `🎉 E2E: 12 通过, 0 失败`，无页面错误输出。

- [ ] **Step 5: 跑全量测试（smoke + e2e）**

```bash
npm test
```

预期：冒烟 7 页全部 ✅ 且 e2e 全绿。

- [ ] **Step 6: 提交**

```bash
git add -A
git commit -m "feat(learn): 主题学习改为 4 选 1 词义选择，移除翻卡与自评按钮

- 新增 buildLearnQuestions：同主题干扰项 + 词义去重出题
- Learn 页改为题干卡 + 2×2 选项 + ✓/✗ 反馈 + 下一词
- 选对 mark(true) +2 金币；选错 mark(false) 进今日复习
- 删除仅被 Learn 使用的 FlashCard 组件
- E2E 学习流程改写为按词表精确匹配选项的断言

Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>"
```

---

## Self-Review 记录

- **Spec 覆盖**：出题逻辑→Task 2；答题流程/判定奖励/完成页/文案→Task 3；FlashCard 清理→Task 3 Step 2；测试策略→Task 1。无遗漏。
- **占位符扫描**：所有代码步骤均为完整代码，无 TBD/TODO。
- **类型一致性**：`buildLearnQuestions(deck, allWords): QuizQuestion[]` 在 Task 2 定义、Task 3 调用一致；`data-testid`（`learn-word`/`learn-option`）与「下一词」按钮文案在实现与 E2E 间一致；`mark`/`addLearn`/`addCoins`/`CoinBurst`/`Mascot`/`speak` 均为既有 API，签名核对无误。
