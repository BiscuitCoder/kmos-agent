import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

export const LANGUAGE_STORAGE_KEY = 'kmos_language'

export function normalizeLanguageSetting(value) {
  if (value === 'zh' || value === 'en' || value === 'system') return value
  return 'system'
}

export function detectSystemLocale() {
  if (typeof navigator === 'undefined') return 'zh'
  const candidates = Array.isArray(navigator.languages) && navigator.languages.length > 0
    ? navigator.languages
    : navigator.language
      ? [navigator.language]
      : []

  for (const raw of candidates) {
    const code = String(raw || '').trim().toLowerCase()
    if (!code) continue
    if (code.startsWith('zh')) return 'zh'
    if (code.startsWith('en')) return 'en'
  }

  const primary = String(candidates[0] || '').trim().toLowerCase()
  return primary.startsWith('zh') ? 'zh' : 'en'
}

export function resolveLocale(setting, systemLocale = detectSystemLocale()) {
  const normalized = normalizeLanguageSetting(setting)
  if (normalized === 'system') return systemLocale
  return normalized
}

export function readStoredLanguage() {
  try {
    return normalizeLanguageSetting(localStorage.getItem(LANGUAGE_STORAGE_KEY))
  } catch {
    return 'system'
  }
}

export function writeStoredLanguage(setting) {
  const normalized = normalizeLanguageSetting(setting)
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, normalized)
  } catch {
    // ignore storage failures
  }
  return normalized
}

let _currentLocale = resolveLocale(readStoredLanguage())

function syncDocumentLocale(locale) {
  _currentLocale = locale
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en'
  }
}

syncDocumentLocale(_currentLocale)

export function getCurrentLocale() {
  return _currentLocale
}

export function pickLocale(zh, en, locale = _currentLocale) {
  return locale === 'en' ? en : zh
}

const I18nContext = createContext({
  language: 'system',
  locale: _currentLocale,
  systemLocale: detectSystemLocale(),
  isEn: _currentLocale === 'en',
  setLanguage: () => {},
  tr: (zh, en) => pickLocale(zh, en, _currentLocale),
})

export function I18nProvider({ children, settingsLanguage, onPersistLanguage }) {
  const [language, setLanguageState] = useState(() => readStoredLanguage())
  const [systemLocale, setSystemLocale] = useState(() => detectSystemLocale())
  const pendingLanguageRef = useRef(null)
  const lastSyncedRef = useRef(null)

  const locale = resolveLocale(language, systemLocale)
  syncDocumentLocale(locale)

  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const onChange = () => {
      setSystemLocale(detectSystemLocale())
    }
    window.addEventListener('languagechange', onChange)
    return () => window.removeEventListener('languagechange', onChange)
  }, [])

  useEffect(() => {
    if (settingsLanguage === undefined || settingsLanguage === null) return
    const incoming = normalizeLanguageSetting(settingsLanguage)
    if (pendingLanguageRef.current !== null) {
      if (incoming === pendingLanguageRef.current) {
        pendingLanguageRef.current = null
        lastSyncedRef.current = incoming
      }
      return
    }
    if (lastSyncedRef.current === incoming) return
    lastSyncedRef.current = incoming
    writeStoredLanguage(incoming)
    setLanguageState(incoming)
  }, [settingsLanguage])

  const setLanguage = useCallback(
    (next) => {
      const normalized = writeStoredLanguage(next)
      pendingLanguageRef.current = normalized
      setLanguageState(normalized)
      syncDocumentLocale(resolveLocale(normalized, systemLocale))
      if (onPersistLanguage) {
        Promise.resolve(onPersistLanguage(normalized))
          .then(() => {
            if (pendingLanguageRef.current === normalized) {
              pendingLanguageRef.current = null
            }
            lastSyncedRef.current = normalized
          })
          .catch(() => {
            if (pendingLanguageRef.current === normalized) {
              pendingLanguageRef.current = null
            }
          })
      } else {
        pendingLanguageRef.current = null
      }
    },
    [onPersistLanguage, systemLocale]
  )

  const value = useMemo(() => {
    const tr = (zh, en) => (locale === 'en' ? en : zh)
    return {
      language,
      locale,
      systemLocale,
      isEn: locale === 'en',
      setLanguage,
      tr,
    }
  }, [language, locale, systemLocale, setLanguage])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n() {
  return useContext(I18nContext)
}
