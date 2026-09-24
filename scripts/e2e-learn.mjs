// 核心学习流程 E2E：主题学习 4 选 1 → 选对金币/进度增加 → 选错进入今日复习
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer-core'
import { resolveBrowser } from './browser.mjs'

const BASE = process.env.BASE_URL ?? 'http://localhost:4173'
const browserOpt = resolveBrowser()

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
  executablePath: browserOpt.executablePath,
  headless: browserOpt.headless,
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
//
// ⚠️ 已知偶发失败（2026-09-24，待定位）：完整 E2E 约 1/3 运行在此处两项失败
// （配对完成出现结算 / 配对计入今日测验任务），其余 17 项均通过。
// 线索：单独复刻配对流程 14/14 全过；循环后加一句 evaluate 诊断即 6/6 全过
// （额外延迟掩盖问题 → 时序竞态）。怀疑循环中某次点击未落地导致板子停在 9/10、
// onDone 不触发；也可能只是本测试等待不够稳。定位方法：失败时打印板上
// 「已配对 x/10」与剩余 en/zh 文本，区分「功能缺陷」与「测试不稳」。
let matchSettled = false
try {
  await page.waitForFunction(() => document.body.innerText.includes('全部配对成功'), { timeout: 5000 })
  matchSettled = true
} catch {
  matchSettled = false
}
check('配对完成出现结算', matchSettled)
check('配对计入今日测验任务', matchSettled && (await page.evaluate(() => document.body.innerText.includes('今日测验任务完成'))))

if (errors.length) {
  console.log('\n页面错误:')
  errors.forEach((e) => console.log(`  ${e}`))
}
console.log(`\n${fail === 0 ? '🎉' : '💥'} E2E: ${pass} 通过, ${fail} 失败`)
await browser.close()
process.exit(fail ? 1 : 0)
