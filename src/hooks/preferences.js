// Purpose: Shares persisted appearance, weekly, profile, and reminder preferences across the app.
import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState } from 'react'

const PREFERENCE_PREFIX = 'trace-preference-'
const THEME_VERSION = '3'
const DEFAULT_PREFERENCES = {
  theme: 'light',
  firstDayOfWeek: 'monday',
  weeklyReviewDay: 'sunday',
  defaultTemplateId: '',
  timezone: 'device',
  displayName: '',
  dailyReminders: false,
  reminderTime: '23:30',
  reminderFrequency: 'daily',
  snoozeMinutes: '30',
  missedCheckInReminder: false,
}

const PreferenceContext = createContext(null)

function readPreferences() {
  if (localStorage.getItem('trace-theme-version') !== THEME_VERSION) {
    localStorage.removeItem('trace-theme')
    localStorage.setItem('trace-theme-version', THEME_VERSION)
  }

  const storedValue = (key) => localStorage.getItem(`${PREFERENCE_PREFIX}${key}`)
  return {
    ...DEFAULT_PREFERENCES,
    theme: localStorage.getItem('trace-theme') === 'dark' ? 'dark' : 'light',
    firstDayOfWeek: storedValue('firstDayOfWeek') === 'sunday' ? 'sunday' : 'monday',
    weeklyReviewDay: storedValue('weeklyReviewDay') || DEFAULT_PREFERENCES.weeklyReviewDay,
    defaultTemplateId: storedValue('defaultTemplateId') || '',
    timezone: storedValue('timezone') || 'device',
    displayName: storedValue('displayName') || '',
    dailyReminders: storedValue('dailyReminders') === 'true',
    reminderTime: storedValue('reminderTime') || DEFAULT_PREFERENCES.reminderTime,
    reminderFrequency: storedValue('reminderFrequency') || DEFAULT_PREFERENCES.reminderFrequency,
    snoozeMinutes: storedValue('snoozeMinutes') || DEFAULT_PREFERENCES.snoozeMinutes,
    missedCheckInReminder: storedValue('missedCheckInReminder') === 'true',
  }
}

function persistPreferences(preferences) {
  localStorage.setItem('trace-theme-version', THEME_VERSION)
  localStorage.setItem('trace-theme', preferences.theme)
  Object.entries(preferences).forEach(([key, value]) => {
    if (key !== 'theme') localStorage.setItem(`${PREFERENCE_PREFIX}${key}`, String(value))
  })
}

export function AppPreferencesProvider({ children }) {
  const [preferences, setPreferences] = useState(readPreferences)

  useEffect(() => {
    persistPreferences(preferences)
    document.documentElement.classList.toggle('theme-dark', preferences.theme === 'dark')
  }, [preferences])

  useEffect(() => {
    function syncPreferences(event) {
      if (event.key === 'trace-theme' || event.key?.startsWith(PREFERENCE_PREFIX)) {
        setPreferences(readPreferences())
      }
    }

    window.addEventListener('storage', syncPreferences)
    return () => window.removeEventListener('storage', syncPreferences)
  }, [])

  const updatePreferences = useCallback((updates) => {
    setPreferences((current) => ({ ...current, ...updates }))
  }, [])
  const value = useMemo(() => ({ preferences, updatePreferences }), [preferences, updatePreferences])

  return createElement(PreferenceContext.Provider, { value }, children)
}

export default function useAppPreferences() {
  const context = useContext(PreferenceContext)
  if (!context) throw new Error('useAppPreferences must be used inside AppPreferencesProvider.')
  return context
}
