// 解析 E2E/冒烟测试用的浏览器：
// 1. 环境变量 PET_BROWSER（显式指定可执行文件路径）
// 2. puppeteer 缓存中的 chrome-headless-shell（本机 Edge 153 为商店版，无头模式静默退出，不可用）
// 3. 本机 Edge 兜底
// 返回 { executablePath, headless }：chrome-headless-shell 需配合 headless:'shell'
import { existsSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'

export function resolveBrowser() {
  if (process.env.PET_BROWSER) {
    return { executablePath: process.env.PET_BROWSER, headless: pickHeadless(process.env.PET_BROWSER) }
  }
  const shellDir = join(homedir(), '.cache', 'puppeteer', 'chrome-headless-shell')
  if (existsSync(shellDir)) {
    // 倒序取最新版本
    for (const ver of readdirSync(shellDir).sort().reverse()) {
      const exe = join(shellDir, ver, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe')
      if (existsSync(exe)) return { executablePath: exe, headless: 'shell' }
    }
  }
  return { executablePath: EDGE, headless: 'new' }
}

function pickHeadless(path) {
  return path.includes('chrome-headless-shell') ? 'shell' : 'new'
}
