// 主题皮肤：把用户选的主色真正写进 CSS 变量
// Tailwind v4 的 @theme 把 --color-candy / --color-candy-light / --color-candy-dark
// 暴露成工具类（bg-candy、border-candy-light…），运行时覆盖这三个变量即可换肤。

export interface ThemePreset {
  id: string
  hex: string
  name: string
}

export const THEME_COLORS: ThemePreset[] = [
  { id: 'candy', hex: '#FF8FA3', name: '樱花粉' },
  { id: 'mint', hex: '#6FC7B7', name: '薄荷绿' },
  { id: 'grape', hex: '#9A86F0', name: '葡萄紫' },
  { id: 'bubbl', hex: '#74C0FC', name: '泡泡蓝' },
]

interface Rgb {
  r: number
  g: number
  b: number
}

function parseHex(hex: string): Rgb {
  const v = hex.replace('#', '').trim()
  const full = v.length === 3 ? v.split('').map((c) => c + c).join('') : v
  const n = Number.parseInt(full.slice(0, 6), 16)
  if (Number.isNaN(n)) return { r: 255, g: 143, b: 163 }
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 }
}

function toHex({ r, g, b }: Rgb): string {
  const h = (v: number) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')
  return `#${h(r)}${h(g)}${h(b)}`
}

/** 与白色混合，ratio 越大越浅 */
export function mixWithWhite(hex: string, ratio: number): string {
  const { r, g, b } = parseHex(hex)
  return toHex({
    r: r + (255 - r) * ratio,
    g: g + (255 - g) * ratio,
    b: b + (255 - b) * ratio,
  })
}

/** 与黑色混合，ratio 越大越深 */
export function mixWithBlack(hex: string, ratio: number): string {
  const { r, g, b } = parseHex(hex)
  return toHex({ r: r * (1 - ratio), g: g * (1 - ratio), b: b * (1 - ratio) })
}

/** 主色 + 深浅两个衍生色，写入 :root 并同步浏览器主题色 */
export function applyTheme(hex: string): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.style.setProperty('--color-candy', hex)
  // 浅色用于卡片/进度条底纹，深色用于高亮文字
  root.style.setProperty('--color-candy-light', mixWithWhite(hex, 0.62))
  root.style.setProperty('--color-candy-dark', mixWithBlack(hex, 0.18))
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', hex)
  try {
    localStorage.setItem('pet.themeColor', hex)
  } catch {
    // 隐私模式下 localStorage 可能不可写，忽略即可
  }
}

/** 启动时恢复主题（无档案时用默认樱花粉） */
export function restoreTheme(fallback: string): string {
  let hex = fallback
  try {
    hex = localStorage.getItem('pet.themeColor') ?? fallback
  } catch {
    hex = fallback
  }
  applyTheme(hex)
  return hex
}
