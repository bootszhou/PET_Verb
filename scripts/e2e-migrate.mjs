// 迁移测试：模拟「旧版(LocalStorage+单账户)用户」升级后数据不丢失
// 手工造一份 v1 库（单账户），再打开 App 看是否自动迁移成第一个账户
import puppeteer from 'puppeteer-core'
import { resolveBrowser } from './browser.mjs'

const BASE = process.env.BASE_URL ?? 'http://localhost:4173'
const opt = resolveBrowser()
const browser = await puppeteer.launch({
  executablePath: opt.executablePath,
  headless: opt.headless,
  args: ['--mute-audio', '--window-size=414,896'],
})
const page = await browser.newPage()
await page.setViewport({ width: 414, height: 896 })

const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(`[console] ${m.text()}`)
})

let pass = 0
let fail = 0
const check = (name, ok, detail = '') => {
  if (ok) {
    pass++
    console.log(`✅ ${name}`)
  } else {
    fail++
    console.log(`❌ ${name}${detail ? ` — ${detail}` : ''}`)
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// 1. 停在一个不加载 App 的同源地址上操作 IndexedDB（避免 App 占用连接导致删库被阻塞）
await page.goto(BASE + '/vocab.json', { waitUntil: 'domcontentloaded' })
await page.evaluate(async () => {
  localStorage.clear()
  const dbs = (await indexedDB.databases?.()) ?? []
  await Promise.all(
    dbs.map(
      (d) =>
        new Promise((res, rej) => {
          const req = indexedDB.deleteDatabase(d.name)
          req.onsuccess = () => res()
          req.onerror = () => rej(req.error)
          // 不理会 blocked：下面会校验是否真的删掉了
        }),
    ),
  )
})
const leftover = await page.evaluate(async () => {
  const dbs = (await indexedDB.databases?.()) ?? []
  return dbs.map((d) => `${d.name}@${d.version}`)
})
check('环境已清空（无残留旧库）', !leftover.some((n) => n.startsWith('pet-vocab-db')), leftover.join(','))

const seeded = await page.evaluate(async () => {
  // v1 表结构：words / progress / tasks / profile(++id)
  const db = await new Promise((resolve, reject) => {
    const req = indexedDB.open('pet-vocab-db', 1)
    req.onupgradeneeded = () => {
      const d = req.result
      if (!d.objectStoreNames.contains('words')) d.createObjectStore('words', { keyPath: 'id' })
      if (!d.objectStoreNames.contains('progress')) d.createObjectStore('progress', { keyPath: 'wordId' })
      if (!d.objectStoreNames.contains('tasks')) d.createObjectStore('tasks', { keyPath: 'date' })
      if (!d.objectStoreNames.contains('profile')) d.createObjectStore('profile', { keyPath: 'id', autoIncrement: true })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })

  const put = (store, rows) =>
    new Promise((resolve) => {
      const tx = db.transaction(store, 'readwrite')
      rows.forEach((r) => tx.objectStore(store).put(r))
      tx.oncomplete = () => resolve(true)
    })

  // 旧版档案：昵称、金币 88、连续 5 天、已解锁 2 枚徽章
  await put('profile', [
    {
      id: 1,
      nickname: '老用户小王',
      avatarId: '🦊',
      coins: 88,
      streakDays: 5,
      lastStudyDate: new Date().toISOString().slice(0, 10),
      unlockedBadges: ['first-steps', 'streak-3'],
      themeColor: '#6FC7B7',
      dailyTargetLearn: 15,
      dailyTargetReview: 25,
    },
  ])
  // 旧版进度：3 个词
  await put('progress', [
    { wordId: '1-1', status: 'mastered', correctCount: 5, seenCount: 5 },
    { wordId: '1-2', status: 'learning', correctCount: 2, seenCount: 3 },
    { wordId: '1-3', status: 'review', correctCount: 3, seenCount: 4 },
  ])
  // 旧版今日任务：已学 4 / 复习 6（v1 字段名是 completedLearn / completedReview）
  await put('tasks', [
    {
      date: new Date().toISOString().slice(0, 10),
      targetLearn: 15,
      targetReview: 25,
      completedLearn: 4,
      completedReview: 6,
      quizDone: true,
      isDone: false,
    },
  ])
  db.close()

  // 旧版累计统计存在 localStorage
  localStorage.setItem('pet.totalCoinsEarned', '120')
  localStorage.setItem('pet.bestQuizScore', '7')
  localStorage.setItem('pet.totalReviews', '33')
  localStorage.setItem('pet.unlockedAvatars', JSON.stringify(['🦉', '🦊', '🐼', '🐱']))
  return true
})
check('已构造旧版(v1)数据', seeded)

// 2. 打开新版 App，触发迁移
await page.goto(BASE + '/', { waitUntil: 'networkidle0' })
await sleep(3500)
let body = await page.evaluate(() => document.body.innerText)

check('老用户升级后直接进首页（不弹选人页）', body.includes('今日任务'), body.slice(0, 60).replace(/\n/g, ' | '))
check('昵称保留', body.includes('老用户小王'), body.slice(0, 100).replace(/\n/g, ' | '))
check('金币保留 88', /🪙\s*88/.test(body), body.match(/🪙\s*\d+/)?.[0] ?? '')
check('连续天数保留 5', /🔥\s*5/.test(body), body.match(/🔥\s*\d+/)?.[0] ?? '')
check('今日任务进度保留 4/6', /新学\s*4\s*\/\s*15/.test(body) && /复习\s*6\s*\/\s*25/.test(body), body.match(/新学[^\n]*/)?.[0] ?? '')

// 3. 词进度迁移：首页「已学」应为 3
check('已学词数迁移为 3', /已学\s*3\s*\//.test(body), body.match(/已学[^\n]*/)?.[0] ?? '')

// 4. 累计统计与徽章
await page.goto(BASE + '/#/rewards', { waitUntil: 'networkidle0' })
await sleep(2000)
const rewardText = await page.evaluate(() => document.body.innerText)
check('徽章保留（原有两枚仍在）', /[2-9]\s*\/\s*9/.test(rewardText), rewardText.match(/\d+\s*\/\s*9/)?.[0] ?? '')

// 5. 档案字段核对
await page.goto(BASE + '/#/profile', { waitUntil: 'networkidle0' })
await sleep(2000)
const profileInfo = await page.evaluate(async () => {
  return new Promise((resolve) => {
    const req = indexedDB.open('pet-vocab-db')
    req.onsuccess = () => {
      const db = req.result
      const tx = db.transaction(['userProfiles', 'userProgress', 'userTasks'], 'readonly')
      const out = {}
      tx.objectStore('userProfiles').getAll().onsuccess = (e) => {
        out.profiles = e.target.result.map((p) => ({
          nickname: p.nickname,
          coins: p.coins,
          totalCoinsEarned: p.totalCoinsEarned,
          bestQuizScore: p.bestQuizScore,
          totalReviews: p.totalReviews,
          themeColor: p.themeColor,
          unlockedAvatars: p.unlockedAvatars,
          deleted: p.deleted,
        }))
      }
      tx.objectStore('userProgress').getAll().onsuccess = (e) => {
        out.progressCount = e.target.result.length
        out.uids = [...new Set(e.target.result.map((r) => r.uid))]
      }
      tx.objectStore('userTasks').getAll().onsuccess = (e) => {
        out.taskCount = e.target.result.length
        out.taskLearnDone = e.target.result[0]?.completedLearn
        out.taskReviewDone = e.target.result[0]?.completedReview
      }
      tx.oncomplete = () => {
        db.close()
        resolve(out)
      }
    }
    req.onerror = () => resolve({ error: 'open failed' })
  })
})

check('迁移出且只迁出 1 个账户', profileInfo.profiles?.length === 1, JSON.stringify(profileInfo.profiles))
const p0 = profileInfo.profiles?.[0] ?? {}
check('账户沿用旧昵称与金币', p0.nickname === '老用户小王' && p0.coins === 88, JSON.stringify(p0))
check('累计金币 120 已归档', p0.totalCoinsEarned === 120, String(p0.totalCoinsEarned))
check('历史最高分 7 已归档', p0.bestQuizScore === 7, String(p0.bestQuizScore))
check('复习总次数 33 已归档', p0.totalReviews === 33, String(p0.totalReviews))
check('主题色沿用 #6FC7B7', p0.themeColor === '#6FC7B7', String(p0.themeColor))
check('头像解锁列表已迁入档案', Array.isArray(p0.unlockedAvatars) && p0.unlockedAvatars.length === 4, JSON.stringify(p0.unlockedAvatars))
check('3 条学习进度已迁到新表', profileInfo.progressCount === 3, String(profileInfo.progressCount))
check('进度都带上了账户 uid', profileInfo.uids?.length === 1 && typeof profileInfo.uids[0] === 'string', JSON.stringify(profileInfo.uids))
check('今日任务已迁移', profileInfo.taskCount === 1 && profileInfo.taskLearnDone === 4 && profileInfo.taskReviewDone === 6, `${profileInfo.taskCount}/${profileInfo.taskLearnDone}/${profileInfo.taskReviewDone}`)

// 6. 再刷新一次不应重复迁移
await page.goto(BASE + '/', { waitUntil: 'networkidle0' })
await sleep(2500)
const again = await page.evaluate(async () => {
  return new Promise((resolve) => {
    const req = indexedDB.open('pet-vocab-db')
    req.onsuccess = () => {
      const db = req.result
      const tx = db.transaction('userProfiles', 'readonly')
      tx.objectStore('userProfiles').getAll().onsuccess = (e) => {
        resolve(e.target.result.filter((p) => !p.deleted).length)
      }
    }
  })
})
check('重复打开不会重复建账户', again === 1, String(again))

check('全程无控制台错误', errors.length === 0, errors.slice(0, 3).join(' | '))

console.log(`\n${fail === 0 ? '🎉' : '⚠️'} 迁移测试: ${pass} 通过, ${fail} 失败`)
await browser.close()
process.exit(fail === 0 ? 0 : 1)
