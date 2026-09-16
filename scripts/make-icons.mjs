// 生成 PWA 图标：圆角渐变方块 + 黄色星星（纯矢量，无字体依赖）
import sharp from 'sharp'
import { mkdir } from 'node:fs/promises'

const roundedSvg = (size) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#FF8FA3"/>
      <stop offset="1" stop-color="#B8A9FF"/>
    </linearGradient>
  </defs>
  <rect x="16" y="16" width="480" height="480" rx="110" fill="url(#g)"/>
  <path d="M256 118 l40 82 90 13 -65 63 15 89 -80 -42 -80 42 15 -89 -65 -63 90 -13 z"
        fill="#FFD93D" stroke="#FFFFFF" stroke-width="16" stroke-linejoin="round"/>
</svg>`

// maskable 图标：全出血背景 + 安全区内小星星
const maskableSvg = (size) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#FF8FA3"/>
      <stop offset="1" stop-color="#B8A9FF"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" fill="url(#g)"/>
  <path d="M256 166 l28 57 63 9 -45 44 10 62 -56 -29 -56 29 10 -62 -45 -44 63 -9 z"
        fill="#FFD93D" stroke="#FFFFFF" stroke-width="12" stroke-linejoin="round"/>
</svg>`

await mkdir('public/icons', { recursive: true })
await sharp(Buffer.from(roundedSvg(512))).png().resize(192, 192).toFile('public/icons/icon-192.png')
await sharp(Buffer.from(roundedSvg(512))).png().toFile('public/icons/icon-512.png')
await sharp(Buffer.from(maskableSvg(512))).png().toFile('public/icons/icon-512-maskable.png')
console.log('icons generated')
