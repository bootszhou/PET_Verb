// 多账户 E2E：验证两个账号的学习进度、金币、任务互不干扰
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer-core'
import { resolveBrowser } from './browser.mjs'

const BASE = process.env.BASE_URL ?? 'http://localhost:4173'
const browserOpt = resolveBrowser()

// 与 App 首次导入的是同一份 public/vocab.json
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
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(`[console] ${msg.text()}`)
})
page.on('pageerror', (err) => errors.push(`[pageerror] ${err.message}`))

let pass = 0
let fail = 0
function check(name, ok, detail = '') {
  if (ok) {
    pass++
    console.log(`✅ ${name}`)
  } else {
    fail++
    console.log(`❌ ${name}${detail ? ` — ${detail}` : ''}`)
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function text() {
  return page.evaluate(() => document.body.innerText)
}

async function clickByText(sel, t) {
  const done = await page.evaluate(
    (s, target) => {
      const el = [...document.querySelectorAll(s)].find((e) => (e.textContent ?? '').includes(target))
      if (!el) return false
      el.click()
      return true
    },
    sel,
    t,
  )
  return done
}

/** 清空 IndexedDB + localStorage，从全新状态开始 */
async function resetAll() {
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
  await page.evaluate(async () => {
    localStorage.clear()
    const dbs = (await indexedDB.databases?.()) ?? []
    await Promise.all(
      dbs.map(
        (d) =>
          new Promise((res) => {
            const req = indexedDB.deleteDatabase(d.name)
            req.onsuccess = req.onerror = req.onblocked = () => res()
          }),
      ),
    )
  })
  await page.goto(BASE + '/', { waitUntil: 'networkidle0' })
  await sleep(2500)
}

/** 进入指定主题并做对 n 题（现在走「主题卡 → 今日任务 → 开始学习」） */
async function learnCorrect(n) {
  await page.goto(BASE + '/#/topics', { waitUntil: 'networkidle0' })
  await sleep(1200)
  const entered = await clickByText('[data-testid="topic-card"]', '环境')
  check('进入主题学习', entered)
  await sleep(1500)
  // 主题卡会写今日计划并跳到 /daily，再点「开始学习」才真正进学习页
  const started = await page.evaluate(() => {
    const b =
      document.querySelector('[data-testid="start-daily-learn"]') ??
      document.querySelector('[data-testid="daily-start-partial"]')
    if (b) {
      b.click()
      return true
    }
    return false
  })
  if (!started) {
    // 主题不足目标时会先弹提示，这里点「就学剩下的」
    await page.evaluate(() => {
      const c = [...document.querySelectorAll('[data-testid="daily-topic"]')].find((x) =>
        x.textContent.includes('环境'),
      )
      if (c) c.click()
    })
    await sleep(900)
    await page.evaluate(() => {
      const b = document.querySelector('[data-testid="daily-start-partial"]')
      if (b) b.click()
    })
    await sleep(1200)
    await page.evaluate(() => {
      const b = document.querySelector('[data-testid="start-daily-learn"]')
      if (b) b.click()
    })
  }
  await sleep(1800)
  for (let i = 0; i < n; i++) {
    const word = await page.evaluate(
      () => document.querySelector('[data-testid="learn-word"]')?.textContent?.trim() ?? '',
    )
    const meaning = meaningOf.get(word)
    const ok = await page.evaluate((m) => {
      const opts = [...document.querySelectorAll('[data-testid="learn-option"]')]
      if (!opts.length) return false
      const target = m ? opts.find((o) => o.textContent.trim() === m) : undefined
      // 找不到精确匹配就点第一个，保证流程能推进（只关心是否记账，不关心对错）
      ;(target ?? opts[0]).click()
      return true
    }, meaning)
    if (!ok) break
    await sleep(900)
  }
}

/** 读当前页统计数字 */
async function readCoins() {
  const t = await text()
  const m = t.match(/🪙\s*(\d+)/)
  return m ? Number(m[1]) : -1
}

// ---------------------------------------------------------------- 用例开始
await resetAll()

// 1. 首次使用自动建号，直接进首页
let body = await text()
check('首次使用自动进入首页（无需选人）', body.includes('今日任务'))
check('默认账号为小学霸', body.includes('小学霸'))

// 2. 学 3 个词，记录金币与任务
await learnCorrect(3)
await page.goto(BASE + '/#/', { waitUntil: 'networkidle0' })
await sleep(1200)
body = await text()
const coinsA = await readCoins()
check('账号A 学习后金币 > 0', coinsA > 0, `实际 ${coinsA}`)
check('账号A 今日任务已记录新学', /新学\s*[1-9]\d*\s*\/\s*10/.test(body), body.match(/新学[^\n]*/)?.[0] ?? '')

// 3. 新建第二个账号
await page.goto(BASE + '/#/profile', { waitUntil: 'networkidle0' })
await sleep(1200)
const opened = await clickByText('button', '新建账号')
check('个人中心有新建账号入口', opened)
await sleep(600)
await page.evaluate(() => {
  const input = document.querySelector('input[placeholder="名字"]')
  if (input) {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(input, '小红')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }
})
await sleep(300)
const created = await clickByText('button', '创建并切换')
check('创建第二个账号并切换', created)
await sleep(2500)

await page.goto(BASE + '/#/', { waitUntil: 'networkidle0' })
await sleep(1500)
body = await text()
const coinsB = await readCoins()
check('账号B 昵称生效', body.includes('小红'), body.slice(0, 80).replace(/\n/g, ' | '))
check('账号B 金币为 0（与A隔离）', coinsB === 0, `实际 ${coinsB}`)
check('账号B 今日任务是全新 0/10', /新学\s*0\s*\/\s*10/.test(body), body.match(/新学[^\n]*/)?.[0] ?? '')

// 4. 切回账号A，数据应恢复
await page.goto(BASE + '/#/profile', { waitUntil: 'networkidle0' })
await sleep(1200)
const switchedBack = await page.evaluate(() => {
  const chips = [...document.querySelectorAll('[data-testid="account-chip"]')]
  const a = chips.find((c) => (c.textContent ?? '').includes('小学霸'))
  if (!a) return false
  a.click()
  return true
})
check('账号列表可切回账号A', switchedBack)
await sleep(2500)

await page.goto(BASE + '/#/', { waitUntil: 'networkidle0' })
await sleep(1500)
body = await text()
const coinsA2 = await readCoins()
check('切回A后昵称恢复', body.includes('小学霸'))
check('切回A后金币恢复（不丢）', coinsA2 === coinsA, `切回前 ${coinsA}，切回后 ${coinsA2}`)
check('切回A后新学进度恢复', /新学\s*[1-9]\d*\s*\/\s*10/.test(body), body.match(/新学[^\n]*/)?.[0] ?? '')

// 5. 刷新页面后多账户仍记得，且需要选人
await page.goto(BASE + '/', { waitUntil: 'networkidle0' })
await sleep(2500)
body = await text()
check('多账户刷新后出现选人页', body.includes('谁在学单词'))
check('选人页列出两个账号', body.includes('小学霸') && body.includes('小红'))

// 6. 从选人页进入账号B
const enteredB = await page.evaluate(() => {
  const cards = [...document.querySelectorAll('[data-testid="user-card"]')]
  const b = cards.find((c) => (c.textContent ?? '').includes('小红'))
  if (!b) return false
  b.click()
  return true
})
check('从选人页进入账号B', enteredB)
await sleep(2500)
body = await text()
check('进入B后回到首页且是B的数据', body.includes('今日任务') && body.includes('小红'))

// 7. 数据库表结构校验
const tables = await page.evaluate(async () => {
  return new Promise((resolve) => {
    const req = indexedDB.open('pet-vocab-db')
    req.onsuccess = () => {
      const names = [...req.result.objectStoreNames]
      req.result.close()
      resolve(names)
    }
    req.onerror = () => resolve([])
  })
})
check('数据库含多账户表', tables.includes('userProfiles') && tables.includes('userProgress') && tables.includes('userTasks'), tables.join(','))

check('全程无控制台错误', errors.length === 0, errors.slice(0, 3).join(' | '))

console.log(`\n${fail === 0 ? '🎉' : '⚠️'} 多账户 E2E: ${pass} 通过, ${fail} 失败`)
await browser.close()
process.exit(fail === 0 ? 0 : 1)
