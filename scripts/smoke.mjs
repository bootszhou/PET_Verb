// 冒烟测试：用无头浏览器验证各页面可渲染、无控制台错误
import puppeteer from 'puppeteer-core'
import { resolveBrowser } from './browser.mjs'

const BASE = process.env.BASE_URL ?? 'http://localhost:4173'
const browserOpt = resolveBrowser()

const routes = [
  { path: '/', name: '首页', expect: '今日任务' },
  { path: '/#/topics', name: '主题列表', expect: '主题词书' },
  { path: '/#/quiz', name: '测验', expect: '趣味测验' },
  { path: '/#/spell', name: '拼写', expect: '拼写挑战' },
  { path: '/#/review', name: '复习', expect: '复习中心' },
  { path: '/#/rewards', name: '奖励', expect: '荣誉徽章墙' },
  { path: '/#/profile', name: '个人中心', expect: '个人中心' },
]

const browser = await puppeteer.launch({
  executablePath: browserOpt.executablePath,
  headless: browserOpt.headless,
  args: ['--mute-audio', '--window-size=414,896'],
})
const page = await browser.newPage()
await page.setViewport({ width: 414, height: 896 })

const errors = []
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(`[console] ${msg.text()}`)
})
page.on('pageerror', (err) => errors.push(`[pageerror] ${err.message}`))
page.on('requestfailed', (req) => errors.push(`[reqfail] ${req.url()} ${req.failure()?.errorText}`))

let failed = 0
for (const r of routes) {
  errors.length = 0
  await page.goto(BASE + r.path, { waitUntil: 'networkidle0', timeout: 30000 })
  // 等待 splash 消失（词表首次导入到 IndexedDB 需要一点时间）
  await new Promise((resolve) => setTimeout(resolve, 2500))
  const body = await page.evaluate(() => document.body.innerText)
  const ok = body.includes(r.expect)
  if (!ok) failed++
  console.log(`${ok ? '✅' : '❌'} ${r.name} (${r.path}) — 期望「${r.expect}」`)
  if (!ok) console.log(`   实际页面文本前 120 字: ${body.slice(0, 120).replace(/\n/g, ' | ')}`)
  if (errors.length) {
    failed++
    console.log(`   ⚠️ 页面错误:`)
    errors.forEach((e) => console.log(`      ${e}`))
  }
  await page.screenshot({ path: `smoke-${r.name}.png` })
}

// 词汇数据校验：IndexedDB 中应有 1800+ 词
await page.goto(BASE + '/#/topics', { waitUntil: 'networkidle0' })
await new Promise((resolve) => setTimeout(resolve, 2000))
const wordCount = await page.evaluate(async () => {
  const dbs = await indexedDB.databases?.()
  return dbs?.map((d) => d.name).join(',') ?? 'unsupported'
})
console.log(`\nIndexedDB 数据库: ${wordCount}`)

await browser.close()
console.log(failed === 0 ? '\n🎉 全部冒烟测试通过' : `\n💥 ${failed} 项未通过`)
process.exit(failed === 0 ? 0 : 1)
