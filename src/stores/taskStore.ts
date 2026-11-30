import { create } from 'zustand'
import { db } from '../db'
import type { DailyTask } from '../types'
import { useUserStore, todayStr } from './userStore'

interface TaskState {
  today: DailyTask | null
  ensureToday: () => Promise<DailyTask>
  addLearn: (n?: number) => Promise<void>
  addReview: (n?: number) => Promise<void>
  /** 完成一次练习（测验 / 拼写 / 听写任一） */
  setPracticeDone: () => Promise<void>
  /** @deprecated 保留旧名以兼容既有调用 */
  setQuizDone: () => Promise<void>
}

const DAILY_BONUS = 20

async function checkDone(t: DailyTask): Promise<DailyTask> {
  const done =
    t.completedLearn >= t.targetLearn &&
    t.completedReview >= t.targetReview &&
    t.quizDone
  const updated = { ...t, isDone: done }
  if (done && !t.isDone) {
    await useUserStore.getState().addCoins(DAILY_BONUS)
    await useUserStore.getState().recordStudyToday()
  }
  return updated
}

export const useTaskStore = create<TaskState>((set, get) => ({
  today: null,

  ensureToday: async () => {
    const date = todayStr()
    const existing = await db.tasks.get(date)
    if (existing) {
      set({ today: existing })
      return existing
    }
    const { profile } = useUserStore.getState()
    const task: DailyTask = {
      date,
      targetLearn: profile.dailyTargetLearn || 10,
      targetReview: profile.dailyTargetReview || 20,
      completedLearn: 0,
      completedReview: 0,
      quizDone: false,
      isDone: false,
    }
    await db.tasks.put(task)
    set({ today: task })
    return task
  },

  addLearn: async (n = 1) => {
    const t = get().today ?? (await get().ensureToday())
    const updated = await checkDone({ ...t, completedLearn: t.completedLearn + n })
    await db.tasks.put(updated)
    set({ today: updated })
    // 学习动作本身也计入打卡（不必等三项全部达成）
    await useUserStore.getState().recordStudyToday()
  },

  addReview: async (n = 1) => {
    const t = get().today ?? (await get().ensureToday())
    const updated = await checkDone({ ...t, completedReview: t.completedReview + n })
    await db.tasks.put(updated)
    set({ today: updated })
    await useUserStore.getState().recordStudyToday()
  },

  setPracticeDone: async () => {
    const t = get().today ?? (await get().ensureToday())
    if (t.quizDone) {
      await useUserStore.getState().recordStudyToday()
      return
    }
    const updated = await checkDone({ ...t, quizDone: true })
    await db.tasks.put(updated)
    set({ today: updated })
    await useUserStore.getState().recordStudyToday()
  },

  setQuizDone: async () => {
    await get().setPracticeDone()
  },
}))
