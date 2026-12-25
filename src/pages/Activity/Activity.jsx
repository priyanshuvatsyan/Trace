// Purpose: Visualizes saved daily activity as streaks, a contribution graph, and weekly completion.
import { useMemo, useState } from 'react'
import { BarChart3, CalendarDays, ChevronLeft, ChevronRight, Flame, History, Trophy } from 'lucide-react'
import { Link } from 'react-router-dom'
import ContributionGraph, { ContributionLegend } from '../../components/ContributionGraph/ContributionGraph'
import { getContributionLevel } from '../../components/ContributionGraph/contribution'
import useActivityRecords from '../../hooks/activity'
import useAppPreferences from '../../hooks/preferences'
import useTemplates from '../../hooks/template'
import { getWeekStart, getWeekdayIndex, getWeekdayNames, WEEKDAY_NAMES } from '../../utils/week'
import './Activity.css'

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]
const VIEW_MODES = ['year', 'month', 'week']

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

function getPeriodRange(mode, year, month, weekStart) {
  if (mode === 'month') {
    const startDate = formatDateKey(new Date(year, month, 1))
    const endDate = formatDateKey(new Date(year, month + 1, 0))
    return { startDate, endDate }
  }
  if (mode === 'week') {
    return { startDate: weekStart, endDate: addDays(weekStart, 6) }
  }
  return { startDate: `${year}-01-01`, endDate: `${year}-12-31` }
}

function formatDateLabel(dateKey, options = { month: 'short', day: 'numeric' }) {
  return new Intl.DateTimeFormat('en-US', options).format(parseDateKey(dateKey))
}

function getWeekLabel(startDate) {
  const endDate = addDays(startDate, 6)
  return `${formatDateLabel(startDate)} – ${formatDateLabel(endDate, { month: 'short', day: 'numeric', year: 'numeric' })}`
}

function getRecordProgress(record) {
  const activities = Array.isArray(record.activities) ? record.activities : []
  const regularActivities = activities.filter((activity) => !activity.isBonus)
  const planned = regularActivities.length || (activities.length ? 0 : Number(record.stats?.planned ?? 0))
  const completed = activities.length
    ? regularActivities.filter((activity) => activity.completed).length
    : Number(record.stats?.completed ?? 0)
  const bonusDone = activities.filter((activity) => activity.isBonus && activity.completed).length
  return {
    planned,
    completed,
    percentage: planned > 0 ? Math.round((completed / planned) * 100) : 0,
    isActive: completed > 0 || bonusDone > 0 || Boolean(record.checkedInAt),
    isRestDay: Boolean(record.isRestDay),
    bonusDone,
  }
}

function getTemplateProgress(dateKey, template) {
  if (!template) return null
  const date = parseDateKey(dateKey)
  const weekdayId = WEEKDAY_NAMES[(date.getDay() + 6) % 7].toLowerCase()
  const dayPlan = template.days?.[weekdayId]
  const isRestDay = Boolean(dayPlan?.restDay)
  const planned = isRestDay ? 0 : (dayPlan?.activities ?? []).filter((activity) => activity.enabled).length
  return { planned, completed: 0, percentage: 0, isActive: false, isRestDay }
}

function getBestStreak(activeDates) {
  const sortedDates = [...activeDates].sort()
  let best = 0
  let current = 0
  let previousDate = ''
  sortedDates.forEach((dateKey) => {
    current = previousDate && dayDifference(previousDate, dateKey) === 1 ? current + 1 : 1
    best = Math.max(best, current)
    previousDate = dateKey
  })
  return best
}

function getCurrentStreak(activeDateSet, referenceDate) {
  let dateKey = referenceDate
  if (!activeDateSet.has(dateKey)) dateKey = addDays(dateKey, -1)
  let streak = 0
  while (activeDateSet.has(dateKey)) {
    streak += 1
    dateKey = addDays(dateKey, -1)
  }
  return streak
}

function StatCard({ icon: Icon, label, value }) {
  return (
    <article className="activity-stat-card">
      <div><Icon size={14} /><span>{label}</span></div>
      <strong>{value}</strong>
    </article>
  )
}

export default function Activity() {
  const { preferences } = useAppPreferences()
  const [today] = useState(() => new Date())
  const weekdayNames = getWeekdayNames(preferences.firstDayOfWeek)
  const todayKey = formatDateKey(today)
  const currentYear = today.getFullYear()
  const [mode, setMode] = useState('year')
  const [selectedYear, setSelectedYear] = useState(currentYear)
  const [selectedMonth, setSelectedMonth] = useState(today.getMonth())
  const [weekOffset, setWeekOffset] = useState(0)
  const currentWeekStart = getWeekStart(today, preferences.firstDayOfWeek)
  const selectedWeekStart = addDays(currentWeekStart, weekOffset * 7)
  const period = getPeriodRange(mode, selectedYear, selectedMonth, selectedWeekStart)
  const comparisonEnd = period.endDate > todayKey ? todayKey : period.endDate
  const chartAnchor = comparisonEnd < period.startDate ? period.startDate : comparisonEnd
  const chartLastWeekStart = getWeekStart(parseDateKey(chartAnchor), preferences.firstDayOfWeek)
  const chartStart = addDays(chartLastWeekStart, -63)
  const chartEnd = addDays(chartLastWeekStart, 6)
  const queryStart = [period.startDate, chartStart, `${selectedYear}-01-01`].sort()[0]
  const queryEnd = [period.endDate, chartEnd].sort().slice(-1)[0]
  const {
    templates,
    activeTemplateId,
    activeTemplateLoading,
    loading: templatesLoading,
    error: templatesError,
  } = useTemplates()
  const activeTemplate = templates.find((template) => template.id === activeTemplateId)
  const {
    records,
    loading: recordsLoading,
    error: recordsError,
  } = useActivityRecords(queryStart, queryEnd)
  const loading = recordsLoading || templatesLoading || activeTemplateLoading
  const error = recordsError || templatesError
  const recordsByDate = useMemo(() => new Map(records.map((record) => [record.date, record])), [records])
  const periodRecords = records.filter(
    (record) => record.date >= period.startDate && record.date <= period.endDate && record.date <= todayKey,
  )
  const progressByDate = (() => {
    const progress = new Map(records.map((record) => [record.date, getRecordProgress(record)]))
    for (let day = 0; day < 7; day += 1) {
      const date = addDays(currentWeekStart, day)
      if (!progress.has(date)) {
        const templateProgress = getTemplateProgress(date, activeTemplate)
        if (templateProgress) progress.set(date, templateProgress)
      }
    }
    return progress
  })()
  const activeDates = periodRecords
    .filter((record) => getRecordProgress(record).isActive)
    .map((record) => record.date)
  const activeDateSet = new Set(records.filter((record) => getRecordProgress(record).isActive).map((record) => record.date))
  const referenceDate = period.endDate < todayKey ? period.endDate : todayKey
  const currentStreak = getCurrentStreak(activeDateSet, referenceDate)
  const bestStreak = getBestStreak(activeDates)
  const plannedDays = periodRecords
    .map((record) => getRecordProgress(record))
    .filter((progress) => progress.planned > 0)
  const averageCompletion = plannedDays.length
    ? Math.round(plannedDays.reduce((sum, progress) => sum + progress.percentage, 0) / plannedDays.length)
    : 0
  const gridStart = mode === 'week'
    ? period.startDate
    : getWeekStart(parseDateKey(period.startDate), preferences.firstDayOfWeek)
  const gridEnd = mode === 'week'
    ? period.endDate
    : addDays(getWeekStart(parseDateKey(period.endDate), preferences.firstDayOfWeek), 6)
  const gridDays = (() => {
    const days = []
    const dayCount = dayDifference(gridStart, gridEnd) + 1
    for (let index = 0; index < dayCount; index += 1) {
      const date = addDays(gridStart, index)
      const progress = progressByDate.get(date) ?? { planned: 0, completed: 0, percentage: 0 }
      const isFuture = date > todayKey
      const inPeriod = date >= period.startDate && date <= period.endDate
      const record = recordsByDate.get(date)
      days.push({
        date,
        weekday: getWeekdayIndex(parseDateKey(date), preferences.firstDayOfWeek),
        week: Math.floor(index / 7),
        inPeriod,
        isFuture,
        isRestDay: progress.isRestDay ?? Boolean(record?.isRestDay),
        bonusDone: progress.bonusDone ?? 0,
        ...progress,
      })
    }
    return days
  })()
  const weekCount = mode === 'week' ? 1 : Math.ceil(gridDays.length / 7)
  const monthMarkers = mode === 'month'
    ? [{ name: MONTH_NAMES[selectedMonth].slice(0, 3), week: 0 }]
    : mode === 'year'
      ? MONTH_NAMES.map((name, monthIndex) => {
        const firstDay = formatDateKey(new Date(selectedYear, monthIndex, 1))
        return {
          name: name.slice(0, 3),
          week: Math.floor(dayDifference(gridStart, firstDay) / 7),
        }
      })
      : []
  const weeklyBars = Array.from({ length: 10 }, (_, index) => {
    const weekStart = addDays(chartLastWeekStart, (index - 9) * 7)
    let planned = 0
    let completed = 0
    for (let day = 0; day < 7; day += 1) {
      const progress = progressByDate.get(addDays(weekStart, day))
      if (!progress) continue
      planned += progress.planned
      completed += progress.completed
    }
    const percentage = planned > 0 ? Math.round((completed / planned) * 100) : 0
    return {
      weekStart,
      percentage,
      label: index === 0
        ? formatDateLabel(weekStart)
        : index === 9 && weekStart === currentWeekStart
          ? 'This week'
          : index === 9
            ? formatDateLabel(weekStart)
            : '',
      planned,
      completed,
    }
  })
  const yearOptions = Array.from({ length: Math.min(12, currentYear - 2015 + 1) }, (_, index) => currentYear - index)
  const periodTitle = mode === 'year'
    ? String(selectedYear)
    : mode === 'month'
      ? `${MONTH_NAMES[selectedMonth]} ${selectedYear}`
      : getWeekLabel(selectedWeekStart)

  function changeYear(event) {
    const year = Number(event.target.value)
    setSelectedYear(year)
    setSelectedMonth(year === currentYear ? today.getMonth() : 0)
    const targetWeekStart = getWeekStart(new Date(year, 0, 1), preferences.firstDayOfWeek)
    setWeekOffset(dayDifference(currentWeekStart, targetWeekStart) / 7)
  }

  function changeWeek(offset) {
    setWeekOffset((current) => current + offset)
  }

  function getCellDescription(day) {
    if (!day.inPeriod) return `${day.date}, outside the selected period`
    if (day.isFuture) return `${day.date}, future day`
    if (day.isRestDay) return `${day.date}, rest day`
    if (!recordsByDate.has(day.date)) return `${day.date}, no activity recorded`
    return `${day.date}: ${day.completed} of ${day.planned} activities completed`
  }

  return (
    <div className="activity-page">
      <header className="activity-page-heading">
        <div>
          <span className="activity-eyebrow">CONSISTENCY</span>
          <h1>Activity</h1>
          <p>See the quiet progress that adds up over time.</p>
        </div>
        <Link className="activity-history-link" to="/history">
          <History size={14} /> Activity history
        </Link>
      </header>

      {error && <div className="activity-error" role="alert">{error}</div>}

      <section className="activity-stat-grid" aria-label={`Activity statistics for ${periodTitle}`}>
        <StatCard icon={CalendarDays} label="Active days" value={activeDates.length} />
        <StatCard icon={Flame} label="Current streak" value={`${currentStreak} ${currentStreak === 1 ? 'day' : 'days'}`} />
        <StatCard icon={Trophy} label="Best streak" value={`${bestStreak} ${bestStreak === 1 ? 'day' : 'days'}`} />
        <StatCard icon={BarChart3} label="Average completion" value={`${averageCompletion}%`} />
      </section>

      <section className="activity-panel contribution-panel">
        <div className="activity-panel-heading">
          <div>
            <h2>Contribution graph</h2>
            <p>Color reflects the share of planned activities completed.</p>
          </div>
          <div className="activity-period-controls">
            <div className="activity-mode-tabs" role="group" aria-label="Contribution period">
              {VIEW_MODES.map((viewMode) => (
                <button
                  key={viewMode}
                  type="button"
                  className={mode === viewMode ? 'selected' : ''}
                  aria-pressed={mode === viewMode}
                  onClick={() => setMode(viewMode)}
                >
                  {viewMode[0].toUpperCase() + viewMode.slice(1)}
                </button>
              ))}
            </div>
            <select aria-label="Select year" value={selectedYear} onChange={changeYear}>
              {yearOptions.map((year) => <option key={year} value={year}>{year}</option>)}
            </select>
            {mode === 'month' && (
              <select
                aria-label="Select month"
                value={selectedMonth}
                onChange={(event) => setSelectedMonth(Number(event.target.value))}
              >
                {MONTH_NAMES.map((month, index) => <option key={month} value={index}>{month}</option>)}
              </select>
            )}
            {mode === 'week' && (
              <div className="activity-week-controls">
                <button type="button" aria-label="Previous week" onClick={() => changeWeek(-1)}>
                  <ChevronLeft size={14} />
                </button>
                <span>{getWeekLabel(selectedWeekStart)}</span>
                <button type="button" aria-label="Next week" onClick={() => changeWeek(1)}>
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>
        </div>

        {loading ? (
          <div className="activity-loading">Loading activity records…</div>
        ) : mode === 'week' ? (
          <div className="activity-week-grid" aria-label={`Daily activity for ${periodTitle}`}>
            {gridDays.map((day) => {
              const level = day.isFuture || day.completed === 0 ? 0 : getContributionLevel(day.percentage)
              return (
                <div className="activity-week-day" key={day.date}>
                  <span>{weekdayNames[day.weekday].slice(0, 3)}</span>
                  <i
                    className={`activity-cell level-${level} ${day.isRestDay ? 'rest-day' : ''} ${day.bonusDone > 0 ? 'bonus-day' : ''} ${day.isFuture ? 'future' : ''}`}
                    role="img"
                    aria-label={getCellDescription(day)}
                    title={getCellDescription(day)}
                  />
                  <small>{formatDateLabel(day.date)}</small>
                  <strong>{day.completed}/{day.planned}</strong>
                </div>
              )
            })}
          </div>
        ) : (
          <ContributionGraph
            days={gridDays}
            weekCount={weekCount}
            monthMarkers={monthMarkers}
            mode={mode}
            periodTitle={periodTitle}
            firstDayOfWeek={preferences.firstDayOfWeek}
            getCellDescription={getCellDescription}
          />
        )}
        {mode === 'week' && <ContributionLegend mode={mode} periodTitle={periodTitle} />}
      </section>

      <section className="activity-panel weekly-completion-panel">
        <div className="activity-panel-heading">
          <div>
            <h2>Weekly completion</h2>
            <p>The last 10 weeks · completed activities as a share of the weekly plan.</p>
          </div>
        </div>
        {loading ? (
          <div className="activity-loading">Loading weekly completion…</div>
        ) : (
          <div className="activity-weekly-chart" aria-label="Weekly completion for the last 10 weeks">
            {weeklyBars.map((week) => (
              <div
                className="activity-weekly-bar-column"
                key={week.weekStart}
                title={`${getWeekLabel(week.weekStart)}: ${week.completed} of ${week.planned} activities (${week.percentage}%)`}
                aria-label={`${getWeekLabel(week.weekStart)}: ${week.completed} of ${week.planned} activities completed`}
              >
                <div className="activity-weekly-bar-track">
                  <i style={{ height: `${week.percentage}%` }} />
                </div>
                <span>{week.label}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
