import { useSyncExternalStore } from 'react'

// 全局时钟：分钟级 tick，供"今日待复习"等依赖当前时间的派生值使用。
// 放在模块层而不是渲染函数里，避免 render 期间调用 Date.now() 造成
// React Compiler 的 purity 违规，也让多个组件共享同一个"现在"。
const TICK_MS = 30_000

let now = Date.now()
const listeners = new Set<() => void>()

if (typeof window !== 'undefined') {
  window.setInterval(() => {
    now = Date.now()
    listeners.forEach((l) => l())
  }, TICK_MS)
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

function getSnapshot(): number {
  return now
}

/** 当前时间戳（分钟级刷新），可安全用于 render */
export function useNow(): number {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

/** 非 React 环境读取当前 tick 值 */
export function currentNow(): number {
  return now
}

/** 强制推进一次 tick（数据变更后让派生值立刻刷新） */
export function tickNow(): void {
  now = Date.now()
  listeners.forEach((l) => l())
}
