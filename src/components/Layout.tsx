import { NavLink, Outlet } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useVocabStore } from '../stores/vocabStore'
import { useTaskStore } from '../stores/taskStore'
import { useEffect, useMemo } from 'react'

const TABS = [
  { to: '/', emoji: '🏠', label: '首页' },
  { to: '/topics', emoji: '📚', label: '主题' },
  { to: '/review', emoji: '🔄', label: '复习' },
  { to: '/rewards', emoji: '🏅', label: '奖励' },
  { to: '/profile', emoji: '👤', label: '我的' },
]

export default function Layout() {
  const ready = useVocabStore((s) => s.ready)
  const progress = useVocabStore((s) => s.progress)
  const ensureToday = useTaskStore((s) => s.ensureToday)

  // 稳定引用计算，避免 zustand v5 selector 每次返回新数组导致重复渲染
  const dueCount = useMemo(
    () =>
      Object.values(progress).filter(
        (p) => p.status !== 'new' && (p.nextReviewAt ?? 0) <= Date.now(),
      ).length,
    [progress],
  )

  useEffect(() => {
    if (ready) void ensureToday()
  }, [ready, ensureToday])

  if (!ready) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 bg-cream">
        <motion.span className="text-6xl">🦉</motion.span>
        <div className="text-lg font-bold text-ink">词表加载中…</div>
      </div>
    )
  }

  return (
    <div className="mx-auto flex h-full max-w-2xl flex-col">
      <main className="flex-1 overflow-y-auto px-4 pb-28 pt-4">
        <Outlet />
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-2xl border-t-2 border-cream bg-white/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="flex justify-around">
          {TABS.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.to === '/'}
              className={({ isActive }) =>
                `relative flex flex-col items-center gap-0.5 px-3 py-2 text-xs font-bold ${
                  isActive ? 'text-candy-dark' : 'text-ink-soft'
                }`
              }
            >
              <span className="text-2xl">{t.emoji}</span>
              {t.label}
              {t.to === '/review' && dueCount > 0 && (
                <span className="absolute right-1 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-candy px-1 text-[10px] font-extrabold text-white">
                  {dueCount > 99 ? '99+' : dueCount}
                </span>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}
