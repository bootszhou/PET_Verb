// 会话级工具：活动账户指针 + 稳定 uid
//
// 多账户方案里，uid 是所有数据行（progress / tasks / profile）的归属键。
// 用字符串 UUID 而非自增数字，是因为自增 id 在「多设备同步」时必然撞车，
// 而 uid 天生全局唯一，将来接云端不用改数据模型。

const ACTIVE_UID_KEY = 'pet.activeUid'

/** 生成稳定 uid；老环境没有 crypto.randomUUID 时退化到时间戳 + 随机串 */
export function uuid(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID()
    }
  } catch {
    // 某些旧版 WebView 里 randomUUID 存在却抛错，继续走兜底
  }
  return `u-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export function readActiveUid(): string | null {
  try {
    return localStorage.getItem(ACTIVE_UID_KEY)
  } catch {
    return null
  }
}

export function writeActiveUid(uid: string): void {
  try {
    localStorage.setItem(ACTIVE_UID_KEY, uid)
  } catch {
    // 隐私模式下 localStorage 可能不可写，此时退化为「本次会话内有效」
  }
}

export function clearActiveUid(): void {
  try {
    localStorage.removeItem(ACTIVE_UID_KEY)
  } catch {
    // 同上
  }
}
