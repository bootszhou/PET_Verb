import { useState } from 'react'
import { motion } from 'framer-motion'
import Mascot from '../components/Mascot'
import { BADGES } from '../data/badges'
import { AVATARS, THEME_COLORS, useUserStore } from '../stores/userStore'
import { useVocabStore } from '../stores/vocabStore'

const AVATAR_COST = 30

function loadUnlockedAvatars(): string[] {
  try {
    return JSON.parse(localStorage.getItem('pet.unlockedAvatars') ?? '[]') as string[]
  } catch {
    return []
  }
}

export default function Rewards() {
  const profile = useUserStore((s) => s.profile)
  const spendCoins = useUserStore((s) => s.spendCoins)
  const setAvatar = useUserStore((s) => s.setAvatar)
  const setThemeColor = useUserStore((s) => s.setThemeColor)
  const stats = useVocabStore((s) => s.stats)
  const [unlockedAvatars, setUnlockedAvatars] = useState<string[]>(loadUnlockedAvatars)
  const s = stats()

  function buyOrEquip(a: string, i: number) {
    if (i < 4 || unlockedAvatars.includes(a)) {
      void setAvatar(a)
      return
    }
    if (spendCoins(AVATAR_COST)) {
      const next = [...unlockedAvatars, a]
      localStorage.setItem('pet.unlockedAvatars', JSON.stringify(next))
      setUnlockedAvatars(next)
      void setAvatar(a)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {/* 金币与吉祥物 */}
      <div className="card flex items-center gap-4 bg-gradient-to-r from-sunny-light to-candy-light p-5">
        <Mascot size={72} mood="excited" bubble={`我有 ${profile.coins} 个金币啦`} />
        <div>
          <div className="text-sm font-bold text-ink-soft">我的金币</div>
          <div className="text-4xl font-extrabold">🪙 {profile.coins}</div>
        </div>
      </div>

      {/* 徽章墙 */}
      <div>
        <div className="title-md mb-2">🏅 荣誉徽章墙</div>
        <div className="grid grid-cols-3 gap-3">
          {BADGES.map((b, i) => {
            const unlocked = profile.unlockedBadges.includes(b.id)
            return (
              <motion.div
                key={b.id}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: i * 0.04 }}
                className={`card flex flex-col items-center gap-1 p-3 text-center ${unlocked ? '' : 'opacity-50 grayscale'}`}
              >
                <span className="text-4xl">{b.emoji}</span>
                <span className="text-xs font-bold">{b.name}</span>
                <span className="text-[10px] leading-tight text-ink-soft">{b.desc}</span>
              </motion.div>
            )
          })}
        </div>
      </div>

      {/* 头像装扮 */}
      <div>
        <div className="title-md mb-2">🎭 头像装扮</div>
        <div className="card grid grid-cols-4 gap-3 p-4">
          {AVATARS.map((a, i) => {
            const locked = i >= 4 && !unlockedAvatars.includes(a)
            const equipped = profile.avatarId === a
            return (
              <button
                key={a}
                onClick={() => buyOrEquip(a, i)}
                className={`relative flex flex-col items-center gap-1 rounded-2xl border-3 p-2 ${
                  equipped ? 'border-candy bg-candy-light' : 'border-transparent bg-cream'
                }`}
              >
                <span className="text-3xl">{locked ? '🔒' : a}</span>
                {i >= 4 && (
                  <span className="text-[10px] font-bold text-ink-soft">{locked ? `${AVATAR_COST} 🪙` : '已解锁'}</span>
                )}
                {equipped && <span className="absolute -right-1 -top-1 text-lg">✅</span>}
              </button>
            )
          })}
        </div>
      </div>

      {/* 主题皮肤 */}
      <div>
        <div className="title-md mb-2">🎨 主题皮肤</div>
        <div className="card flex gap-3 p-4">
          {THEME_COLORS.map((t) => (
            <button
              key={t.id}
              onClick={() => void setThemeColor(t.hex)}
              className="flex flex-1 flex-col items-center gap-1"
            >
              <span
                className="h-10 w-full rounded-2xl border-3"
                style={{ background: t.hex, borderColor: profile.themeColor === t.hex ? '#4a3f55' : 'transparent' }}
              />
              <span className="text-xs font-bold">{t.name}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="pb-2 text-center text-xs text-ink-soft">
        已学 {s.learned} 词 · 通关 {s.topicsCleared} 主题 · 徽章 {profile.unlockedBadges.length}/{BADGES.length}
      </div>
    </div>
  )
}
