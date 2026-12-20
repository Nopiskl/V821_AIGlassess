import { ref } from 'vue'
import zh from './zh.json'

// Keep interface preferences separate from pairing, file metadata and user text.
const key = 'v821-companion.language'
export const language = ref('en')

export function tr(message, values) {
  if (!message) return ''
  const text =
    language.value === 'zh' && Object.prototype.hasOwnProperty.call(zh, message)
      ? zh[message]
      : message
  return values ? text.replace(/\{(\w+)\}/g, (token, name) => values[name] ?? token) : text
}

function applyLanguage(value) {
  language.value = value === 'zh' ? 'zh' : 'en'
  if (typeof document !== 'undefined')
    document.documentElement.lang = language.value === 'zh' ? 'zh-CN' : 'en'
  if (typeof uni !== 'undefined' && uni.setLocale)
    uni.setLocale(language.value === 'zh' ? 'zh-Hans' : 'en')
}

export function setLanguage(value) {
  applyLanguage(value)
  try {
    uni.setStorageSync(key, language.value)
  } catch {
    uni.showToast({ title: tr('Language changed for this session only.'), icon: 'none' })
  }
}

export function initLanguage() {
  let value
  try {
    value = uni.getStorageSync(key)
  } catch {
    // Storage may be unavailable in private browsing.
  }
  applyLanguage(value)
}
