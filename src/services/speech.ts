// Web Speech API 发音封装
// 注意：iOS Safari 要求必须由用户手势触发 speak()

let preferredVoice: SpeechSynthesisVoice | null = null

function pickVoice(): void {
  if (!('speechSynthesis' in window)) return
  const voices = window.speechSynthesis.getVoices()
  if (!voices.length) return
  // PET 为剑桥英语考试，优先英音
  preferredVoice =
    voices.find((v) => v.lang === 'en-GB' && /female|Samantha|Google UK English Female/i.test(v.name)) ??
    voices.find((v) => v.lang === 'en-GB') ??
    voices.find((v) => v.lang.startsWith('en')) ??
    null
}

if ('speechSynthesis' in window) {
  pickVoice()
  // 某些浏览器 voices 是异步加载的
  window.speechSynthesis.onvoiceschanged = pickVoice
}

export function speak(text: string, rate = 0.85): void {
  if (!('speechSynthesis' in window)) return
  window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'en-GB'
  u.rate = rate
  u.pitch = 1
  if (preferredVoice) u.voice = preferredVoice
  window.speechSynthesis.speak(u)
}

export function stopSpeak(): void {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel()
}

export const speechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window
