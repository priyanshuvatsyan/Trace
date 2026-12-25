// Purpose: Browses saved daily records with search, filters, calendar navigation, and record details.
import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  CalendarDays,
  CalendarRange,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FileText,
  List,
  Search,
  X,
} from 'lucide-react'
import useActivityRecords from '../../hooks/activity'
import useAppPreferences from '../../hooks/preferences'
import { getContributionLevel } from '../../components/ContributionGraph/contribution'
import { getWeekStart, getWeekdayNames } from '../../utils/week'
import './History.css'

const HISTORY_START_DATE = '0001-01-01'
const STATUS_LABELS = {
  completed: 'Completed',
  in_progress: 'In progress',
  planned: 'Planned',
  rest_day: 'Rest day',
}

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

function formatDate(dateKey, options = { month: 'long', day: 'numeric', year: 'numeric' }) {
  return new Intl.DateTimeFormat('en-US', options).format(parseDateKey(dateKey))
}

function getRecordNotes(record) {
  if (Array.isArray(record.notes)) {
    const notes = record.notes
      .filter((note) => note && typeof note.text === 'string' && note.text.trim())
      .map((note, index) => ({ id: note.id ?? `saved-note-${index}`, text: note.text }))
    if (notes.length) return notes
  }

  return typeof record.note === 'string' && record.note.trim()
    ? [{ id: 'legacy-note', text: record.note }]
    : []
}

function getRecordSummary(record) {
  const activities = Array.isArray(record.activities) ? record.activities : []
  const regularActivities = activities.filter((activity) => !activity.isBonus)
  const planned = regularActivities.length || (activities.length ? 0 : Number(record.stats?.planned ?? 0))
  const completed = activities.length
    ? regularActivities.filter((activity) => activity.completed).length
    : Number(record.stats?.completed ?? 0)
  const isRestDay = Boolean(record.isRestDay || record.status === 'rest_day')
  const status = isRestDay
    ? 'rest_day'
    : planned > 0 && completed >= planned
      ? 'completed'
      : completed > 0
        ? 'in_progress'
        : 'planned'

  return {
    activities,
    planned,
    completed,
    percentage: planned > 0 ? Math.round((completed / planned) * 100) : 0,
    isRestDay,
    status,
    notes: getRecordNotes(record),
  }
}

function getCheckInLabel(value) {
  if (!value) return ''
  const checkedInAt = value instanceof Date
    ? value
    : typeof value.toDate === 'function'
      ? value.toDate()
      : new Date(value)
  return Number.isNaN(checkedInAt.getTime())
    ? 'Checked in'
    : `Checked in ${new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(checkedInAt)}`
}

function getSearchableText(record, summary) {
  return [
    ...summary.activities.flatMap((activity) => [activity.name, activity.category]),
    ...summary.notes.map((note) => note.text),
  ].join(' ').toLowerCase()
}

function HistoryRecord({ record, summary, onView }) {
  return (
    <article className="history-record">
      <div className="history-record-header">
        <div className="history-record-title">
          <h2>{formatDate(record.date)}</h2>
          <span className={`history-status status-${summary.status}`}>
            {STATUS_LABELS[summary.status]}
          </span>
        </div>
        <button type="button" className="history-view-button" onClick={() => onView(record.date)}>
          View record <ArrowRight size={15} />
        </button>
      </div>

      {summary.activities.length ? (
        <ul className="history-activity-list">
          {summary.activities.map((activity) => (
            <li key={activity.id ?? `${record.date}-${activity.name}`}>
              <span>{activity.name}</span>
              <span className={activity.isBonus ? 'activity-bonus' : activity.completed ? 'activity-completed' : 'activity-pending'}>
                {activity.isBonus ? 'Bonus work' : activity.completed ? 'Completed' : 'Pending'}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="history-no-activities">{summary.isRestDay ? 'Rest day' : 'No activities saved for this day.'}</p>
      )}

      {summary.notes.map((note) => (
        <p className="history-record-note" key={note.id}>
          <FileText size={14} />
          <span>{note.text}</span>
        </p>
      ))}

      {record.checkedInAt && (
        <p className="history-check-in"><Check size={14} /> {getCheckInLabel(record.checkedInAt)}</p>
      )}
    </article>
  )
}

export default function History() {
  const { preferences } = useAppPreferences()
  const weekdayLabels = getWeekdayNames(preferences.firstDayOfWeek).map((day) => day.slice(0, 3))
  const [today] = useState(() => new Date())
  const todayKey = formatDateKey(today)
  const {
    records,
    loading,
    error,
  } = useActivityRecords(HISTORY_START_DATE, todayKey)
  const [search, setSearch] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')
  const [view, setView] = useState('list')
  const [selectedDate, setSelectedDate] = useState('')
  const [calendarMonth, setCalendarMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1))

  const validRecords = useMemo(
    () => records.filter((record) => typeof record.date === 'string'),
    [records],
  )
  const summariesByDate = useMemo(
    () => new Map(validRecords.map((record) => [record.date, getRecordSummary(record)])),
    [validRecords],
  )
  const recordsByDate = useMemo(
    () => new Map(validRecords.map((record) => [record.date, record])),
    [validRecords],
  )
  const categories = useMemo(() => {
    const categoryNames = validRecords.flatMap((record) => (
      Array.isArray(record.activities) ? record.activities.map((activity) => activity.category) : []
    ))
    return [...new Set(categoryNames.filter((name) => typeof name === 'string' && name.trim()))]
      .sort((first, second) => first.localeCompare(second))
  }, [validRecords])
  const dateRangeInvalid = Boolean(fromDate && toDate && fromDate > toDate)
  const filteredRecords = useMemo(() => {
    const searchText = search.trim().toLowerCase()
    return validRecords
      .filter((record) => {
        if (fromDate && record.date < fromDate) return false
        if (toDate && record.date > toDate) return false
        const summary = summariesByDate.get(record.date)
        if (category && !summary.activities.some((activity) => activity.category === category)) return false
        if (status && summary.status !== status) return false
        return !searchText || getSearchableText(record, summary).includes(searchText)
      })
      .sort((first, second) => second.date.localeCompare(first.date))
  }, [category, fromDate, search, status, summariesByDate, toDate, validRecords])
  const filteredRecordsByDate = useMemo(
    () => new Map(filteredRecords.map((record) => [record.date, record])),
    [filteredRecords],
  )
  const calendarStart = getWeekStart(calendarMonth, preferences.firstDayOfWeek)
  const calendarDays = useMemo(() => Array.from({ length: 42 }, (_, index) => {
    const dateKey = addDays(calendarStart, index)
    const date = parseDateKey(dateKey)
    return {
      dateKey,
      dayNumber: date.getDate(),
      inMonth: date.getMonth() === calendarMonth.getMonth(),
      record: filteredRecordsByDate.get(dateKey),
      summary: summariesByDate.get(dateKey),
    }
  }), [calendarMonth, calendarStart, filteredRecordsByDate, summariesByDate])
  const selectedRecord = selectedDate ? recordsByDate.get(selectedDate) : null
  const selectedSummary = selectedRecord ? summariesByDate.get(selectedDate) : null

  useEffect(() => {
    if (!selectedDate) return undefined
    function closeOnEscape(event) {
      if (event.key === 'Escape') setSelectedDate('')
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [selectedDate])

  function changeMonth(offset) {
    setCalendarMonth((currentMonth) => new Date(currentMonth.getFullYear(), currentMonth.getMonth() + offset, 1))
  }

  function resetFilters() {
    setSearch('')
    setFromDate('')
    setToDate('')
    setCategory('')
    setStatus('')
  }

  return (
    <div className="history-page">
      <header className="history-page-heading">
        <div>
          <span className="history-eyebrow">YOUR RECORDS</span>
          <h1>Activity History</h1>
          <p>Look back at what you worked on and revisit any check-in.</p>
        </div>
        <button
          type="button"
          className="history-view-toggle"
          aria-pressed={view === 'calendar'}
          onClick={() => setView((currentView) => currentView === 'list' ? 'calendar' : 'list')}
        >
          {view === 'list' ? <CalendarDays size={17} /> : <List size={17} />}
          {view === 'list' ? 'Calendar view' : 'List view'}
        </button>
      </header>

      <section className="history-filters" aria-label="Filter activity history">
        <label className="history-search-field">
          <span>Search</span>
          <span className="history-input-wrap">
            <Search size={16} />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Activity or note"
            />
          </span>
        </label>
        <label>
          <span>From</span>
          <input type="date" value={fromDate} max={todayKey} onChange={(event) => setFromDate(event.target.value)} />
        </label>
        <label>
          <span>To</span>
          <input type="date" value={toDate} max={todayKey} onChange={(event) => setToDate(event.target.value)} />
        </label>
        <label>
          <span>Category</span>
          <select value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">All categories</option>
            {categories.map((categoryName) => <option value={categoryName} key={categoryName}>{categoryName}</option>)}
          </select>
        </label>
        <label>
          <span>Status</span>
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All records</option>
            <option value="completed">Completed</option>
            <option value="in_progress">In progress</option>
            <option value="planned">Planned</option>
            <option value="rest_day">Rest days</option>
          </select>
        </label>
      </section>

      {dateRangeInvalid && (
        <p className="history-filter-error" role="alert">The start date must be on or before the end date.</p>
      )}

      <section className="history-results" aria-label="Activity records">
        <div className="history-results-heading">
          <p>{filteredRecords.length} {filteredRecords.length === 1 ? 'record' : 'records'}</p>
          {(search || fromDate || toDate || category || status) && (
            <button type="button" onClick={resetFilters}>Clear filters</button>
          )}
        </div>

        {error ? (
          <div className="history-state history-error" role="alert">{error}</div>
        ) : loading ? (
          <div className="history-state" role="status">Loading activity history…</div>
        ) : dateRangeInvalid ? null : view === 'list' && !filteredRecords.length ? (
          <div className="history-state history-empty">
            <CalendarRange size={28} />
            <h2>No matching records</h2>
            <p>Daily activity, notes, and check-ins will appear here.</p>
          </div>
        ) : view === 'list' ? (
          <div className="history-record-list">
            {filteredRecords.map((record) => (
              <HistoryRecord
                key={record.date}
                record={record}
                summary={summariesByDate.get(record.date)}
                onView={setSelectedDate}
              />
            ))}
          </div>
        ) : (
          <div className="history-calendar">
            <div className="history-calendar-heading">
              <div>
                <h2>{new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(calendarMonth)}</h2>
                <p>Select a day with a saved record to view its details.</p>
              </div>
              <div className="history-calendar-controls">
                <button type="button" aria-label="Previous month" onClick={() => changeMonth(-1)}>
                  <ChevronLeft size={18} />
                </button>
                <button
                  type="button"
                  className="history-calendar-today"
                  onClick={() => setCalendarMonth(new Date(today.getFullYear(), today.getMonth(), 1))}
                >
                  This month
                </button>
                <button type="button" aria-label="Next month" onClick={() => changeMonth(1)}>
                  <ChevronRight size={18} />
                </button>
              </div>
            </div>
            <div className="history-calendar-grid">
              {weekdayLabels.map((label) => (
                <span className="history-weekday" key={label}>{label}</span>
              ))}
              {calendarDays.map((day) => {
                const level = day.summary?.completed
                  ? getContributionLevel(day.summary.percentage)
                  : 0
                const label = day.record
                  ? `${formatDate(day.dateKey)}: ${day.summary.completed} of ${day.summary.planned} activities completed`
                  : `${formatDate(day.dateKey)}, no saved record`
                return (
                  <button
                    className={`history-calendar-day level-${level} ${day.inMonth ? '' : 'outside-month'} ${day.summary?.isRestDay ? 'rest-day' : ''}`}
                    type="button"
                    key={day.dateKey}
                    disabled={!day.record}
                    aria-label={label}
                    title={label}
                    onClick={() => setSelectedDate(day.dateKey)}
                  >
                    <span>{day.dayNumber}</span>
                    {day.record && (
                      <small>{day.summary.isRestDay ? 'Rest' : `${day.summary.completed}/${day.summary.planned}`}</small>
                    )}
                  </button>
                )
              })}
            </div>
            <div className="history-calendar-legend">
              <span>Activity completion</span>
              {[0, 1, 2, 3, 4].map((level) => <i className={`history-calendar-swatch level-${level}`} key={level} />)}
            </div>
          </div>
        )}
      </section>

      {selectedRecord && selectedSummary && (
        <div className="history-modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSelectedDate('')
        }}>
          <section className="history-record-modal" role="dialog" aria-modal="true" aria-labelledby="history-record-title">
            <div className="history-modal-heading">
              <div>
                <span>DAILY RECORD</span>
                <h2 id="history-record-title">{formatDate(selectedRecord.date)}</h2>
              </div>
              <button type="button" aria-label="Close record details" onClick={() => setSelectedDate('')}>
                <X size={19} />
              </button>
            </div>
            <div className="history-modal-summary">
              <span className={`history-status status-${selectedSummary.status}`}>
                {STATUS_LABELS[selectedSummary.status]}
              </span>
              <strong>{selectedSummary.completed} of {selectedSummary.planned} activities completed</strong>
              {selectedRecord.checkedInAt && (
                <span><Check size={14} /> {getCheckInLabel(selectedRecord.checkedInAt)}</span>
              )}
            </div>
            <h3>Activities</h3>
            {selectedSummary.activities.length ? (
              <ul className="history-modal-activities">
                {selectedSummary.activities.map((activity) => (
                  <li key={activity.id ?? `${selectedRecord.date}-${activity.name}`}>
                    <span className={`${activity.completed ? 'history-activity-check is-complete' : 'history-activity-check'} ${activity.isBonus ? 'is-bonus' : ''}`}>
                      {activity.completed && <Check size={14} />}
                    </span>
                    <span className="history-modal-activity-name">{activity.name}</span>
                    <span className={activity.isBonus ? 'history-bonus-label' : ''}>{activity.isBonus ? 'Bonus work' : activity.category || 'Other'}</span>
                    {activity.duration > 0 && <small><Clock3 size={13} /> {activity.duration} min</small>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="history-modal-empty">{selectedSummary.isRestDay ? 'This was a rest day.' : 'No activities were saved.'}</p>
            )}
            {selectedSummary.notes.length > 0 && (
              <>
                <h3>Notes</h3>
                <div className="history-modal-notes">
                  {selectedSummary.notes.map((note) => <p key={note.id}>{note.text}</p>)}
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
