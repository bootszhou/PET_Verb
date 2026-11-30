import { create } from 'zustand'
import { db } from '../db'
import type { DailyTask } from '../types'
import { onUserChange, useUserStore, todayStr } from './userStore'

interface TaskState {
  today: DailyTask | null
  ensureToday: () => Promise<DailyTask | null>
  /** 选好主题后写入今日计划（plan = 今天要学的词 id） */
  setPlan: (topic: string, plan: string[]) => Promise<void>
  /** 清空今日计划，回到「还没选主题」 */
  clearPlan: () => Promise<void>
  /** 学完一个词；只有今日计划里的词才推进任务进度 */
  answerWord: (wordId: string) => Promise<void>
  addReview: (n?: number) => Promise<void>
  setPracticeDone: () => Promise<void>
  /** @deprecated 保留旧名以兼容既有调用 */
  setQuizDone: () => Promise<void>
  /** 领取今日任务奖励；返回金币数，0 表示不可领 */
  claimReward: () => Promise<number>
  reset: () => void
}

const DAILY_BONUS = 20

function emptyTask(uid: string, date: string, targetLearn: number, targetReview: number): DailyTask {
  return {
    uid,
    date,
    topic: null,
    plan: [],
    done: [],
    targetLearn,
    targetReview,
    completedLearn: 0,
    completedReview: 0,
    quizDone: false,
    isDone: false,
    rewardClaimed: false,
  }
}

/** 计划里的词全部走过一遍 = 今日任务完成 */
function withDone(t: DailyTask): DailyTask {
  const finished = t.plan.length > 0 && t.done.length >= t.plan.length
  return { ...t, isDone: finished || t.isDone }
}

export const useTaskStore = create<TaskState>((set, get) => ({
  today: null,

  reset: () => set({ today: null }),

  ensureToday: async () => {
    const uid = useUserStore.getState().activeUid
    if (!uid) return null
    const date = todayStr()
    const existing = await db.userTasks.get([uid, date])
    if (existing) {
      // 旧库缺字段时补齐，避免读到 undefined
      const fixed: DailyTask = {
        ...emptyTask(uid, date, existing.targetLearn, existing.targetReview),
        ...existing,
        topic: existing.topic ?? null,
        plan: existing.plan ?? [],
        done: existing.done ?? [],
        rewardClaimed: existing.rewardClaimed ?? false,
      }
      set({ today: fixed })
      return fixed
    }
    const { profile } = useUserStore.getState()
    const task = emptyTask(uid, date, profile.dailyTargetLearn || 10, profile.dailyTargetReview || 20)
    await db.userTasks.put(task)
    set({ today: task })
    return task
  },

  setPlan: async (topic, plan) => {
    const t = get().today ?? (await get().ensureToday())
    if (!t) return
    // 当天目标以实际分配到的词数为准：主题不够时会少于设定目标，
    // 首页进度条才能正确走到 100%。
    const updated = withDone({
      ...t,
      topic,
      plan,
      done: [],
      completedLearn: 0,
      targetLearn: plan.length,
    })
    await db.userTasks.put(updated)
    set({ today: updated })
  },

  clearPlan: async () => {
    const t = get().today
    if (!t) return
    const { profile } = useUserStore.getState()
    const updated = {
      ...t,
      topic: null,
      plan: [],
      done: [],
      completedLearn: 0,
      targetLearn: profile.dailyTargetLearn || 10,
    }
    await db.userTasks.put(updated)
    set({ today: updated })
  },

  answerWord: async (wordId) => {
    const t = get().today
    if (!t || t.done.includes(wordId)) return
    // 不在今日计划里的词（自由加练）不推进任务
    if (!t.plan.includes(wordId)) {
      await useUserStore.getState().recordStudyToday()
      return
    }
    const updated = withDone({
      ...t,
      done: [...t.done, wordId],
      completedLearn: t.done.length + 1,
    })
    await db.userTasks.put(updated)
    set({ today: updated })
    await useUserStore.getState().recordStudyToday()
  },

  addReview: async (n = 1) => {
    const t = get().today ?? (await get().ensureToday())
    if (!t) return
    const updated = { ...t, completedReview: t.completedReview + n }
    await db.userTasks.put(updated)
    set({ today: updated })
    await useUserStore.getState().recordStudyToday()
  },

  setPracticeDone: async () => {
    const t = get().today ?? (await get().ensureToday())
    if (!t) return
    if (!t.quizDone) {
      const updated = { ...t, quizDone: true }
      await db.userTasks.put(updated)
      set({ today: updated })
    }
    await useUserStore.getState().recordStudyToday()
  },

  setQuizDone: async () => {
    await get().setPracticeDone()
  },

  claimReward: async () => {
    const t = get().today
    if (!t || !t.isDone || t.rewardClaimed) return 0
    const updated = { ...t, rewardClaimed: true }
    await db.userTasks.put(updated)
    set({ today: updated })
    await useUserStore.getState().addCoins(DAILY_BONUS)
    return DAILY_BONUS
  },
}))

// 换人后把今日任务也换掉，否则首页会显示上一个人的进度
onUserChange(async () => {
  useTaskStore.getState().reset()
  await useTaskStore.getState().ensureToday()
})
