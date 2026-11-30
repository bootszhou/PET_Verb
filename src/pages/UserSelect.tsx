import { useState } from 'react'
import { motion } from 'framer-motion'
import { AVATARS, useUserStore } from '../stores/userStore'

/**
 * 启动时的账户选择页。
 * 只在「已有 2 个以上账户且本次会话未选人」时出现，单账户用户无感跳过。
 */
export default function UserSelect() {
  const profiles = useUserStore((s) => s.profiles)
  const switchUser = useUserStore((s) => s.switchUser)
  const createUser = useUserStore((s) => s.createUser)
  const deleteUser = useUserStore((s) => s.deleteUser)

  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [avatar, setAvatar] = useState(AVATARS[0])
  const [deleting, setDeleting] = useState<string | null>(null)

  async function submitCreate() {
    await createUser(name, avatar)
    setCreating(false)
    setName('')
  }

  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-6 bg-cream px-5 py-10">
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col items-center gap-2"
      >
        <div className="text-5xl">🦉</div>
        <div className="title-lg">谁在学单词？</div>
        <div className="text-sm font-bold text-ink-soft">选择你的账号，进度各自独立保存</div>
      </motion.div>

      <div className="grid w-full max-w-sm grid-cols-2 gap-3" data-testid="user-grid">
        {profiles.map((p, i) => (
          <motion.button
            key={p.uid}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: i * 0.05 }}
            onClick={() => void switchUser(p.uid)}
            onContextMenu={(e) => {
              e.preventDefault()
              setDeleting(p.uid)
            }}
            data-testid="user-card"
            className="card flex flex-col items-center gap-1 p-4 active:scale-95"
          >
            <span className="text-4xl">{p.avatarId}</span>
            <span className="text-sm font-extrabold">{p.nickname}</span>
            <span className="text-[11px] text-ink-soft">
              🪙 {p.coins} · 🔥 {p.streakDays}
            </span>
            <button
              className="mt-1 text-[10px] text-ink-soft underline"
              onClick={(e) => {
                e.stopPropagation()
                setDeleting(p.uid)
              }}
            >
              管理
            </button>
          </motion.button>
        ))}

        {profiles.length < 8 && (
          <button
            onClick={() => setCreating(true)}
            data-testid="user-add"
            className="card flex flex-col items-center justify-center gap-1 p-4 text-ink-soft active:scale-95"
          >
            <span className="text-3xl">＋</span>
            <span className="text-sm font-extrabold">新建账号</span>
          </button>
        )}
      </div>

      {creating && (
        <div className="card w-full max-w-sm p-5">
          <div className="title-md mb-3">新建学习者</div>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="给学习者起个名字"
            maxLength={12}
            autoFocus
            className="mb-3 w-full rounded-xl bg-cream px-3 py-2 font-bold outline-none"
          />
          <div className="mb-4 flex flex-wrap gap-2">
            {AVATARS.map((a) => (
              <button
                key={a}
                onClick={() => setAvatar(a)}
                className={`rounded-xl p-2 text-2xl ${avatar === a ? 'bg-candy-light' : 'bg-cream'}`}
              >
                {a}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button className="btn btn-ghost flex-1" onClick={() => setCreating(false)}>取消</button>
            <button className="btn btn-candy flex-1" onClick={() => void submitCreate()}>创建</button>
          </div>
        </div>
      )}

      {deleting && (
        <div className="card w-full max-w-sm p-5">
          <div className="mb-2 font-extrabold">删除「{profiles.find((p) => p.uid === deleting)?.nickname}」？</div>
          <div className="mb-4 text-sm text-ink-soft">
            该账号的学习进度、金币、徽章会一起删除，无法恢复。
          </div>
          <div className="flex gap-2">
            <button className="btn btn-ghost flex-1" onClick={() => setDeleting(null)}>再想想</button>
            <button
              className="btn btn-candy flex-1"
              onClick={() => {
                const uid = deleting
                setDeleting(null)
                void deleteUser(uid)
              }}
            >
              删除
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
