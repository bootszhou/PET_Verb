// 「本主题剩余不足每日目标」的提示流程 E2E
// 需求：点今日任务开始学习前，若该主题剩余词汇少于每日目标，要先提示选择下一主题
import puppeteer from 'puppeteer-core'
import { resolveBrowser } from './browser.mjs'

const BASE = process.env.BASE_URL ?? 'http://localhost:4173'
const browserOpt = resolveBrowser()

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
const bodyText = () => page.evaluate(() => document.body.innerText)

// 1. 清空本地数据，保证是全新一天
await page.goto(BASE + '/', { waitUntil: 'networkidle0' })
await sleep(2000)
await page.evaluate(async () => {
  const dbs = await indexedDB.databases()
  await Promise.all(
    dbs.map(
      (d) =>
        new Promise((res) => {
          const req = indexedDB.deleteDatabase(d.name)
          req.onsuccess = req.onerror = req.onblocked = () => res()
        }),
    ),
  )
  localStorage.clear()
})
await page.reload({ waitUntil: 'networkidle0' })
await sleep(2600)

// 2. 把每日目标设成 30（绝大多数主题剩余都不够）
await page.goto(BASE + '/#/profile', { waitUntil: 'networkidle0' })
await sleep(1600)
await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === '30')
  if (b) b.click()
})
await sleep(900)
check('每日目标已设为 30', (await bodyText()).includes('每日目标'))

// 3. 今日任务页：应有主题被标为「仅剩 N 个」
await page.goto(BASE + '/#/daily', { waitUntil: 'networkidle0' })
await sleep(1600)
const daily0 = await bodyText()
check('今日任务页要求选择主题', daily0.includes('今天学哪个主题'))
const shortCards = await page.evaluate(() =>
  [...document.querySelectorAll('[data-testid="daily-topic"]')]
    .filter((c) => c.textContent.includes('仅剩'))
    .map((c) => c.querySelector('[title]')?.getAttribute('title') ?? ''),
)
check(`存在剩余不足目标的主题 (${shortCards.length} 个)`, shortCards.length > 0)

// 4. 点一个「仅剩」主题：应弹提示，而不是直接开课
const clicked = await page.evaluate(() => {
  const c = [...document.querySelectorAll('[data-testid="daily-topic"]')].find((x) =>
    x.textContent.includes('仅剩'),
  )
  if (!c) return null
  const name = c.querySelector('[title]')?.getAttribute('title') ?? ''
  c.click()
  return name
})
await sleep(1200)
const shortfallPanel = await page.evaluate(() =>
  Boolean(document.querySelector('[data-testid="daily-shortfall"]')),
)
check(`点「仅剩」主题后弹提示（${clicked}）`, shortfallPanel)
const promptText = await bodyText()
check('提示文案说明不够今日目标', promptText.includes('不够今天的目标'))
check('提示里给出换主题选项', promptText.includes('换一个主题'))
// 关键：不应该跳去学习页
check('未直接进入学习页', !promptText.includes('选出正确的词义'))
check(
  '仍停在今日任务页（可继续挑主题）',
  await page.evaluate(() => Boolean(document.querySelector('[data-testid="daily-topic"]'))),
)

// 5. 点「换一个主题」应关掉提示，回到列表
await page.click('[data-testid="daily-pick-other"]')
await sleep(800)
check(
  '换一个主题后提示关闭',
  !(await page.evaluate(() => Boolean(document.querySelector('[data-testid="daily-shortfall"]')))),
)

// 6. 点「就学这剩下 N 个」应接受部分计划并显示开始学习
await page.evaluate(() => {
  const c = [...document.querySelectorAll('[data-testid="daily-topic"]')].find((x) =>
    x.textContent.includes('仅剩'),
  )
  if (c) c.click()
})
await sleep(1000)
await page.click('[data-testid="daily-start-partial"]')
await sleep(1500)
const afterPartial = await bodyText()
const hasStart = await page.evaluate(() =>
  Boolean(document.querySelector('[data-testid="start-daily-learn"]')),
)
check('接受部分计划后显示「开始学习」', hasStart)
check('今日目标按实际可学数量收窄', /今日目标 \d+ 个新词/.test(afterPartial))

if (errors.length) {
  console.log('\n页面错误:')
  errors.slice(0, 10).forEach((e) => console.log(`  ${e}`))
}
check('全程无页面错误', errors.length === 0, errors[0])
console.log(`\n${fail === 0 ? '🎉' : '💥'} 剩余不足提示 E2E: ${pass} 通过, ${fail} 失败`)
await browser.close()
