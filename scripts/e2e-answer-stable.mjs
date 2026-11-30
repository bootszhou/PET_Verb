// 回归测试：点选的选项不能在作答后被重新打乱
//
// 曾经的 bug：Learning 页的 questions 用 useMemo 依赖 deck/words 计算，
// 而答题会写入 progress 与今日任务，导致 planWords 变成新数组 →
// questions 重新 useMemo → buildLearnQuestions 里的 shuffle 把四个选项整体换位。
// 用户点对了正确项，界面却把一个「错项」标成红色，看起来像"点对判错"。
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer-core'
import { resolveBrowser } from './browser.mjs'

const BASE = process.env.BASE_URL ?? 'http://localhost:4173'
const browserOpt = resolveBrowser()

const here = dirname(fileURLToPath(import.meta.url))
const raw = JSON.parse(readFileSync(join(here, '../public/vocab.json'), 'utf8'))
const meaningOf = new Map()
for (const cat of raw) {
  for (const e of cat.entries) {
    if (!meaningOf.has(e.word)) meaningOf.set(e.word, e.meaning.trim())
  }
}

const browser = await puppeteer.launch({
  executablePath: browserOpt.executablePath,
  headless: browserOpt.headless,
  args: ['--mute-audio', '--window-size=414,896'],
})
const page = await browser.newPage()
await page.setViewport({ width: 414, height: 896 })
const errors = []
page.on('pageerror', (err) => errors.push(err.message))

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let pass = 0
let fail = 0
function check(name, ok, extra) {
  if (ok) {
    pass++
    console.log(`✅ ${name}`)
  } else {
    fail++
    console.log(`❌ ${name}${extra ? ` — ${extra}` : ''}`)
  }
}

// 全新状态，每日目标 10
await page.goto(BASE + '/', { waitUntil: 'networkidle0' })
await sleep(2000)
await page.evaluate(async () => {
  const dbs = await indexedDB.databases()
  await Promise.all(
    dbs.map(
      (d) =>
        new Promise((res) => {
          const r = indexedDB.deleteDatabase(d.name)
          r.onsuccess = r.onerror = r.onblocked = () => res()
        }),
    ),
  )
  localStorage.clear()
})
await page.reload({ waitUntil: 'networkidle0' })
await sleep(2600)

// 直接进今日任务学习页（走主题卡 → 开始学习）
await page.goto(BASE + '/#/topics', { waitUntil: 'networkidle0' })
await sleep(1400)
await page.evaluate(() => {
  const card = [...document.querySelectorAll('[data-testid="topic-card"]')].find((c) =>
    (c.textContent ?? '').includes('环境'),
  )
  if (card) card.click()
})
await sleep(1600)
await page.evaluate(() => {
  const b = document.querySelector('[data-testid="daily-start-partial"]')
  if (b) b.click()
})
await sleep(1000)
await page.evaluate(() => {
  const b = document.querySelector('[data-testid="start-daily-learn"]')
  if (b) b.click()
})
await sleep(2000)

const readOptions = () =>
  page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="learn-option"]')].map((o) =>
      (o.textContent ?? '').replace(/[✓✗]/g, '').trim(),
    ),
  )
const readWord = () =>
  page.evaluate(() => document.querySelector('[data-testid="learn-word"]')?.textContent?.trim() ?? '')

// 连续作答，每答一题都校验「选项序列没有被换位」
const ROUNDS = 8
let shuffledRounds = 0
let misMarkedRounds = 0
for (let n = 0; n < ROUNDS; n++) {
  const word = await readWord()
  if (!word) break
  const before = await readOptions()
  const correct = meaningOf.get(word)
  const clickIdx = correct ? before.findIndex((t) => t === correct) : 0
  const idx = clickIdx >= 0 ? clickIdx : 0

  await page.evaluate((i) => {
    const opts = [...document.querySelectorAll('[data-testid="learn-option"]')]
    opts[i]?.click()
  }, idx)
  // 等待写入完成（mark + answerWord + 可能的重渲染）
  await sleep(1100)

  const after = await readOptions()
  const sameOrder = before.length === after.length && before.every((t, i) => t === after[i])
  if (!sameOrder) {
    shuffledRounds++
    console.log(`   ⚠️ 第 ${n + 1} 题选项换位: ${JSON.stringify(before)} -> ${JSON.stringify(after)}`)
  }

  // 点中的那格必须被标成✓（当它确实是正确项时），且文字没变
  const markedRight = await page.evaluate((i) => {
    const opts = [...document.querySelectorAll('[data-testid="learn-option"]')]
    return (opts[i]?.textContent ?? '').includes('✓')
  }, idx)
  const clickedIsCorrect = clickIdx >= 0
  if (clickedIsCorrect && !markedRight) {
    misMarkedRounds++
    console.log(`   ⚠️ 第 ${n + 1} 题点对却未标✓（${word}）`)
  }

  // 进入下一题
  const nxt = await page.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find((x) =>
      ['下一词', '看结果'].includes((x.textContent ?? '').trim()),
    )
    if (b) {
      b.click()
      return true
    }
    return false
  })
  if (!nxt) break
  await sleep(700)
}

check(`连答 ${ROUNDS} 题选项顺序从未换位`, shuffledRounds === 0, `换位 ${shuffledRounds} 次`)
check(`点中正确项都被标成✓`, misMarkedRounds === 0, `误判 ${misMarkedRounds} 次`)
check('全程无页面错误', errors.length === 0, errors[0])

console.log(`\n${fail === 0 ? '🎉' : '💥'} 选项稳定性: ${pass} 通过, ${fail} 失败`)
await browser.close()
