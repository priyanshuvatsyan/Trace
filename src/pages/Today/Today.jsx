// Purpose: Displays daily progress and multiple saved notes alongside the live week summary.
import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, CalendarDays, Check, Clock3, Dumbbell, Grid2X2, Monitor, Moon, Pencil, Plus, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import ContributionGraph from '../../components/ContributionGraph/ContributionGraph'
import useActivityRecords from '../../hooks/activity'
import useAppPreferences from '../../hooks/preferences'
import useDateRecord from '../../hooks/date'
import useTemplates from '../../hooks/template'
import useWeek from '../../hooks/week'
import { getWeekStart, getWeekdayIndex } from '../../utils/week'
import './Today.css'

function formatDateKey(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function parseDateKey(dateKey) {
  const [year, month, day] = dateKey.split('-').map(Number)
  return new Date(year, month - 1, day)
}

function addDays(dateKey, count) {
  const date = parseDateKey(dateKey)
  date.setDate(date.getDate() + count)
  return formatDateKey(date)
}

function dayDifference(startDate, endDate) {
  return Math.round((parseDateKey(endDate) - parseDateKey(startDate)) / 86400000)
}

function getWeekLabel(weekStart, weekEnd) {
  const start = parseDateKey(weekStart)
  const end = parseDateKey(weekEnd)
  const monthDay = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
  const endLabel = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  if (start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear()) {
    return `${monthDay.format(start)} – ${endLabel.format(end)}`
  }
  return `${endLabel.format(start)} – ${endLabel.format(end)}`
}

function createNoteId() {
  const uniqueId = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
  return `note-${uniqueId}`
}

function getDailyNotes(record) {
  if (Array.isArray(record?.notes)) {
    const notes = record.notes
      .filter((note) => note && typeof note.text === 'string')
      .map((note, index) => ({ ...note, id: note.id ?? `saved-note-${index}` }))
    if (notes.length) return notes
  }
  return typeof record?.note === 'string' && record.note.trim()
    ? [{ id: 'legacy-note', text: record.note }]
    : []
}

function getDailyStats(activities) {
  const regularActivities = activities.filter((activity) => !activity.isBonus)
  const planned = regularActivities.length
  const completed = regularActivities.filter((activity) => activity.completed).length
  return {
    planned,
    completed,
    percentage: planned > 0 ? Math.round((completed / planned) * 100) : 0,
  }
}

function getWeeklyStats(days) {
  const plannedActivities = days.reduce(
    (sum, day) => sum + day.activities.filter((activity) => !activity.isBonus).length,
    0,
  )
  const completedActivities = days.reduce(
    (sum, day) => sum + day.activities.filter((activity) => !activity.isBonus && activity.completed).length,
    0,
  )
  return {
    plannedActivities,
    completedActivities,
    completionPercentage: plannedActivities > 0
      ? Math.round((completedActivities / plannedActivities) * 100)
      : 0,
    activeDays: days.filter((day) => day.activities.some((activity) => !activity.isBonus)).length,
    checkedInDays: days.filter((day) => day.checkedIn).length,
    restDays: days.filter((day) => day.isRestDay).length,
  }
}

function getDailyStatus(isRestDay, stats) {
  if (isRestDay) return 'rest_day'
  if (stats.planned > 0 && stats.completed === stats.planned) return 'completed'
  if (stats.completed > 0) return 'in_progress'
  return 'planned'
}

export default function Today() {
  const { preferences } = useAppPreferences()
  const [activeSlide, setActiveSlide] = useState(0)
  const [dailyMessage, setDailyMessage] = useState('')
  const [addTaskOpen, setAddTaskOpen] = useState(false)
  const [extraTaskName, setExtraTaskName] = useState('')
  const [extraTaskDuration, setExtraTaskDuration] = useState('30')
  const [extraTaskBonus, setExtraTaskBonus] = useState(false)
  const [subtaskDraft, setSubtaskDraft] = useState({ activityId: '', title: '' })
  const [savingExtraTask, setSavingExtraTask] = useState(false)
  const [newNoteDrafts, setNewNoteDrafts] = useState([])
  const [noteMessage, setNoteMessage] = useState('')
  const {
    templates,
    activeTemplateId,
    activeTemplateLoading,
    loading: templatesLoading,
    error: templatesError,
  } = useTemplates()
  const [today] = useState(() => new Date())
  const dayId = new Intl.DateTimeFormat('en-US', { weekday: 'long' }).format(today).toLowerCase()
  const dateKey = formatDateKey(today)
  const dateLabel = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(today)
  const weekStart = getWeekStart(today, preferences.firstDayOfWeek)
  const weekEnd = addDays(weekStart, 6)
  const activityYear = today.getFullYear()
  const activityYearStart = `${activityYear}-01-01`
  const activityYearEnd = `${activityYear}-12-31`
  const overviewGridStart = getWeekStart(parseDateKey(activityYearStart), preferences.firstDayOfWeek)
  const overviewGridEnd = addDays(getWeekStart(parseDateKey(activityYearEnd), preferences.firstDayOfWeek), 6)
  const {
    records: overviewRecords,
    loading: overviewLoading,
    error: overviewError,
  } = useActivityRecords(activityYearStart, activityYearEnd)
  const {
    weekRecord,
    dateRecords: weekDateRecords,
    loading: weekLoading,
    error: weekError,
    syncWeekStats,
  } = useWeek(weekStart, weekEnd)
  const weekTemplateId = weekRecord?.templateId ?? activeTemplateId
  const activeTemplate = templates.find((template) => template.id === weekTemplateId)
  const dayPlan = activeTemplate?.days?.[dayId]
  const initialRecord = useMemo(() => {
    const isRestDay = Boolean(dayPlan?.restDay)
    const activities = isRestDay
      ? []
      : (dayPlan?.activities ?? [])
        .filter((activity) => activity.enabled)
        .map((activity, index) => ({
          id: activity.id ?? `${dayId}-${index}`,
          name: activity.title,
          category: activity.category ?? '',
          duration: activity.durationMinutes,
          completed: false,
          subtasks: (activity.subtasks ?? []).map((subtask) => ({
            id: subtask.id,
            title: subtask.title,
            completed: false,
          })),
        }))
    const stats = getDailyStats(activities)
    return {
      date: dateKey,
      weekId: getWeekStart(today, preferences.firstDayOfWeek),
      dayOfWeek: dayId,
      templateId: activeTemplate?.id ?? null,
      status: getDailyStatus(isRestDay, stats),
      isRestDay,
      activities,
      stats,
      note: '',
      notes: [],
      checkedInAt: null,
    }
  }, [activeTemplate, dateKey, dayId, dayPlan, preferences.firstDayOfWeek, today])
  const {
    record: dailyRecord,
    loading: dateLoading,
    error: dateError,
    updateLocal,
    save,
    checkIn,
  } = useDateRecord(
    dateKey,
    initialRecord,
    !templatesLoading && !activeTemplateLoading && !templatesError,
  )
  const plannedActivities = dailyRecord?.activities ?? []
  const dailyNotes = getDailyNotes(dailyRecord)
  const dailyStats = dailyRecord?.stats ?? getDailyStats(plannedActivities)
  const weekDays = useMemo(() => {
    const recordsByDate = new Map(weekDateRecords.map((record) => [record.date, record]))
    return Array.from({ length: 7 }, (_, index) => {
      const dayDateKey = addDays(weekStart, index)
      const dayDate = parseDateKey(dayDateKey)
      const weekdayId = new Intl.DateTimeFormat('en-US', { weekday: 'long' }).format(dayDate).toLowerCase()
      const savedRecord = recordsByDate.get(dayDateKey)
      const templateDay = activeTemplate?.days?.[weekdayId]
      const fallbackActivities = templateDay?.restDay
        ? []
        : (templateDay?.activities ?? [])
          .filter((activity) => activity.enabled)
          .map((activity) => ({ ...activity, completed: false }))
      const activities = savedRecord?.activities ?? fallbackActivities
      return {
        date: dayDateKey,
        label: new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(dayDate),
        activities,
        checkedIn: Boolean(savedRecord?.checkedInAt),
        isToday: dayDateKey === dateKey,
        isRestDay: savedRecord?.isRestDay ?? Boolean(templateDay?.restDay),
      }
    })
  }, [activeTemplate, dateKey, weekDateRecords, weekStart])
  const weeklyStats = useMemo(() => getWeeklyStats(weekDays), [weekDays])
  const overviewRecordsByDate = useMemo(
    () => new Map(overviewRecords.map((record) => [record.date, record])),
    [overviewRecords],
  )
  const overviewMonthMarkers = useMemo(
    () => Array.from({ length: 12 }, (_, monthIndex) => {
      const firstDay = formatDateKey(new Date(activityYear, monthIndex, 1))
      return {
        name: new Intl.DateTimeFormat('en-US', { month: 'short' }).format(parseDateKey(firstDay)),
        week: Math.floor(dayDifference(overviewGridStart, firstDay) / 7),
      }
    }),
    [activityYear, overviewGridStart],
  )
  const overviewDays = useMemo(() => {
    const dayCount = dayDifference(overviewGridStart, overviewGridEnd) + 1
    return Array.from({ length: dayCount }, (_, index) => {
      const date = addDays(overviewGridStart, index)
      const dateValue = parseDateKey(date)
      const record = overviewRecordsByDate.get(date)
      const activities = Array.isArray(record?.activities) ? record.activities : []
      let planned = record
        ? activities.length || Number(record.stats?.planned ?? 0)
        : 0
      let completed = record
        ? activities.length
          ? activities.filter((activity) => activity.completed).length
          : Number(record.stats?.completed ?? 0)
        : 0
      let isRestDay = Boolean(record?.isRestDay)

      if (!record && date >= weekStart && date <= weekEnd && activeTemplate) {
        const weekdayId = new Intl.DateTimeFormat('en-US', { weekday: 'long' }).format(dateValue).toLowerCase()
        const templateDay = activeTemplate.days?.[weekdayId]
        isRestDay = Boolean(templateDay?.restDay)
        planned = isRestDay ? 0 : (templateDay?.activities ?? []).filter((activity) => activity.enabled).length
        completed = 0
      }

      return {
        date,
        weekday: getWeekdayIndex(dateValue, preferences.firstDayOfWeek),
        week: Math.floor(index / 7),
        inPeriod: date >= activityYearStart && date <= activityYearEnd,
        isFuture: date > dateKey,
        isRestDay,
        planned,
        completed,
        percentage: planned > 0 ? Math.round((completed / planned) * 100) : 0,
      }
    })
  }, [
    activeTemplate,
    activityYearEnd,
    activityYearStart,
    dateKey,
    overviewGridEnd,
    overviewGridStart,
    overviewRecordsByDate,
    preferences.firstDayOfWeek,
    weekEnd,
    weekStart,
  ])
  const weekLabel = getWeekLabel(weekStart, weekEnd)
  useEffect(() => {
    if (templatesLoading || activeTemplateLoading || templatesError || weekLoading || weekError) return
    syncWeekStats(weekTemplateId, weeklyStats)
  }, [
    activeTemplateLoading,
    syncWeekStats,
    templatesError,
    templatesLoading,
    weekError,
    weekLoading,
    weekTemplateId,
    weeklyStats,
  ])
  const isRestDay = dailyRecord?.isRestDay ?? Boolean(dayPlan?.restDay)
  const recordLoading = templatesLoading || activeTemplateLoading || dateLoading || !dailyRecord
  const planDescription = templatesError || dateError
    ? 'Your daily plan could not be loaded.'
    : recordLoading
      ? 'Loading your weekly plan…'
      : dailyRecord.templateId
        ? `${dailyStats.completed} of ${dailyStats.planned} planned activities completed today.`
        : 'Apply a weekly template to see your plan here.'
  const progressSubtitle = !dailyRecord?.templateId
    ? planDescription
    : isRestDay
      ? 'Today is set as a rest day in your weekly plan.'
      : dailyStats.planned
        ? `${dailyStats.completed} of ${dailyStats.planned} planned activities completed today.`
        : 'No enabled activities are planned for today.'

  const slides = [
    {
      title: 'Make today count.',
      subtitle: progressSubtitle,
      progress: dailyStats.percentage,
    },
    {
      title: 'Keep the momentum.',
      subtitle: planDescription,
      progress: dailyStats.percentage,
    },
    {
      title: 'A strong start.',
      subtitle: isRestDay ? 'Today is set as a rest day in your weekly plan.' : 'Every small step adds up.',
      progress: dailyStats.percentage,
    },
  ]

  const slide = slides[activeSlide]

  async function toggleActivity(activityId) {
    if (!dailyRecord) return
    setDailyMessage('')
    const activities = dailyRecord.activities.map((activity) => {
      if (activity.id !== activityId) return activity
      const completed = !activity.completed
      return {
        ...activity,
        completed,
        subtasks: (activity.subtasks ?? []).map((subtask) => ({ ...subtask, completed })),
      }
    })
    const stats = getDailyStats(activities)
    try {
      await save({ activities, stats, status: getDailyStatus(dailyRecord.isRestDay, stats) })
    } catch {
      setDailyMessage('Could not save activity progress. See the error above.')
    }
  }

  async function toggleSubtask(activityId, subtaskId) {
    if (!dailyRecord) return
    setDailyMessage('')
    const activities = dailyRecord.activities.map((activity) => {
      if (activity.id !== activityId) return activity
      const subtasks = (activity.subtasks ?? []).map((subtask) => (
        subtask.id === subtaskId ? { ...subtask, completed: !subtask.completed } : subtask
      ))
      return {
        ...activity,
        subtasks,
        completed: subtasks.length > 0 && subtasks.every((subtask) => subtask.completed),
      }
    })
    const stats = getDailyStats(activities)
    try {
      await save({ activities, stats, status: getDailyStatus(dailyRecord.isRestDay, stats) })
    } catch {
      setDailyMessage('Could not save subtask progress. See the error above.')
    }
  }

  async function addSubtask(activityId) {
    if (!dailyRecord || subtaskDraft.activityId !== activityId || !subtaskDraft.title.trim()) return
    const activities = dailyRecord.activities.map((activity) => (
      activity.id === activityId
        ? {
          ...activity,
          completed: false,
          subtasks: [
            ...(activity.subtasks ?? []),
            {
              id: `subtask-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`,
              title: subtaskDraft.title.trim(),
              completed: false,
            },
          ],
        }
        : activity
    ))
    const stats = getDailyStats(activities)
    setDailyMessage('')
    try {
      await save({ activities, stats, status: getDailyStatus(dailyRecord.isRestDay, stats) })
      setSubtaskDraft({ activityId: '', title: '' })
    } catch {
      setDailyMessage('Could not add the subtask. See the error above.')
    }
  }

  async function toggleRestDay() {
    if (!dailyRecord) return
    setDailyMessage('')
    const nextRestDay = !isRestDay
    const activities = nextRestDay ? [] : initialRecord.activities
    const stats = getDailyStats(activities)
    try {
      await save({
        isRestDay: nextRestDay,
        restDayOverride: true,
        activities,
        stats,
        status: getDailyStatus(nextRestDay, stats),
      })
      setDailyMessage(nextRestDay ? 'Today is now marked as a rest day.' : 'Rest-day marking removed.')
    } catch {
      setDailyMessage('Could not update today’s rest-day status. See the error above.')
    }
  }

  function addNoteDraft() {
    setNewNoteDrafts((current) => [...current, { id: createNoteId(), text: '' }])
    setNoteMessage('')
  }

  function updateNoteDraft(noteId, text) {
    setNewNoteDrafts((current) => current.map((note) => (
      note.id === noteId ? { ...note, text } : note
    )))
    setNoteMessage('')
  }

  function updateSavedNote(noteId, text) {
    const notes = getDailyNotes(dailyRecord).map((note) => (
      note.id === noteId ? { ...note, text } : note
    ))
    updateLocal({ notes, note: '' })
    setNoteMessage('')
  }

  async function saveNote(noteId, text) {
    const notes = getDailyNotes(dailyRecord)
      .map((note) => (note.id === noteId ? { ...note, text } : note))
      .filter((note) => note.text.trim())
    setNoteMessage('')
    try {
      await save({ notes, note: '' })
      setNoteMessage('Note saved.')
    } catch {
      setNoteMessage('Could not save this note. See the error above.')
    }
  }

  async function saveNewNote(noteId, text) {
    if (!text.trim() || !dailyRecord) {
      setNewNoteDrafts((current) => current.filter((note) => note.id !== noteId))
      return
    }
    const notes = [
      ...getDailyNotes(dailyRecord).filter((note) => note.text.trim()),
      { id: noteId, text: text.trim(), createdAt: new Date().toISOString() },
    ]
    setNoteMessage('')
    try {
      await save({ notes, note: '' })
      setNewNoteDrafts((current) => current.filter((note) => note.id !== noteId))
      setNoteMessage('Note saved.')
    } catch {
      setNoteMessage('Could not save this note. See the error above.')
    }
  }

  async function saveCheckIn() {
    setDailyMessage('')
    try {
      await checkIn()
      setDailyMessage('Daily check-in saved.')
    } catch {
      setDailyMessage('Could not save the check-in. See the error above.')
    }
  }

  async function addExtraTask(event) {
    event.preventDefault()
    if (!dailyRecord || !extraTaskName.trim()) return

    const activity = {
      id: `one-off-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`,
      name: extraTaskName.trim(),
      category: 'Other',
      duration: Number(extraTaskDuration),
      completed: true,
      isOneOff: true,
      isBonus: extraTaskBonus,
    }
    const activities = [...(dailyRecord.activities ?? []), activity]
    const stats = getDailyStats(activities)
    setDailyMessage('')
    setSavingExtraTask(true)
    try {
      await save({ activities, stats, status: getDailyStatus(dailyRecord.isRestDay, stats) })
      setAddTaskOpen(false)
      setExtraTaskName('')
      setExtraTaskDuration('30')
      setExtraTaskBonus(false)
      setDailyMessage(extraTaskBonus ? 'Bonus work logged as completed.' : 'Extra task logged as completed.')
    } catch {
      setDailyMessage('Could not save the extra task. See the error above.')
    } finally {
      setSavingExtraTask(false)
    }
  }

  return (
    <div className="today-page">
      <section className="today-carousel" aria-label="Today's progress">
        <div className="carousel-copy">
          <div className="today-date">
            <span className="today-date-dot" />
            {dateLabel}
          </div>
          <h1>{slide.title}</h1>
          <p>{slide.subtitle}</p>
          <div className="progress-row">
            <div
              className="progress-track"
              role="progressbar"
              aria-valuemin="0"
              aria-valuemax="100"
              aria-valuenow={slide.progress}
              aria-label="Today's activity progress"
            >
              <div className="progress-fill" style={{ width: `${slide.progress}%` }} />
            </div>
            <strong>{slide.progress}%</strong>
          </div>
        </div>

        <div className="chart" aria-hidden="true">
          <svg viewBox="0 0 560 185" preserveAspectRatio="none">
            <defs>
              <pattern id="today-grid" width="28" height="28" patternUnits="userSpaceOnUse">
                <path d="M28 0H0V28" fill="none" stroke="#aebcae" strokeWidth="0.7" />
              </pattern>
            </defs>
            <rect width="560" height="185" fill="url(#today-grid)" />
            <path
              d="M0 150 L70 150 L118 150 L118 150 L168 150 L168 150 L220 150 L220 150 L274 150 L274 150 L326 150 L326 150 L378 150 L378 150 L430 150 L430 150 L482 150 L482 150 L560 150"
              fill="none"
              stroke="#dce6dc"
              strokeWidth="2"
            />
            <path
              d="M0 184 C28 184,45 184,64 184 C86 184,94 184,112 184 C132 184,136 165,154 165 C176 165,188 165,208 165 C230 165,234 165,252 165 C274 165,278 128,300 128 C322 128,334 128,352 128 C374 128,378 128,398 128 C418 128,424 91,446 91 C468 91,480 91,498 91 C520 91,524 54,546 54 C554 54,558 54,560 54"
              fill="none"
              stroke="#8eb99f"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <g fill="#76a58c" stroke="#edf5ed" strokeWidth="2">
              <circle cx="154" cy="165" r="5" />
              <circle cx="300" cy="128" r="5" />
              <circle cx="446" cy="91" r="5" />
              <circle cx="560" cy="54" r="6" />
            </g>
          </svg>
        </div>

        <div className="carousel-dots" aria-label="Choose progress slide">
          {slides.map((_, index) => (
            <button
              key={index}
              type="button"
              className={index === activeSlide ? 'carousel-dot active' : 'carousel-dot'}
              onClick={() => setActiveSlide(index)}
              aria-label={`Show slide ${index + 1}`}
              aria-current={index === activeSlide ? 'true' : undefined}
            />
          ))}
        </div>
      </section>

      {addTaskOpen && (
        <div
          className="extra-task-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !savingExtraTask) setAddTaskOpen(false)
          }}
        >
          <section className="extra-task-dialog" role="dialog" aria-modal="true" aria-labelledby="extra-task-title">
            <div className="extra-task-heading">
              <div>
                <h2 id="extra-task-title">Log an extra task</h2>
                <p>This task is saved for today only.</p>
              </div>
              <button
                type="button"
                aria-label="Close add task dialog"
                disabled={savingExtraTask}
                onClick={() => setAddTaskOpen(false)}
              >
                <X size={17} />
              </button>
            </div>
            <form className="extra-task-form" onSubmit={addExtraTask}>
              <label>
                <span>Task</span>
                <input
                  autoFocus
                  required
                  maxLength="100"
                  value={extraTaskName}
                  onChange={(event) => setExtraTaskName(event.target.value)}
                  placeholder="What did you do?"
                />
              </label>
              <label>
                <span>Duration (minutes)</span>
                <input
                  type="number"
                  min="1"
                  max="1440"
                  required
                  value={extraTaskDuration}
                  onChange={(event) => setExtraTaskDuration(event.target.value)}
                />
              </label>
              <label className="bonus-task-toggle">
                <input
                  type="checkbox"
                  checked={extraTaskBonus}
                  onChange={(event) => setExtraTaskBonus(event.target.checked)}
                />
                <span>
                  <strong>Bonus work</strong>
                  <small>Completed bonus work does not change regular progress.</small>
                </span>
              </label>
              <div className="extra-task-actions">
                <button type="button" disabled={savingExtraTask} onClick={() => setAddTaskOpen(false)}>
                  Cancel
                </button>
                <button type="submit" disabled={savingExtraTask}>
                  <Check size={14} /> {savingExtraTask ? 'Saving…' : 'Log as completed'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      <div className="today-dashboard">
        <section className="today-card plan-card">
          <div className="card-heading">
            <div>
              <h2><Check size={14} /> Today's Plan</h2>
              <p>{dailyRecord?.templateId
                ? `${dailyStats.planned} planned ${dailyStats.planned === 1 ? 'activity' : 'activities'}${isRestDay ? ' · Rest day' : ''}`
                : 'No active weekly template'}</p>
            </div>
            <div className="plan-heading-actions">
              <button
                type="button"
                className={`rest-day-button ${isRestDay ? 'is-rest' : ''}`}
                aria-pressed={isRestDay}
                disabled={recordLoading}
                onClick={toggleRestDay}
              >
                <Moon size={13} />
                {isRestDay ? 'Rest day marked' : 'Mark rest day'}
              </button>
              <button
                type="button"
                className="add-task-button"
                disabled={recordLoading}
                onClick={() => setAddTaskOpen(true)}
              >
                <Plus size={13} /> Add task
              </button>
              <Link to="/templates" className="edit-plan-link"><Pencil size={12} /> Edit plan</Link>
            </div>
          </div>

          <div className="activity-list">
            {templatesError || dateError ? (
              <p className="today-plan-empty" role="alert">{templatesError || dateError}</p>
            ) : recordLoading ? (
              <p className="today-plan-empty">{planDescription}</p>
            ) : plannedActivities.length === 0 && !dailyRecord.templateId ? (
              <p className="today-plan-empty">
                No weekly template is active. <Link to="/templates">Choose and apply a template</Link>.
              </p>
            ) : plannedActivities.length === 0 && isRestDay ? (
              <p className="today-plan-empty">Today is a rest day in <strong>{activeTemplate?.name ?? 'your weekly template'}</strong>.</p>
            ) : plannedActivities.length === 0 ? (
              <p className="today-plan-empty">No enabled activities are planned for today.</p>
            ) : (
              plannedActivities.map((activity, index) => {
                const activityName = activity.name.toLowerCase()
                const activityCategory = (activity.category ?? '').toLowerCase()
                const ActivityIcon = activityName.includes('gym') || activityCategory === 'fitness'
                  ? Dumbbell
                  : activityCategory === 'dsa'
                    ? Monitor
                    : Grid2X2
                return (
                  <article
                    className={`activity-row ${activity.completed ? 'completed' : ''} ${activity.isBonus ? 'bonus-activity' : ''}`}
                    key={activity.id ?? `${activity.name}-${index}`}
                  >
                    <button
                      type="button"
                      className={activity.completed ? 'activity-check' : 'activity-empty'}
                      aria-label={`${activity.completed ? 'Mark incomplete' : 'Mark complete'}: ${activity.name}`}
                      aria-pressed={activity.completed}
                      disabled={recordLoading}
                      onClick={() => toggleActivity(activity.id)}
                    >
                      {activity.completed && <Check size={13} />}
                    </button>
                    <span className="activity-icon"><ActivityIcon size={14} /></span>
                    <div className="activity-name">
                      <strong>{activity.name}</strong>
                      {(activity.category || activity.isOneOff) && (
                        <small>
                          {activity.isBonus ? 'Bonus work' : activity.isOneOff ? 'One-time task' : activity.category}
                        </small>
                      )}
                    </div>
                    <div className="activity-meta">
                      <span><Clock3 size={12} /> {activity.duration} min</span>
                      <em className={activity.isBonus ? 'bonus-complete' : activity.completed ? 'completed' : 'planned'}>
                        {activity.isBonus ? 'Bonus done' : activity.completed ? 'Completed' : 'Planned'}
                      </em>
                    </div>
                    {(activity.subtasks?.length > 0 || subtaskDraft.activityId === activity.id) && (
                      <div className="today-subtasks">
                        {activity.subtasks?.map((subtask) => (
                          <label className={subtask.completed ? 'is-complete' : ''} key={subtask.id}>
                            <input
                              type="checkbox"
                              checked={Boolean(subtask.completed)}
                              onChange={() => toggleSubtask(activity.id, subtask.id)}
                            />
                            <span><Check size={10} /></span>
                            {subtask.title}
                          </label>
                        ))}
                        {subtaskDraft.activityId === activity.id && (
                          <div className="today-subtask-entry">
                            <input
                              autoFocus
                              value={subtaskDraft.title}
                              placeholder="Subtask name"
                              onChange={(event) => setSubtaskDraft((current) => ({ ...current, title: event.target.value }))}
                              onKeyDown={(event) => {
                                if (event.key === 'Enter') {
                                  event.preventDefault()
                                  addSubtask(activity.id)
                                }
                              }}
                            />
                            <button type="button" onClick={() => addSubtask(activity.id)}>Add</button>
                          </div>
                        )}
                      </div>
                    )}
                    {subtaskDraft.activityId !== activity.id && (
                      <button
                        type="button"
                        className="today-add-subtask"
                        onClick={() => setSubtaskDraft({ activityId: activity.id, title: '' })}
                      >
                        <Plus size={11} /> Add subtask
                      </button>
                    )}
                  </article>
                )
              })
            )}
          </div>

          {(dailyMessage || dateError) && (
            <p className="daily-record-message" role={dateError ? 'alert' : 'status'}>
              {dateError || dailyMessage}
            </p>
          )}
          <div className="plan-footer">
            <span>A quick moment to log your progress.</span>
            <button type="button" className="checkin-button" disabled={recordLoading} onClick={saveCheckIn}>
              <Check size={13} /> {dailyRecord?.checkedInAt ? 'Checked in' : 'Daily Check-in'} <ArrowRight size={14} />
            </button>
          </div>
        </section>

        <aside className="today-side">
          <section className="today-card week-card">
            <div className="week-heading">
              <div><h2><CalendarDays size={14} /> This Week</h2><p>{weekLabel}</p></div>
              <Link to="/weekly-tracker" aria-label="Open weekly tracker" title="Open weekly tracker">
                <ArrowRight size={15} />
              </Link>
            </div>
            <div className="week-days">
              {weekDays.map((day) => {
                const planned = day.activities.length
                const completed = day.activities.filter((activity) => activity.completed).length
                const bonusDone = day.activities.some((activity) => activity.isBonus && activity.completed)
                const dotClass = [day.isToday ? 'today' : '', day.isRestDay ? 'rest-day' : '', bonusDone ? 'bonus-day' : '', completed > 0 ? 'has-progress' : '']
                  .filter(Boolean)
                  .join(' ')
                const dotStyle = completed > 0
                  ? { '--day-progress-opacity': Math.min(1, 0.3 + completed * 0.17) }
                  : undefined
                return (
                  <div key={day.date} className={`week-day ${day.isToday ? 'active' : ''}`}>
                    <span>{day.label}</span>
                    <i
                      className={dotClass}
                      style={dotStyle}
                      title={`${day.label}: ${completed} of ${planned} tasks done`}
                    />
                  </div>
                )
              })}
            </div>
            <div className="week-progress">
              <span>{weeklyStats.completedActivities} of {weeklyStats.plannedActivities} completed</span>
              <strong>{weeklyStats.completionPercentage}%</strong>
            </div>
            <div className="week-track"><i style={{ width: `${weeklyStats.completionPercentage}%` }} /></div>
            {weekError && <p className="week-sync-error" role="alert">Weekly data could not be loaded: {weekError}</p>}
          </section>

          <section className="today-card note-card">
            <div className="daily-notes-heading">
              <div>
                <h2><Pencil size={13} /> Daily Notes</h2>
                <p>What did you do today? <span>(Optional)</span></p>
              </div>
              <button type="button" disabled={recordLoading} onClick={addNoteDraft}>
                <Plus size={12} /> Add note
              </button>
            </div>
            <div className="daily-notes-list">
              {dailyNotes.map((note, index) => (
                <textarea
                  key={note.id}
                  rows="2"
                  value={note.text}
                  aria-label={`Daily note ${index + 1}`}
                  placeholder="Write a note about today…"
                  disabled={recordLoading}
                  onChange={(event) => updateSavedNote(note.id, event.target.value)}
                  onBlur={(event) => saveNote(note.id, event.target.value)}
                />
              ))}
              {newNoteDrafts.map((note, index) => (
                <textarea
                  key={note.id}
                  autoFocus={index === newNoteDrafts.length - 1}
                  rows="2"
                  value={note.text}
                  aria-label={`New daily note ${index + 1}`}
                  placeholder="Write another note…"
                  disabled={recordLoading}
                  onChange={(event) => updateNoteDraft(note.id, event.target.value)}
                  onBlur={(event) => saveNewNote(note.id, event.target.value)}
                />
              ))}
              {!dailyNotes.length && !newNoteDrafts.length && (
                <p className="daily-notes-empty">Add a note to keep a separate record of today.</p>
              )}
            </div>
            {noteMessage && <p className="daily-note-status" role="status">{noteMessage}</p>}
          </section>
        </aside>
      </div>

      <section className="today-card overview-card">
        <div className="overview-heading">
          <div><h2><Grid2X2 size={14} /> Activity Overview</h2><p>A year of showing up, one day at a time.</p></div>
          <Link to="/activity">View activity <ArrowRight size={13} /></Link>
        </div>
        {overviewError ? (
          <p className="activity-overview-message" role="alert">{overviewError}</p>
        ) : overviewLoading ? (
          <p className="activity-overview-message" role="status">Loading activity overview…</p>
        ) : (
          <div className="activity-overview-graph" role="group" aria-label={`Yearly activity overview for ${activityYear}`}>
            <ContributionGraph
              days={overviewDays}
              weekCount={overviewDays.length / 7}
              monthMarkers={overviewMonthMarkers}
              firstDayOfWeek={preferences.firstDayOfWeek}
              mode="year"
              periodTitle={String(activityYear)}
              overview
              showLegend={false}
            />
          </div>
        )}
      </section>
    </div>
  )
}
