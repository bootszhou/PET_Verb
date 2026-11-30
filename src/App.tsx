import { useEffect, useState } from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import { motion } from 'framer-motion'
import Layout from './components/Layout'
import Home from './pages/Home'
import Daily from './pages/Daily'
import Topics from './pages/Topics'
import Learn from './pages/Learn'
import Quiz from './pages/Quiz'
import Spell from './pages/Spell'
import Dictation from './pages/Dictation'
import Review from './pages/Review'
import Rewards from './pages/Rewards'
import Profile from './pages/Profile'
import UserSelect from './pages/UserSelect'
import { useVocabStore } from './stores/vocabStore'
import { useUserStore } from './stores/userStore'

// 启动页：加载词表 + 用户档案
function Splash() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-5 bg-cream">
      <motion.div
        animate={{ rotate: [0, -8, 8, -4, 0], scale: [1, 1.08, 1] }}
        transition={{ repeat: Infinity, duration: 1.6 }}
        className="text-7xl"
      >
        🦉
      </motion.div>
      <div className="text-xl font-extrabold">PET 背单词</div>
      <div className="flex items-center gap-2 text-sm font-bold text-ink-soft">
        <motion.span
          animate={{ opacity: [0.3, 1, 0.3] }}
          transition={{ repeat: Infinity, duration: 1.2 }}
          className="inline-block h-2.5 w-2.5 rounded-full bg-candy"
        />
        词表加载中…
      </div>
    </div>
  )
}

export default function App() {
  const ready = useVocabStore((s) => s.ready)
  const hydrated = useUserStore((s) => s.hydrated)
  const needsSelect = useUserStore((s) => s.needsSelect)
  const activeUid = useUserStore((s) => s.activeUid)
  const [error, setError] = useState('')

  useEffect(() => {
    async function boot() {
      try {
        await useUserStore.getState().init()
        await useVocabStore.getState().init()
      } catch (e) {
        setError(e instanceof Error ? e.message : '加载失败，请刷新重试')
      }
    }
    void boot()
  }, [])

  if (error) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
        <div className="text-5xl">😵</div>
        <div className="font-bold">{error}</div>
        <button className="btn btn-candy" onClick={() => location.reload()}>重新加载</button>
      </div>
    )
  }

  if (!ready || !hydrated) return <Splash />

  // 多账户且本次会话还没选人：先展示选择页
  if (needsSelect || !activeUid) return <UserSelect />

  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<Home />} />
          <Route path="/daily" element={<Daily />} />
          <Route path="/topics" element={<Topics />} />
          <Route path="/learn/:category" element={<Learn />} />
          <Route path="/quiz" element={<Quiz />} />
          <Route path="/spell" element={<Spell />} />
          <Route path="/dictation" element={<Dictation />} />
          <Route path="/review" element={<Review />} />
          <Route path="/rewards" element={<Rewards />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="*" element={<Home />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
