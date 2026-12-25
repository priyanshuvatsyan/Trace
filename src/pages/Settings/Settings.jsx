// Purpose: Manages appearance, weekly planning, reminders, profile, and activity-data preferences.
import { useMemo, useState } from 'react'
import {
  ArrowDownToLine,
  Bell,
  CalendarDays,
  Clock3,
  FileText,
  RotateCcw,
  SunMoon,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'
import { clearDateRecords } from '../../api'
import { firebaseConfigured, auth } from '../../firebase'
import useActivityRecords from '../../hooks/activity'
import useAppPreferences from '../../hooks/preferences'
import useTemplates from '../../hooks/template'
import './Settings.css'

const HISTORY_START_DATE = '0001-01-01'
const WEEKDAYS = [
  { id: 'monday', label: 'Monday' },
  { id: 'tuesday', label: 'Tuesday' },
  { id: 'wednesday', label: 'Wednesday' },
  { id: 'thursday', label: 'Thursday' },
  { id: 'friday', label: 'Friday' },
  { id: 'saturday', label: 'Saturday' },
  { id: 'sunday', label: 'Sunday' },
]

function formatDateKey(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function getRecordNotes(record) {
  if (Array.isArray(record.notes)) {
    const notes = record.notes
      .filter((note) => note && typeof note.text === 'string' && note.text.trim())
      .map((note) => note.text)
    if (notes.length) return notes
  }
  return typeof record.note === 'string' && record.note.trim() ? [record.note] : []
}

function formatCheckedInAt(value) {
  if (!value) return ''
  const date = typeof value.toDate === 'function' ? value.toDate() : new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString()
}

function supportsNotifications() {
  return typeof Notification !== 'undefined'
    && typeof navigator !== 'undefined'
    && 'serviceWorker' in navigator
}

function escapeCsv(value) {
  let text = String(value ?? '')
  if (/^\s*[=+\-@]/.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

function downloadRecords(records) {
  const header = [
    'date',
    'status',
    'isRestDay',
    'activity',
    'category',
    'durationMinutes',
    'completed',
    'notes',
    'checkedInAt',
  ]
  const rows = [header]

  records.forEach((record) => {
    const activities = Array.isArray(record.activities) && record.activities.length
      ? record.activities
      : [null]
    const notes = getRecordNotes(record).join('\n')
    activities.forEach((activity) => {
      rows.push([
        record.date,
        record.status ?? '',
        Boolean(record.isRestDay),
        activity?.name ?? '',
        activity?.category ?? '',
        activity?.duration ?? '',
        activity ? Boolean(activity.completed) : '',
        notes,
        formatCheckedInAt(record.checkedInAt),
      ])
    })
  })

  const csv = rows.map((row) => row.map(escapeCsv).join(',')).join('\r\n')
  const file = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = `trace-history-${formatDateKey(new Date())}.csv`
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function PreferenceField({ label, children }) {
  return (
    <label className="settings-field">
      <span>{label}</span>
      {children}
    </label>
  )
}

function ToggleField({ label, checked, onChange, disabled = false }) {
  return (
    <label className={`settings-toggle${disabled ? ' is-disabled' : ''}`}>
      <input type="checkbox" checked={checked} onChange={onChange} disabled={disabled} />
      <span className="settings-toggle-track"><i /></span>
      <span>{label}</span>
    </label>
  )
}

function SettingsDialog({ type, clearPhrase, setClearPhrase, onClose, onConfirm, saving }) {
  if (!type) return null
  const clearing = type === 'clear'
  return (
    <div className="settings-dialog-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) onClose()
    }}>
      <section className="settings-dialog" role="dialog" aria-modal="true" aria-labelledby="settings-dialog-title">
        <div className="settings-dialog-heading">
          <div>
            <span>{clearing ? 'DATA PREFERENCES' : 'WEEKLY PREFERENCES'}</span>
            <h2 id="settings-dialog-title">{clearing ? 'Clear activity records?' : 'Apply the default template?'}</h2>
          </div>
          <button type="button" aria-label="Close confirmation" onClick={onClose} disabled={saving}>
            <X size={19} />
          </button>
        </div>
        <p>
          {clearing
            ? 'This permanently deletes daily activity records, notes, and check-ins. Weekly review entries and templates will remain.'
            : 'The selected default template will be used for new weekly plans. Existing dated activity records will not change.'}
        </p>
        {clearing && (
          <label className="settings-confirm-field">
            <span>Type CLEAR to confirm</span>
            <input
              autoFocus
              value={clearPhrase}
              onChange={(event) => setClearPhrase(event.target.value)}
              disabled={saving}
            />
          </label>
        )}
        <div className="settings-dialog-actions">
          <button type="button" className="settings-secondary-button" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button
            type="button"
            className={clearing ? 'settings-danger-button' : 'settings-primary-button'}
            onClick={onConfirm}
            disabled={saving || (clearing && clearPhrase.trim() !== 'CLEAR')}
          >
            {saving ? 'Working…' : clearing ? 'Clear records' : 'Apply template'}
          </button>
        </div>
      </section>
    </div>
  )
}

export default function Settings() {
  const { preferences, updatePreferences } = useAppPreferences()
  const {
    templates,
    activeTemplateId,
    loading: templatesLoading,
    error: templatesError,
    setActiveTemplate,
  } = useTemplates()
  const [todayKey] = useState(() => formatDateKey(new Date()))
  const {
    records,
    loading: recordsLoading,
    error: recordsError,
  } = useActivityRecords(HISTORY_START_DATE, todayKey)
  const [notificationPermission, setNotificationPermission] = useState(() => (
    supportsNotifications() ? Notification.permission : 'unsupported'
  ))
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const [dialog, setDialog] = useState('')
  const [clearPhrase, setClearPhrase] = useState('')
  const [savingAction, setSavingAction] = useState(false)
  const [showPreviews, setShowPreviews] = useState(false)
  const templateId = preferences.defaultTemplateId || activeTemplateId || ''
  const timezoneOptions = useMemo(() => {
    const deviceTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Device timezone'
    return [
      { value: 'device', label: `Device timezone (${deviceTimezone})` },
      { value: 'UTC', label: 'UTC' },
      { value: 'Asia/Kolkata', label: 'Asia/Kolkata' },
      { value: 'America/Los_Angeles', label: 'America/Los_Angeles' },
      { value: 'America/New_York', label: 'America/New_York' },
      { value: 'Europe/London', label: 'Europe/London' },
    ]
  }, [])

  async function requestNotificationPermission() {
    setNotice('')
    setActionError('')
    if (!supportsNotifications()) {
      setNotificationPermission('unsupported')
      setNotice('This browser does not support notifications.')
      return
    }

    try {
      const permission = await Notification.requestPermission()
      setNotificationPermission(permission)
      setNotice(permission === 'granted'
        ? 'Browser notifications are enabled.'
        : 'Allow notifications in this site’s browser settings to enable them.')
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not request notification permission.')
    }
  }

  async function testNotification() {
    setNotice('')
    if (notificationPermission !== 'granted' || !supportsNotifications()) {
      setActionError('Grant browser notification permission before sending a test.')
      return
    }
    try {
      await navigator.serviceWorker.register('/sw.js')
      const registration = await navigator.serviceWorker.ready
      await registration.showNotification('Trace reminder preview', {
        body: 'A small check-in can keep your week moving.',
        icon: '/favicon.png',
      })
      setNotice('Test notification sent.')
      setActionError('')
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not send a test notification.')
    }
  }

  async function chooseDefaultTemplate(event) {
    const nextTemplateId = event.target.value
    setNotice('')
    setActionError('')
    if (!nextTemplateId) {
      try {
        await setActiveTemplate(null)
        updatePreferences({ defaultTemplateId: '' })
        setNotice('No default template is selected.')
      } catch (error) {
        setActionError(error instanceof Error ? error.message : 'Could not clear the default template.')
      }
      return
    }
    try {
      await setActiveTemplate(nextTemplateId)
      updatePreferences({ defaultTemplateId: nextTemplateId })
      setNotice('Default template updated for new weekly plans.')
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not update the default template.')
    }
  }

  async function confirmDataAction() {
    setSavingAction(true)
    setNotice('')
    setActionError('')
    try {
      if (dialog === 'clear') {
        const deletedCount = await clearDateRecords()
        setNotice(`${deletedCount} daily ${deletedCount === 1 ? 'record was' : 'records were'} cleared. Weekly reviews and templates were kept.`)
      } else if (dialog === 'reset-template') {
        const selectedTemplateId = preferences.defaultTemplateId || activeTemplateId
        if (!selectedTemplateId) throw new Error('Choose a default template before resetting the template.')
        await setActiveTemplate(selectedTemplateId)
        setNotice('The selected default template is ready for new weekly plans.')
      }
      setDialog('')
      setClearPhrase('')
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'The requested settings action failed.')
    } finally {
      setSavingAction(false)
    }
  }

  function exportHistory() {
    setNotice('')
    setActionError('')
    if (recordsLoading || recordsError) {
      setActionError(recordsError || 'Wait for activity history to finish loading before exporting.')
      return
    }
    try {
      downloadRecords(records)
      setNotice(`${records.length} daily ${records.length === 1 ? 'record' : 'records'} exported as CSV.`)
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not export activity history.')
    }
  }

  return (
    <div className="settings-page">
      <header className="settings-page-heading">
        <div>
          <span className="settings-eyebrow">PREFERENCES</span>
          <h1>Settings</h1>
          <p>Make Trace feel like your space.</p>
        </div>
      </header>

      {(templatesError || recordsError || actionError) && (
        <div className="settings-alert" role="alert">{actionError || templatesError || recordsError}</div>
      )}
      {notice && <div className="settings-notice" role="status">{notice}</div>}

      <div className="settings-layout">
        <div className="settings-column">
          <section className="settings-card">
            <div className="settings-card-heading">
              <div>
                <h2><SunMoon size={18} /> Appearance</h2>
                <p>Switch themes without leaving your place.</p>
              </div>
            </div>
            <PreferenceField label="Theme">
              <select
                value={preferences.theme}
                onChange={(event) => updatePreferences({ theme: event.target.value })}
              >
                <option value="light">Light mode</option>
                <option value="dark">Dark mode</option>
              </select>
            </PreferenceField>
            <div className="settings-accent"><i /> Trace green</div>
          </section>

          <section className="settings-card">
            <div className="settings-card-heading">
              <div>
                <h2><CalendarDays size={18} /> Weekly preferences</h2>
              </div>
            </div>
            <div className="settings-fields-grid">
              <PreferenceField label="First day of week">
                <select
                  value={preferences.firstDayOfWeek}
                  onChange={(event) => updatePreferences({ firstDayOfWeek: event.target.value })}
                >
                  <option value="monday">Monday</option>
                  <option value="sunday">Sunday</option>
                </select>
              </PreferenceField>
              <PreferenceField label="Weekly review day">
                <select
                  value={preferences.weeklyReviewDay}
                  onChange={(event) => updatePreferences({ weeklyReviewDay: event.target.value })}
                >
                  {WEEKDAYS.map((day) => <option value={day.id} key={day.id}>{day.label}</option>)}
                </select>
              </PreferenceField>
              <PreferenceField label="Default template">
                <select
                  value={templateId}
                  onChange={chooseDefaultTemplate}
                  disabled={templatesLoading || !templates.length}
                >
                  <option value="">No default template</option>
                  {templates.map((template) => (
                    <option value={template.id} key={template.id}>{template.name}</option>
                  ))}
                </select>
              </PreferenceField>
              <PreferenceField label="Timezone">
                <select
                  value={preferences.timezone}
                  onChange={(event) => updatePreferences({ timezone: event.target.value })}
                >
                  {timezoneOptions.map((timezone) => (
                    <option value={timezone.value} key={timezone.value}>{timezone.label}</option>
                  ))}
                </select>
              </PreferenceField>
            </div>
          </section>

          <section className="settings-card">
            <div className="settings-card-heading">
              <div>
                <h2><UserRound size={18} /> General</h2>
                <p>Trace · Personal activity workspace</p>
              </div>
            </div>
            <PreferenceField label="Display name">
              <input
                type="text"
                maxLength={60}
                value={preferences.displayName}
                onChange={(event) => updatePreferences({ displayName: event.target.value })}
                placeholder="Your name"
              />
            </PreferenceField>
            <div className="settings-workspace-status">
              <i className={firebaseConfigured ? 'is-connected' : ''} />
              <span>
                {auth?.currentUser?.email
                  ? `Signed in as ${auth.currentUser.email}`
                  : firebaseConfigured
                    ? 'Cloud data is connected to this device.'
                    : 'This device is not connected to Firebase.'}
              </span>
            </div>
          </section>
        </div>

        <div className="settings-column">
          <section className="settings-card settings-notifications-card">
            <div className="settings-card-heading">
              <div>
                <h2><Bell size={18} /> Notifications</h2>
                <p>Reminder preferences are saved on this device. Browser notifications are not background push.</p>
              </div>
            </div>
            <ToggleField
              label="Enable daily reminders"
              checked={preferences.dailyReminders}
              onChange={(event) => updatePreferences({ dailyReminders: event.target.checked })}
            />
            <div className="settings-fields-grid">
              <PreferenceField label="Reminder time">
                <input
                  type="time"
                  value={preferences.reminderTime}
                  disabled={!preferences.dailyReminders}
                  onChange={(event) => updatePreferences({ reminderTime: event.target.value })}
                />
              </PreferenceField>
              <PreferenceField label="Frequency">
                <select
                  value={preferences.reminderFrequency}
                  disabled={!preferences.dailyReminders}
                  onChange={(event) => updatePreferences({ reminderFrequency: event.target.value })}
                >
                  <option value="daily">Daily</option>
                  <option value="weekdays">Weekdays</option>
                </select>
              </PreferenceField>
              <PreferenceField label="Snooze duration">
                <select
                  value={preferences.snoozeMinutes}
                  disabled={!preferences.dailyReminders}
                  onChange={(event) => updatePreferences({ snoozeMinutes: event.target.value })}
                >
                  <option value="5">5 minutes</option>
                  <option value="10">10 minutes</option>
                  <option value="15">15 minutes</option>
                  <option value="30">30 minutes</option>
                  <option value="60">1 hour</option>
                </select>
              </PreferenceField>
            </div>
            <ToggleField
              label="Show a missed check-in reminder"
              checked={preferences.missedCheckInReminder}
              onChange={(event) => updatePreferences({ missedCheckInReminder: event.target.checked })}
              disabled={!preferences.dailyReminders}
            />
            <div className="settings-permission">
              <p>
                <strong>Browser permission:</strong>{' '}
                {notificationPermission === 'unsupported'
                  ? 'Not supported'
                  : notificationPermission[0].toUpperCase() + notificationPermission.slice(1)}
              </p>
              {notificationPermission === 'denied' && (
                <p className="settings-permission-help">Allow notifications in your browser’s site settings to enable them.</p>
              )}
              <div className="settings-actions-row">
                <button
                  type="button"
                  className="settings-secondary-button"
                  onClick={requestNotificationPermission}
                  disabled={notificationPermission === 'granted' || notificationPermission === 'denied' || notificationPermission === 'unsupported'}
                >
                  Request permission
                </button>
                <button
                  type="button"
                  className="settings-secondary-button"
                  onClick={testNotification}
                  disabled={notificationPermission !== 'granted'}
                >
                  <Bell size={14} /> Test notification
                </button>
                <button type="button" className="settings-text-button" onClick={() => setShowPreviews(true)}>
                  Notification previews
                </button>
              </div>
            </div>
          </section>

          <section className="settings-card settings-data-card">
            <div className="settings-card-heading">
              <div>
                <h2><FileText size={18} /> Data preferences</h2>
                <p>Keep a copy of your history or start fresh.</p>
              </div>
            </div>
            <div className="settings-actions-row">
              <button
                type="button"
                className="settings-secondary-button"
                onClick={exportHistory}
                disabled={recordsLoading}
              >
                <ArrowDownToLine size={15} /> Export CSV
              </button>
              <button
                type="button"
                className="settings-secondary-button"
                onClick={() => setDialog('reset-template')}
                disabled={!templateId || templatesLoading}
              >
                <RotateCcw size={15} /> Reset template
              </button>
              <button type="button" className="settings-text-button settings-clear-button" onClick={() => setDialog('clear')}>
                <Trash2 size={15} /> Clear activity records
              </button>
            </div>
          </section>

        </div>
      </div>

      {showPreviews && (
        <div className="settings-dialog-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShowPreviews(false)
        }}>
          <section className="settings-dialog settings-preview-dialog" role="dialog" aria-modal="true" aria-labelledby="notification-preview-title">
            <div className="settings-dialog-heading">
              <div>
                <span>NOTIFICATION PREVIEWS</span>
                <h2 id="notification-preview-title">A gentle nudge</h2>
              </div>
              <button type="button" aria-label="Close previews" onClick={() => setShowPreviews(false)}><X size={19} /></button>
            </div>
            <div className="settings-preview">
              <span><Bell size={15} /> Trace · Daily reminder</span>
              <strong>Make today count.</strong>
              <p>Take a moment to check in on your plan.</p>
            </div>
            {preferences.missedCheckInReminder && (
              <div className="settings-preview">
                <span><Clock3 size={15} /> Trace · Missed check-in</span>
                <strong>Your day is still yours.</strong>
                <p>Log what you completed whenever you’re ready.</p>
              </div>
            )}
          </section>
        </div>
      )}

      <SettingsDialog
        type={dialog}
        clearPhrase={clearPhrase}
        setClearPhrase={setClearPhrase}
        onClose={() => {
          if (savingAction) return
          setDialog('')
          setClearPhrase('')
        }}
        onConfirm={confirmDataAction}
        saving={savingAction}
      />
    </div>
  )
}
