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

// 2. 选主题 → 自动按每日目标分配 → 今日任务页 → 开始学习
//    主题卡片现在会先写今日计划再跳到 /#/daily，因此要两步
const picked = await page.evaluate(() => {
  const cards = [...document.querySelectorAll('[data-testid="topic-card"]')]
  const c = cards.find((x) => x.textContent.includes('服装和配饰'))
  if (c) {
    c.click()
    return true
  }
  return false
})
check('点主题卡后进入今日任务页', picked)
await sleep(1500)
const startBtn = await page.evaluate(() => {
  const b = document.querySelector('[data-testid="start-daily-learn"]')
  if (b) {
    b.click()
    return true
  }
  return false
})
check('今日任务页可开始学习', startBtn)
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

// 词库中存在同一词形对应多个词义（如 path 既可是「路径」也可是「小路」），
// 因此配对必须按 Word.id 而非文本匹配：英文按钮与中文按钮共享同一 data-word-id。
async function remainingEnItems() {
  return page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="match-en"]:not([disabled])')].map((b) => ({
      id: b.dataset.wordId,
      text: b.textContent.trim(),
    })),
  )
}
async function clickEnById(id) {
  return page.evaluate((i) => {
    const b = document.querySelector(`[data-testid="match-en"]:not([disabled])[data-word-id="${i}"]`)
    if (!b) return false
    b.click()
    return true
  }, id)
}
async function clickZhById(id) {
  return page.evaluate((i) => {
    const b = document.querySelector(`[data-testid="match-zh"]:not([disabled])[data-word-id="${i}"]`)
    if (!b) return false
    b.click()
    return true
  }, id)
}
// 点一个 id 不同的中文，制造错配
async function clickWrongZhById(id) {
  return page.evaluate((i) => {
    const others = [...document.querySelectorAll('[data-testid="match-zh"]:not([disabled])')].filter(
      (b) => b.dataset.wordId !== i,
    )
    if (!others.length) return false
    others[0].click()
    return true
  }, id)
}

const firstItem = (await remainingEnItems())[0]
const firstEn = firstItem.text
// 故意错配：点英文 → 点错误中文 → 断言英文未被锁定（可重试）
await clickEnById(firstItem.id)
await sleep(300)
await clickWrongZhById(firstItem.id)
await sleep(700)
const stillEnabled = await page.evaluate((t) => {
  const b = [...document.querySelectorAll('[data-testid="match-en"]:not([disabled])')].find(
    (x) => x.textContent.trim() === t,
  )
  return Boolean(b)
}, firstEn)
check('错配后可重试（英文未锁定）', stillEnabled)
// 重新点同一英文，点正确中文完成第 1 对
await clickEnById(firstItem.id)
await sleep(300)
await clickZhById(firstItem.id)
await sleep(500)
// 剩余 9 对：逐对配对并校验计数 +1，未生效则等板面恢复后重试
// 组件在错配红框动画的 500ms 内会吞掉所有点击（MatchingBoard.tsx:33/39 的 wrongPair 守卫），
// 因此不能假设一次「点英文 + 点中文」必然生效，必须按进度计数驱动。
async function matchedCount() {
  return page.evaluate(() => {
    const m = document.body.innerText.match(/已配对\s*(\d+)\/\d+/)
    return m ? Number(m[1]) : -1
  })
}
// 等错配动画结束：板面上没有红色（candy）状态的按钮
async function waitBoardReady() {
  try {
    await page.waitForFunction(
      () => {
        const all = [...document.querySelectorAll('[data-testid="match-en"],[data-testid="match-zh"]')]
        return all.every((b) => !b.className.includes('candy'))
      },
      { timeout: 3000 },
    )
    return true
  } catch {
    return false
  }
}
let pairsDone = await matchedCount()
for (let guard = 0; guard < 40 && pairsDone < 10; guard++) {
  if (!(await waitBoardReady())) break
  const item = (await remainingEnItems())[0]
  if (!item) break
  const before = pairsDone
  await clickEnById(item.id)
  await sleep(150)
  await clickZhById(item.id)
  await sleep(250)
  pairsDone = await matchedCount()
  if (pairsDone <= before) await sleep(200) // 本次点击被错配动画吞掉，下一轮重试
}
if (pairsDone < 10) console.log(`\n配对未完成：仅 ${pairsDone}/10 对`)
check(`10 对全部配对（已配对 ${pairsDone}/10）`, pairsDone === 10)
// 最后一对成功后组件 setTimeout(onDone, 600) 才切结算页，显式等待避免竞速
let matchSettled = false
try {
  await page.waitForFunction(() => document.body.innerText.includes('全部配对成功'), { timeout: 5000 })
  matchSettled = true
} catch {
  matchSettled = false
}
if (!matchSettled) {
  // 失败时打印板面状态，用于区分「功能缺陷」与「测试时序不稳」
  const diag = await page.evaluate(() => ({
    progress: (document.body.innerText.match(/已配对\s*\d+\/\d+/) ?? ['无'])[0],
    leftEn: [...document.querySelectorAll('[data-testid="match-en"]:not([disabled])')].map((b) => b.textContent.trim()),
    leftZh: [...document.querySelectorAll('[data-testid="match-zh"]:not([disabled])')].map((b) => b.textContent.trim()),
  }))
  console.log('\n配对未完成的板面诊断:')
  console.log(`  进度: ${diag.progress}`)
  console.log(`  剩余英文(${diag.leftEn.length}): ${JSON.stringify(diag.leftEn)}`)
  console.log(`  剩余中文(${diag.leftZh.length}): ${JSON.stringify(diag.leftZh)}`)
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
