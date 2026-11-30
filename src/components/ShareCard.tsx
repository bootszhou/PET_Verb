import { useState } from 'react'
import { motion } from 'framer-motion'
import { useUserStore } from '../stores/userStore'

/**
 * 成绩分享卡片。
 * 不依赖任何截图库：卡片本身就是可直接长按保存的 DOM，
 * 另提供「复制文案」把成绩拼成一段可粘贴到微信/QQ 的文字。
 */
export default function ShareCard({
  title,
  lines,
}: {
  title: string
  lines: string[]
}) {
  const nickname = useUserStore((s) => s.profile.nickname)
  const streakDays = useUserStore((s) => s.profile.streakDays)
  const [copied, setCopied] = useState(false)

  const text = [`🦉 ${nickname} 的 PET 单词战绩`, `📌 ${title}`, ...lines.map((l) => `· ${l}`), `🔥 连续打卡 ${streakDays} 天`, '— 来自「PET 背单词」'].join('\n')

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      // 非安全上下文（http 局域网访问）下 clipboard 不可用，退回旧接口
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      try {
        document.execCommand('copy')
        setCopied(true)
        window.setTimeout(() => setCopied(false), 1600)
      } catch {
        // 两种方式都失败时保持原状，由用户手动长按选择
      }
      document.body.removeChild(ta)
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="w-full max-w-xs rounded-3xl border-3 border-candy-light bg-white p-4 text-left"
    >
      <div className="mb-2 flex items-center gap-2">
        <span className="text-2xl">🦉</span>
        <div>
          <div className="text-sm font-extrabold">{nickname} 的战绩</div>
          <div className="text-[11px] text-ink-soft">连续打卡 {streakDays} 天</div>
        </div>
        <span className="ml-auto rounded-full bg-candy-light px-2 py-0.5 text-[10px] font-bold text-candy-dark">
          PET 背单词
        </span>
      </div>
      <div className="rounded-2xl bg-cream p-3">
        <div className="text-base font-extrabold text-candy-dark">{title}</div>
        <ul className="mt-1 space-y-0.5 text-xs font-semibold text-ink">
          {lines.map((l) => (
            <li key={l}>· {l}</li>
          ))}
        </ul>
      </div>
      <button className="btn btn-ghost mt-3 w-full !py-2 text-sm" onClick={() => void copy()}>
        {copied ? '✅ 已复制，去粘贴给同学' : '📋 复制分享文案'}
      </button>
    </motion.div>
  )
}
