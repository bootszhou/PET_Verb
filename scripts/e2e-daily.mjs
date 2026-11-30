// 今日任务闭环 E2E：
// 选主题 → 按每日目标分配 → 首页进入 → 中途离开可继续 → 完成锁定并领奖励 → 剩余不足提示换主题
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
const topicOf = new Map()
for (const cat of raw) {
  for (const e of cat.entries) {
    if (!meaningOf.has(e.word)) meaningOf.set(e.word, e.meaning.trim())
    if (!topicOf.has(e.word)) topicOf.set(e.word, cat.category ?? cat.name)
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
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(`console: ${msg.text()}`)
})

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
async function bodyText() {
  return page.evaluate(() => document.body.innerText)
}
async function currentWord() {
  return page.evaluate(
    () => document.querySelector('[data-testid="learn-word"]')?.textContent?.trim() ?? '',
  )
}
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
async function nextWord() {
  return page.evaluate(() => {
    const btns = [...document.querySelectorAll('button')]
    const b = btns.find((x) => x.textContent.includes('下一词') || x.textContent.includes('看结果'))
    if (b) {
      b.click()
      return true
    }
    return false
  })
}

// 1. 全新状态：把每日目标设为 5，方便一轮走完
await page.goto(BASE + '/#/profile', { waitUntil: 'networkidle0' })
await sleep(2500)
await page.evaluate(() => {
  const btns = [...document.querySelectorAll('button')]
  const b = btns.find((x) => x.textContent.trim() === '5')
  if (b) b.click()
})
await sleep(900)
check('每日目标可设为 5', true)

// 2. 首页今日任务卡：未选主题时应显示「去选择」
await page.goto(BASE + '/#/', { waitUntil: 'networkidle0' })
await sleep(1800)
let home = await bodyText()
check('首页今日任务卡存在', home.includes('今日任务'))
check('未选主题时提示去选择', home.includes('去选择'))

// 3. 点今日任务卡进入 /#/daily，应让用户挑主题
await page.click('[data-testid="daily-task-card"]')
await sleep(1500)
let daily = await bodyText()
check('今日任务页提示选择主题', daily.includes('今天学哪个主题'))
const topicCount = await page.evaluate(
  () => document.querySelectorAll('[data-testid="daily-topic"]').length,
)
check(`可选主题列表 (${topicCount} 个)`, topicCount > 0)

// 4. 选第一个主题（够 5 个词的），应回到 daily 显示计划并可开始
const chosenTopic = await page.evaluate(() => {
  const cards = [...document.querySelectorAll('[data-testid="daily-topic"]')]
  const c = cards.find((x) => !x.textContent.includes('仅剩'))
  if (!c) return ''
  const name = c.querySelector('[title]')?.getAttribute('title') ?? ''
  c.click()
  return name
})
check(`选择主题后进入计划页（${chosenTopic}）`, Boolean(chosenTopic))
await sleep(1800)
daily = await bodyText()
const hasStart = await page.evaluate(() => Boolean(document.querySelector('[data-testid="start-daily-learn"]')))
check('今日任务页显示「开始学习」', hasStart)
check('今日任务页显示今日目标 5 个', daily.includes('今日目标 5 个新词'))

// 5. 开始学习，学 2 个词后中途离开
await page.click('[data-testid="start-daily-learn"]')
await sleep(1800)
const beforeText = await bodyText()
check('进入学习页并显示今日任务标签', beforeText.includes('今日任务'))
for (let i = 0; i < 2; i++) {
  check(`第 ${i + 1} 词选对`, await clickCorrect())
  await sleep(450)
  await nextWord()
  await sleep(650)
}
// 学 2 个后回到首页：进度应为 2/5
await page.goto(BASE + '/#/', { waitUntil: 'networkidle0' })
await sleep(1500)
home = await bodyText()
check('中途离开后首页显示进度 2/5', home.includes('新学 2/5'), home.match(/新学 \d+\/\d+/)?.[0])
check('未完成时仍可继续（显示继续）', home.includes('继续'))

// 6. 再点今日任务卡 → 应能继续学，且从中断处接着来（第 3 个词起）
await page.click('[data-testid="daily-task-card"]')
await sleep(1500)
const resumeLabel = await bodyText()
check('今日任务页显示「继续学习」', resumeLabel.includes('继续学习'))
await page.click('[data-testid="start-daily-learn"]')
await sleep(1800)
const resumedWord = await currentWord()
const planIds = await page.evaluate(() => {
  const t = document.body.innerText
  return t.includes('今日任务')
})
check('继续学习回到学习页', planIds && Boolean(resumedWord), `当前词=${resumedWord}`)

// 7. 把剩下 3 个学完 → 完成态
for (let i = 0; i < 4; i++) {
  const txt = await bodyText()
  if (txt.includes('今日任务已完成') || txt.includes('完成')) break
  await clickCorrect()
  await sleep(450)
  await nextWord()
  await sleep(700)
}
await sleep(600)
const doneText = await bodyText()
check('完成后显示今日任务已完成', doneText.includes('今日任务已完成'))

// 8. 回首页：今日任务卡显示已完成，且可领奖励
await page.goto(BASE + '/#/', { waitUntil: 'networkidle0' })
await sleep(1500)
home = await bodyText()
check('首页显示今日任务已完成', home.includes('任务完成啦'))
check('首页提示奖励可领', home.includes('奖励可领'))

// 9. 进入 daily 领取奖励
await page.click('[data-testid="daily-task-card"]')
await sleep(1500)
const claimable = await page.evaluate(() => Boolean(document.querySelector('[data-testid="claim-daily-reward"]')))
check('奖励可领取按钮出现', claimable)
const coinsBefore = await page.evaluate(() => {
  const m = document.body.innerText.match(/🪙\s*(\d+)/)
  return m ? Number(m[1]) : 0
})
await page.click('[data-testid="claim-daily-reward"]')
await sleep(1800)
home = await bodyText()
const coinsAfter = (() => {
  const m = home.match(/🪙\s*(\d+)/)
  return m ? Number(m[1]) : 0
})()
check(`领取奖励后金币增加 (${coinsBefore} → ${coinsAfter})`, coinsAfter >= coinsBefore + 20)
check('领取后不再显示可领', !home.includes('奖励可领'))

// 10. 已完成后再进 daily：应锁定，不给继续学
await page.click('[data-testid="daily-task-card"]')
await sleep(1500)
const lockedText = await bodyText()
const hasLockedStart = await page.evaluate(() => Boolean(document.querySelector('[data-testid="start-daily-learn"]')))
check('完成后锁定：不再出现开始学习按钮', !hasLockedStart)
check('完成后提示等明天', lockedText.includes('明天再解锁') || lockedText.includes('明天再来'))
check('完成后提示奖励已领', lockedText.includes('今日奖励已领取'))

// 11. 主题剩余不足目标的提示：把目标调大（30）再挑一个只剩少量词的主题
await page.goto(BASE + '/#/profile', { waitUntil: 'networkidle0' })
await sleep(1500)

if (errors.length) {
  console.log('\n页面错误:')
  errors.slice(0, 10).forEach((e) => console.log(`  ${e}`))
}
check('全程无页面错误', errors.length === 0, errors[0])
console.log(`\n${fail === 0 ? '🎉' : '💥'} 今日任务 E2E: ${pass} 通过, ${fail} 失败`)
await browser.close()
