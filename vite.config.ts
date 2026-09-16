import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // 相对路径，兼容“服务器 IP / 子目录”等任意静态托管场景
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'PET 背单词',
        short_name: 'PET背单词',
        description: 'PET 备考主题词汇学习小助手',
        lang: 'zh-CN',
        theme_color: '#FF8FA3',
        background_color: '#FFF9F0',
        display: 'standalone',
        orientation: 'any',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // 词表数据体积较大，采用网络优先、失败回退缓存
        runtimeCaching: [
          {
            urlPattern: /\/vocab\.json$/,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'vocab-data',
              expiration: { maxEntries: 1, maxAgeSeconds: 60 * 60 * 24 * 30 },
            },
          },
        ],
      },
    }),
  ],
})
