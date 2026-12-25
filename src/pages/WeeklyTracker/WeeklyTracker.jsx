// Purpose: Displays the weekly plan, saved daily notes, progress summary, and review.
import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  ArrowRight,
  BarChart3,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  Moon,
  Pencil,
  X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import useAppPreferences from '../../hooks/preferences'
import useTemplates from '../../hooks/template'
import useWeek from '../../hooks/week'
import { getWeekStart, getWeekdayNames, WEEKDAY_NAMES } from '../../utils/week'
import './WeeklyTracker.css'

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

function getWeekdayId(date) {
  return WEEKDAY_NAMES[(date.getDay() + 6) % 7].toLowerCase()
}

function createDateRecord(dateKey, templateId, dayPlan, firstDayOfWeek) {
  const date = parseDateKey(dateKey)
  const isRestDay = Boolean(dayPlan?.restDay)
  const activities = isRestDay
    ? []
    : (dayPlan?.activities ?? [])
      .filter((activity) => activity.enabled)
      .map((activity, index) => ({
        id: activity.id ?? `${dateKey}-${index}`,
        name: activity.title,
        category: activity.category ?? '',
        duration: activity.durationMinutes,
        completed: false,
      }))
  return {
    date: dateKey,
    weekId: getWeekStart(date, firstDayOfWeek),
    dayOfWeek: getWeekdayId(date),
    templateId: templateId ?? null,
    status: isRestDay ? 'rest_day' : 'planned',
    isRestDay,
    activities,
    stats: { planned: activities.length, completed: 0, percentage: 0 },
    note: '',
    notes: [],
    checkedInAt: null,
  }
}

function getRecordNotes(record) {
  if (Array.isArray(record.notes)) {
    const notes = record.notes
      .filter((note) => note && typeof note.text === 'string' && note.text.trim())
      .map((note, index) => ({ ...note, id: note.id ?? `saved-note-${index}` }))
    if (notes.length) return notes
  }
  return typeof record.note === 'string' && record.note.trim()
    ? [{ id: 'legacy-note', text: record.note }]
    : []
}

function getWeekStats(days) {
  const plannedActivities = days.reduce(
    (sum, day) => sum + day.activities.filter((activity) => !activity.isBonus).length,
    0,
  )
  const completedActivities = days.reduce(
    (sum, day) => sum + day.activities.filter((activity) => !activity.isBonus && activity.completed).length,
    0,
  )
  const activeDays = days.filter((day) => day.activities.some((activity) => !activity.isBonus)).length
  const checkedInDays = days.filter((day) => day.checkedIn).length
  const restDays = days.filter((day) => day.isRestDay).length
  return {
    plannedActivities,
    completedActivities,
    completionPercentage: plannedActivities > 0
      ? Math.round((completedActivities / plannedActivities) * 100)
      : 0,
    activeDays,
    checkedInDays,
    restDays,
  }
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

export default function WeeklyTracker() {
  const { preferences } = useAppPreferences()
  const dayNames = useMemo(() => getWeekdayNames(preferences.firstDayOfWeek), [preferences.firstDayOfWeek])
  const [today] = useState(() => new Date())
  const [weekOffset, setWeekOffset] = useState(0)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [reviewDraft, setReviewDraft] = useState(null)
  const [savingReview, setSavingReview] = useState(false)
  const [actionMessage, setActionMessage] = useState('')
  const {
    templates,
    activeTemplateId,
    activeTemplateLoading,
    loading: templatesLoading,
    error: templatesError,
  } = useTemplates()
  const todayKey = formatDateKey(today)
  const todayWeekStart = getWeekStart(today, preferences.firstDayOfWeek)
  const weekStart = addDays(todayWeekStart, weekOffset * 7)
  const weekEnd = addDays(weekStart, 6)
  const {
    weekRecord,
    dateRecords,
    loading: weekLoading,
    error: weekError,
    syncWeekStats,
    saveReview,
    saveDayActivities,
    saveDayRest,
  } = useWeek(weekStart, weekEnd)
  const weekTemplateId = weekRecord?.templateId ?? activeTemplateId
  const weekTemplate = templates.find((template) => template.id === weekTemplateId)
  const days = useMemo(() => {
    const dateRecordsByKey = new Map(dateRecords.map((record) => [record.date, record]))
    return Array.from({ length: 7 }, (_, index) => {
      const dateKey = addDays(weekStart, index)
      const date = parseDateKey(dateKey)
      const weekdayId = getWeekdayId(date)
      const savedRecord = dateRecordsByKey.get(dateKey)
      const templateDay = weekTemplate?.days?.[weekdayId]
      const fallbackRecord = createDateRecord(dateKey, weekTemplateId, templateDay, preferences.firstDayOfWeek)
      const record = savedRecord ?? fallbackRecord
      const activities = record.activities ?? []
      return {
        dateKey,
        date,
        dayName: dayNames[index],
        dayNumber: date.getDate(),
        isToday: dateKey === todayKey,
        isFuture: dateKey > todayKey,
        isRestDay: Boolean(record.isRestDay),
        checkedIn: Boolean(record.checkedInAt),
        activities,
        notes: getRecordNotes(record),
        initialRecord: fallbackRecord,
      }
    })
  }, [dateRecords, dayNames, preferences.firstDayOfWeek, todayKey, weekStart, weekTemplate, weekTemplateId])
  const weekStats = useMemo(() => getWeekStats(days), [days])
  const weekLabel = getWeekLabel(weekStart, weekEnd)

  useEffect(() => {
    if (templatesLoading || activeTemplateLoading || templatesError || weekLoading || weekError) return
    syncWeekStats(weekTemplateId, weekStats)
  }, [
    activeTemplateLoading,
    syncWeekStats,
    templatesError,
    templatesLoading,
    weekError,
    weekLoading,
    weekTemplateId,
    weekStats,
  ])

  function navigateWeek(offset) {
    setWeekOffset((current) => current + offset)
    setActionMessage('')
  }

  function goToCurrentWeek() {
    setWeekOffset(0)
    setActionMessage('')
  }

  function openReview() {
    const review = weekRecord?.review ?? {}
    setReviewDraft({
      whatWorked: review.whatWorked ?? '',
      whatSlowedMeDown: review.whatSlowedMeDown ?? '',
      improvements: review.improvements ?? '',
    })
    setReviewOpen(true)
  }

  async function handleSaveReview(event) {
    event.preventDefault()
    setSavingReview(true)
    setActionMessage('')
    try {
      await saveReview(reviewDraft)
      setReviewOpen(false)
      setActionMessage('Weekly review saved.')
    } catch {
      setActionMessage('Could not save the weekly review. See the error above.')
    } finally {
      setSavingReview(false)
    }
  }

  async function toggleActivity(day, activityId) {
    const activities = day.activities.map((activity) => {
      if (activity.id !== activityId) return activity
      const completed = !activity.completed
      return {
        ...activity,
        completed,
        subtasks: (activity.subtasks ?? []).map((subtask) => ({ ...subtask, completed })),
      }
    })
    setActionMessage('')
    try {
      await saveDayActivities(day.dateKey, day.initialRecord, activities)
    } catch {
      setActionMessage(`Could not save ${day.dayName}'s progress. See the error above.`)
    }
  }

  async function toggleSubtask(day, activityId, subtaskId) {
    const activities = day.activities.map((activity) => {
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
    setActionMessage('')
    try {
      await saveDayActivities(day.dateKey, day.initialRecord, activities)
    } catch {
      setActionMessage(`Could not save ${day.dayName}'s subtasks. See the error above.`)
    }
  }

  async function toggleRestDay(day) {
    setActionMessage('')
    try {
      await saveDayRest(day.dateKey, day.initialRecord, !day.isRestDay)
    } catch {
      setActionMessage(`Could not update ${day.dayName}'s rest day. See the error above.`)
    }
  }

  const stats = weekStats

  return (
    <div className="weekly-tracker-page">
      <div className="weekly-title-row">
        <div>
          <div className="eyebrow">WEEKLY TRACKER</div>
          <h1>Your Week</h1>
          <p>Make a plan that fits your life. Adjust any day as you go.</p>
        </div>
        <button
          type="button"
          className="weekly-review-button"
          onClick={openReview}
          disabled={weekLoading || !weekRecord}
        >
          <FileText size={14} /> Weekly review
        </button>
      </div>

      {(templatesError || weekError || actionMessage) && (
        <div className={templatesError || weekError ? 'weekly-alert' : 'weekly-message'} role={templatesError || weekError ? 'alert' : 'status'}>
          {templatesError || weekError || actionMessage}
        </div>
      )}

      <section className="week-navigation">
        <button type="button" aria-label="Previous week" onClick={() => navigateWeek(-1)}>
          <ChevronLeft size={17} />
        </button>
        <strong>{weekLabel}</strong>
        <button type="button" aria-label="Next week" onClick={() => navigateWeek(1)}>
          <ChevronRight size={17} />
        </button>
        <button
          type="button"
          className="current-week-button"
          onClick={goToCurrentWeek}
          disabled={weekStart === todayWeekStart}
        >
          Go to current week
        </button>
      </section>

      {weekLoading || templatesLoading || activeTemplateLoading ? (
        <div className="weekly-loading">Loading this week's activity…</div>
      ) : (
        <>
          <section className="weekly-stat-grid" aria-label="Weekly statistics">
            <article className="weekly-stat-card">
              <div><CalendarDays size={14} /> Planned activities</div>
              <strong>{stats.plannedActivities}</strong>
            </article>
            <article className="weekly-stat-card">
              <div><Check size={14} /> Completed activities</div>
              <strong>{stats.completedActivities}</strong>
            </article>
            <article className="weekly-stat-card">
              <div><BarChart3 size={14} /> Weekly completion</div>
              <strong>{stats.completionPercentage}%</strong>
            </article>
            <article className="weekly-stat-card">
              <div><Activity size={14} /> Active days</div>
              <strong>{stats.activeDays}/7</strong>
            </article>
          </section>

          <section className="weekly-progress-card">
            <span>Weekly progress</span>
            <div
              className="weekly-progress-track"
              role="progressbar"
              aria-valuemin="0"
              aria-valuemax="100"
              aria-valuenow={stats.completionPercentage}
              aria-label="Weekly activity completion"
            >
              <i style={{ width: `${stats.completionPercentage}%` }} />
            </div>
            <strong>{stats.completionPercentage}%</strong>
          </section>

          <section className="week-days-grid" aria-label={`Activities for ${weekLabel}`}>
            {days.map((day) => {
              const regularActivities = day.activities.filter((activity) => !activity.isBonus)
              const bonusActivities = day.activities.filter((activity) => activity.isBonus)
              const completed = regularActivities.filter((activity) => activity.completed).length
              const planned = regularActivities.length
              const dayProgress = planned > 0 ? Math.round((completed / planned) * 100) : 0
              const dayStatus = day.isToday
                ? 'Today'
                : day.isRestDay
                  ? 'Rest day'
                  : day.isFuture
                    ? 'Upcoming'
                    : planned
                      ? `${completed}/${planned} completed`
                      : 'No activities'
              return (
                <article
                  className={`week-day-card ${day.isToday ? 'current-day' : ''} ${day.isRestDay ? 'rest-day-card' : ''}`}
                  key={day.dateKey}
                >
                  <div className="week-day-card-heading">
                    <strong>{day.dayName.slice(0, 3)} <span>{day.dayNumber}</span></strong>
                    <Link to="/templates" aria-label="Edit weekly template" title="Edit weekly template">
                      <Pencil size={13} />
                    </Link>
                  </div>
                  <div className="week-day-status">{dayStatus}</div>
                  <button
                    type="button"
                    className={`week-rest-toggle ${day.isRestDay ? 'is-rest' : ''}`}
                    aria-pressed={day.isRestDay}
                    onClick={() => toggleRestDay(day)}
                  >
                    <Moon size={12} />
                    {day.isRestDay ? 'Rest day marked' : 'Mark as rest day'}
                  </button>
                  <div className="week-day-activities">
                    {day.isRestDay ? (
                      <p className="week-rest-label">Rest day</p>
                    ) : day.activities.length ? (
                      day.activities.map((activity) => (
                        <div className="week-activity-block" key={activity.id}>
                          <label className={`week-activity ${activity.completed ? 'is-complete' : ''} ${activity.isBonus ? 'is-bonus' : ''}`}>
                            <input
                              type="checkbox"
                              checked={Boolean(activity.completed)}
                              aria-label={`${activity.completed ? 'Mark incomplete' : 'Mark complete'}: ${activity.name}`}
                              onChange={() => toggleActivity(day, activity.id)}
                            />
                            <span className="week-activity-check"><Check size={12} /></span>
                            <span className="week-activity-name">{activity.name}</span>
                          </label>
                          {activity.subtasks?.length > 0 && (
                            <div className="week-subtasks">
                              {activity.subtasks.map((subtask) => (
                                <label className={subtask.completed ? 'is-complete' : ''} key={subtask.id}>
                                  <input
                                    type="checkbox"
                                    checked={Boolean(subtask.completed)}
                                    onChange={() => toggleSubtask(day, activity.id, subtask.id)}
                                  />
                                  <span><Check size={9} /></span>
                                  {subtask.title}
                                </label>
                              ))}
                            </div>
                          )}
                        </div>
                      ))
                    ) : weekTemplate ? (
                      <p className="week-no-activities">No activities planned</p>
                    ) : (
                      <p className="week-no-activities"><Link to="/templates">Apply a template</Link></p>
                    )}
                    {bonusActivities.map((activity) => (
                      <div className="week-bonus-activity" key={activity.id}>
                        <span className="week-bonus-mark">{activity.completed ? '✓' : '+'}</span>
                        <span>{activity.name}</span>
                        <small>Bonus work</small>
                      </div>
                    ))}
                  </div>
                  {day.notes.map((note) => (
                    <p className="week-day-note" key={note.id} title={note.text}>
                      <FileText size={11} />
                      <span>{note.text}</span>
                    </p>
                  ))}
                  <div className="week-day-progress"><i style={{ width: `${dayProgress}%` }} /></div>
                </article>
              )
            })}
          </section>

          <p className="weekly-review-hint">
            Review day: {preferences.weeklyReviewDay.charAt(0).toUpperCase() + preferences.weeklyReviewDay.slice(1)}. A moment to reflect, not a performance score.
          </p>
        </>
      )}

      {reviewOpen && reviewDraft && (
        <div className="weekly-modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setReviewOpen(false)
        }}>
          <section className="weekly-review-modal" role="dialog" aria-modal="true" aria-labelledby="weekly-review-title">
            <div className="weekly-modal-heading">
              <div>
                <h2 id="weekly-review-title">Your week in review</h2>
                <p>{weekLabel}</p>
              </div>
              <button type="button" aria-label="Close weekly review" onClick={() => setReviewOpen(false)}>
                <X size={17} />
              </button>
            </div>
            <div className="weekly-review-summary">
              <strong>{stats.completedActivities} of {stats.plannedActivities} activities completed</strong>
              <span>{stats.completionPercentage}% completion · {stats.activeDays} active days</span>
              <span>
                {stats.checkedInDays} check-in {stats.checkedInDays === 1 ? 'day' : 'days'} ·{' '}
                {stats.restDays} rest {stats.restDays === 1 ? 'day' : 'days'}
              </span>
              <div className="review-week-dots">
                {days.map((day) => (
                  <i
                    key={day.dateKey}
                    className={day.activities.some((activity) => activity.completed) ? 'has-progress' : ''}
                    title={day.dayName}
                  />
                ))}
              </div>
            </div>
            <form onSubmit={handleSaveReview}>
              <label>
                <span>▾ What worked well this week?</span>
                <textarea
                  value={reviewDraft.whatWorked}
                  onChange={(event) => setReviewDraft((current) => ({ ...current, whatWorked: event.target.value }))}
                  rows="2"
                />
              </label>
              <label>
                <span>▾ What slowed you down?</span>
                <textarea
                  value={reviewDraft.whatSlowedMeDown}
                  onChange={(event) => setReviewDraft((current) => ({ ...current, whatSlowedMeDown: event.target.value }))}
                  rows="2"
                />
              </label>
              <label>
                <span>▾ What should you improve next week?</span>
                <textarea
                  value={reviewDraft.improvements}
                  onChange={(event) => setReviewDraft((current) => ({ ...current, improvements: event.target.value }))}
                  rows="2"
                />
              </label>
              <div className="weekly-modal-actions">
                <button type="submit" className="weekly-review-button" disabled={savingReview}>
                  <Check size={14} /> Save weekly review
                </button>
                <button type="button" className="weekly-skip-button" onClick={() => setReviewOpen(false)}>
                  Skip reflection
                </button>
              </div>
              <button
                type="button"
                className="weekly-plan-next-button"
                onClick={() => {
                  setReviewOpen(false)
                  navigateWeek(1)
                }}
              >
                Plan next week <ArrowRight size={14} />
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  )
}
