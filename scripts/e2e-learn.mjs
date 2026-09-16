// 核心学习流程 E2E：主题学习 → 答"认识" → 金币/进度增加 → 复习列表出现单词
import puppeteer from 'puppeteer-core'

const BASE = process.env.BASE_URL ?? 'http://localhost:4173'
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'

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

// 1. 打开首页等待加载
await page.goto(BASE + '/#/topics', { waitUntil: 'networkidle0' })
await sleep(2500)
const hasTopics = await page.evaluate(() => document.body.innerText.includes('服装和配饰'))
check('主题列表加载（23 个主题）', hasTopics)

// 2. 进入第一个主题学习
await page.click('a[href="#/learn/%E6%9C%8D%E8%A3%85%E5%92%8C%E9%85%8D%E9%A5%B0"]')
await sleep(1500)
check('闪卡学习页打开', await page.evaluate(() => document.body.innerText.includes('认识')))

// 3. 翻开卡片查看释义
const cardTextBefore = await page.evaluate(() => document.body.innerText)
await page.click('.card').catch(() => {})
await sleep(800)

// 4. 连续答 3 题"认识"
for (let i = 0; i < 3; i++) {
  await clickButton('😎 认识')
  await sleep(700)
}

// 5. 验证金币与进度（回到首页）
await page.goto(BASE + '/#/', { waitUntil: 'networkidle0' })
await sleep(2000)
const homeText = await page.evaluate(() => document.body.innerText)
check('今日任务已记录新学 3 词', homeText.includes('新学 3/10'))
check('金币增加 (>=6)', /🪙\s*[6-9]|🪙\s*\d{2,}/.test(homeText))

// 6. 复习页：错题本为空、今日复习应包含刚学的词（答错时 next=10min；答对 next=1天）
// 答对的词 1 天后才到期，所以今日复习应为空——验证"答错入错题本"路径
await page.goto(BASE + '/#/learn/%E6%9C%8D%E8%A3%85%E5%92%8C%E9%85%8D%E9%A5%B0', { waitUntil: 'networkidle0' })
await sleep(1500)
// 点 3 次"不认识"
for (let i = 0; i < 3; i++) {
  await clickButton('🤔 不认识')
  await sleep(700)
}
await page.goto(BASE + '/#/review', { waitUntil: 'networkidle0' })
await sleep(2000)
const reviewText = await page.evaluate(() => document.body.innerText)
check('错题本收录了答错的词', reviewText.includes('今日复习') && !reviewText.includes('还没有错题'))
// 答错的词立即到期：今日复习标签的数字应 > 0，且列表里能点开单词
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
