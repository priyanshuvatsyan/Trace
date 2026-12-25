// Purpose: Edits weekly routine templates and manages their Firestore-backed lifecycle.
import { useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Layers,
  Plus,
  Trash2,
} from 'lucide-react'
import useTemplates from '../../hooks/template'
import './Templates.css'

const DAYS = [
  { id: 'monday', label: 'Mon', name: 'Monday' },
  { id: 'tuesday', label: 'Tue', name: 'Tuesday' },
  { id: 'wednesday', label: 'Wed', name: 'Wednesday' },
  { id: 'thursday', label: 'Thu', name: 'Thursday' },
  { id: 'friday', label: 'Fri', name: 'Friday' },
  { id: 'saturday', label: 'Sat', name: 'Saturday' },
  { id: 'sunday', label: 'Sun', name: 'Sunday' },
]

const ACTIVITY_LIBRARY = [
  { title: 'DSA practice', category: 'DSA', durationMinutes: 60 },
  { title: 'System design', category: 'System Design', durationMinutes: 45 },
  { title: 'Gym', category: 'Fitness', durationMinutes: 60 },
  { title: 'Reading', category: 'Learning', durationMinutes: 30 },
  { title: 'Project work', category: 'Projects', durationMinutes: 90 },
  { title: 'Interview practice', category: 'Interview Prep', durationMinutes: 60 },
]

const STARTER_ROUTINES = [
  {
    name: 'Normal working week',
    days: {
      monday: ['DSA practice', 'System design', 'Gym'],
      tuesday: ['DSA practice', 'Project work'],
      wednesday: ['System design', 'Gym'],
      thursday: ['DSA practice', 'Project work'],
      friday: ['System design', 'Gym'],
      saturday: ['DSA practice'],
      sunday: [],
    },
  },
  {
    name: 'Busy office week',
    days: {
      monday: ['DSA practice'],
      tuesday: ['Gym'],
      wednesday: ['System design'],
      thursday: ['DSA practice'],
      friday: [],
      saturday: ['Project work'],
      sunday: [],
    },
  },
  {
    name: 'Project focused week',
    days: {
      monday: ['Project work', 'DSA practice'],
      tuesday: ['Project work', 'System design'],
      wednesday: ['Project work', 'Gym'],
      thursday: ['Project work', 'DSA practice'],
      friday: ['Project work', 'System design'],
      saturday: ['Project work'],
      sunday: [],
    },
  },
  {
    name: 'Vacation week',
    days: {
      monday: ['Reading'],
      tuesday: ['Gym'],
      wednesday: ['Reading'],
      thursday: [],
      friday: ['Gym'],
      saturday: [],
      sunday: [],
    },
  },
  {
    name: 'Interview preparation week',
    days: {
      monday: ['DSA practice', 'Interview practice'],
      tuesday: ['System design', 'Interview practice'],
      wednesday: ['DSA practice', 'Gym'],
      thursday: ['System design', 'Interview practice'],
      friday: ['DSA practice', 'Interview practice'],
      saturday: ['System design'],
      sunday: [],
    },
  },
]

function createId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function createActivity(values = {}) {
  return {
    id: createId(),
    title: values.title ?? '',
    category: values.category ?? '',
    durationMinutes: values.durationMinutes ?? 30,
    enabled: values.enabled ?? true,
    subtasks: (values.subtasks ?? []).map((subtask) => ({
      id: subtask.id || createId(),
      title: subtask.title ?? '',
    })),
  }
}

function createEmptyTemplate(name = 'New weekly routine') {
  return {
    name,
    days: Object.fromEntries(DAYS.map(({ id }) => [id, { restDay: false, activities: [] }])),
  }
}

function createStarterTemplate(starter) {
  const template = createEmptyTemplate(starter.name)
  for (const day of DAYS) {
    template.days[day.id].activities = (starter.days[day.id] ?? []).map((title) => {
      const activity = ACTIVITY_LIBRARY.find((item) => item.title === title)
      return createActivity(activity)
    })
    template.days[day.id].restDay = template.days[day.id].activities.length === 0
  }
  return template
}

function toDraft(template) {
  return {
    name: template.name,
    days: Object.fromEntries(DAYS.map(({ id }) => {
      const savedDay = template.days?.[id] ?? {}
      return [id, {
        restDay: Boolean(savedDay.restDay),
        activities: (savedDay.activities ?? []).map((activity) => ({
          ...createActivity(),
          ...activity,
          id: activity.id || createId(),
        })),
      }]
    })),
  }
}

export default function Templates() {
  const {
    templates,
    activeTemplateId,
    loading,
    error,
    createTemplate,
    updateTemplate,
    deleteTemplate,
    setActiveTemplate,
  } = useTemplates()
  const [selectedIdOverride, setSelectedId] = useState('')
  const [draftState, setDraftState] = useState(null)
  const [selectedDay, setSelectedDay] = useState('monday')
  const [showStarters, setShowStarters] = useState(false)
  const [libraryActivity, setLibraryActivity] = useState('')
  const [message, setMessage] = useState('')

  const selectedId = selectedIdOverride || activeTemplateId || templates[0]?.id || ''
  const selectedTemplate = useMemo(
    () => templates.find((template) => template.id === selectedId) ?? null,
    [templates, selectedId],
  )
  const persistedDraft = useMemo(
    () => selectedTemplate ? toDraft(selectedTemplate) : null,
    [selectedTemplate],
  )
  const draft = draftState?.templateId === selectedId ? draftState.value : persistedDraft
  const selectedDayInfo = DAYS.find((day) => day.id === selectedDay)
  const dayDraft = draft?.days[selectedDay]
  const isDirty = selectedTemplate && draft
    ? JSON.stringify(draft) !== JSON.stringify(toDraft(selectedTemplate))
    : false

  function chooseTemplate(templateId) {
    if (isDirty && !window.confirm('Discard your unsaved template changes?')) return
    setMessage('')
    setSelectedId(templateId)
  }

  function updateDraft(transform) {
    setDraftState((current) => {
      const currentDraft = current?.templateId === selectedId ? current.value : persistedDraft
      return {
        templateId: selectedId,
        value: transform(currentDraft),
      }
    })
  }

  function updateSelectedDay(transform) {
    updateDraft((current) => ({
      ...current,
      days: {
        ...current.days,
        [selectedDay]: transform(current.days[selectedDay]),
      },
    }))
  }

  async function runAction(action, successMessage) {
    setMessage('')
    try {
      await action()
      setMessage(successMessage)
    } catch {
      setMessage('Could not complete the template action. See the error above.')
    }
  }

  async function handleNewTemplate() {
    if (isDirty && !window.confirm('Discard your unsaved template changes?')) return
    const template = createEmptyTemplate()
    await runAction(async () => {
      const id = await createTemplate(template)
      setDraftState({ templateId: id, value: template })
      setSelectedId(id)
      setSelectedDay('monday')
      setShowStarters(false)
    }, 'New template created. Add your activities, then save your changes.')
  }

  async function handleStarter(starter) {
    if (isDirty && !window.confirm('Discard your unsaved template changes?')) return
    const template = createStarterTemplate(starter)
    await runAction(async () => {
      const id = await createTemplate(template)
      setDraftState({ templateId: id, value: template })
      setSelectedId(id)
      setSelectedDay('monday')
      setShowStarters(false)
    }, `${starter.name} added to your templates.`)
  }

  async function handleSave() {
    if (!draft?.name.trim()) {
      setMessage('Enter a template name before saving.')
      return
    }
    const invalidActivity = DAYS.flatMap(({ id }) => draft.days[id].activities).find((activity) => (
      !activity.title.trim()
      || !Number.isInteger(activity.durationMinutes)
      || activity.durationMinutes < 1
      || activity.durationMinutes > 1440
    ))
    if (invalidActivity) {
      setMessage('Give every activity a name and a duration between 1 and 1440 minutes.')
      return
    }
    const invalidSubtask = DAYS.flatMap(({ id }) => draft.days[id].activities)
      .flatMap((activity) => activity.subtasks ?? [])
      .find((subtask) => !subtask.title.trim())
    if (invalidSubtask) {
      setMessage('Give every subtask a name or remove it.')
      return
    }
    await runAction(
      () => updateTemplate(selectedId, { name: draft.name.trim(), days: draft.days }),
      'Template saved.',
    )
  }

  async function handleDelete() {
    if (!window.confirm(`Delete "${selectedTemplate.name}"? This cannot be undone.`)) return
    await runAction(async () => {
      await deleteTemplate(selectedId)
      setSelectedId('')
      setDraftState(null)
    }, 'Template deleted.')
  }

  async function handleDuplicate() {
    const copy = { ...draft, name: `${draft.name} copy` }
    await runAction(async () => {
      const id = await createTemplate(copy)
      setDraftState({ templateId: id, value: copy })
      setSelectedId(id)
    }, 'Template duplicated.')
  }

  async function handleApply() {
    await runAction(async () => {
      if (isDirty) {
        await updateTemplate(selectedId, { name: draft.name.trim(), days: draft.days })
      }
      await setActiveTemplate(selectedId)
    }, 'Template set as your active weekly plan.')
  }

  function addActivity(activity) {
    updateSelectedDay((day) => ({
      ...day,
      restDay: false,
      activities: [...day.activities, createActivity(activity)],
    }))
  }

  function updateActivity(activityId, updates) {
    updateSelectedDay((day) => ({
      ...day,
      activities: day.activities.map((activity) => (
        activity.id === activityId ? { ...activity, ...updates } : activity
      )),
    }))
  }

  function addSubtask(activityId) {
    const activity = dayDraft.activities.find((item) => item.id === activityId)
    updateActivity(activityId, {
      subtasks: [
        ...(activity?.subtasks ?? []),
        { id: createId(), title: '' },
      ],
    })
  }

  function updateSubtask(activityId, subtaskId, title) {
    updateActivity(activityId, {
      subtasks: dayDraft.activities.find((activity) => activity.id === activityId)?.subtasks?.map((subtask) => (
        subtask.id === subtaskId ? { ...subtask, title } : subtask
      )) ?? [],
    })
  }

  function deleteSubtask(activityId, subtaskId) {
    updateActivity(activityId, {
      subtasks: dayDraft.activities.find((activity) => activity.id === activityId)?.subtasks?.filter((subtask) => (
        subtask.id !== subtaskId
      )) ?? [],
    })
  }

  function moveActivity(activityIndex, direction) {
    updateSelectedDay((day) => {
      const destination = activityIndex + direction
      if (destination < 0 || destination >= day.activities.length) return day
      const activities = [...day.activities]
      ;[activities[activityIndex], activities[destination]] = [activities[destination], activities[activityIndex]]
      return { ...day, activities }
    })
  }

  function duplicateActivity(activityId, targetDayId) {
    const activity = dayDraft.activities.find((item) => item.id === activityId)
    if (!activity || !targetDayId) return
    updateDraft((current) => ({
      ...current,
      days: {
        ...current.days,
        [targetDayId]: {
          ...current.days[targetDayId],
          restDay: false,
          activities: [...current.days[targetDayId].activities, createActivity(activity)],
        },
      },
    }))
  }

  if (loading) {
    return <div className="templates-state">Loading your templates…</div>
  }

  return (
    <div className="templates-page">
      <div className="templates-title-row">
        <div>
          <div className="eyebrow">ROUTINE LIBRARY</div>
          <h1>Weekly Templates</h1>
          <p>Create a routine once. Make it your own each week.</p>
        </div>
        <button type="button" className="template-primary-button" onClick={handleNewTemplate}>
          <Plus size={15} /> New template
        </button>
      </div>

      {error && <div className="template-alert" role="alert">{error}</div>}
      {message && <div className="template-message" role="status">{message}</div>}

      <div className="templates-layout">
        <aside className="template-list-card">
          <h2>Your templates</h2>
          {templates.length === 0 && <p className="template-empty">No templates yet. Start with a routine below.</p>}
          <div className="template-list">
            {templates.map((template) => (
              <button
                type="button"
                key={template.id}
                className={`template-list-item ${template.id === selectedId ? 'selected' : ''}`}
                onClick={() => chooseTemplate(template.id)}
              >
                <span>{template.name}</span>
                {template.id === activeTemplateId && <Check size={14} aria-label="Active weekly plan" />}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={`starter-toggle ${showStarters ? 'open' : ''}`}
            onClick={() => setShowStarters((current) => !current)}
          >
            <Layers size={14} /> Use a starter routine
          </button>
          {showStarters && (
            <div className="starter-list">
              {STARTER_ROUTINES.map((starter) => (
                <button type="button" key={starter.name} onClick={() => handleStarter(starter)}>
                  {starter.name}
                </button>
              ))}
            </div>
          )}
        </aside>

        {draft && selectedTemplate ? (
          <section className="template-editor">
            <div className="template-name-row">
              <label className="template-name-field">
                <span>Template name</span>
                <input
                  value={draft.name}
                  onChange={(event) => updateDraft((current) => ({ ...current, name: event.target.value }))}
                  maxLength={80}
                />
              </label>
              <button type="button" className="template-text-button" onClick={() => updateDraft(() => toDraft(selectedTemplate))}>
                Reset changes
              </button>
            </div>

            <div className="template-day-tabs" role="tablist" aria-label="Days of the week">
              {DAYS.map((day) => (
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedDay === day.id}
                  className={selectedDay === day.id ? 'active' : ''}
                  key={day.id}
                  onClick={() => setSelectedDay(day.id)}
                >
                  {day.label}
                </button>
              ))}
            </div>

            <div className="template-day-heading">
              <h2>{selectedDayInfo.name}</h2>
              <label className="rest-toggle">
                <input
                  type="checkbox"
                  checked={dayDraft.restDay}
                  onChange={(event) => updateSelectedDay((day) => ({ ...day, restDay: event.target.checked }))}
                />
                <span className="toggle-track" />
                Mark as a rest day
              </label>
            </div>

            <div className="template-activities">
              {dayDraft.activities.map((activity, index) => (
                <article className={`template-activity ${activity.enabled ? '' : 'disabled'}`} key={activity.id}>
                  <div className="activity-fields">
                    <input
                      aria-label="Activity name"
                      value={activity.title}
                      placeholder="Activity name"
                      onChange={(event) => updateActivity(activity.id, { title: event.target.value })}
                    />
                    <input
                      aria-label="Activity category"
                      value={activity.category}
                      placeholder="Category"
                      onChange={(event) => updateActivity(activity.id, { category: event.target.value })}
                    />
                    <input
                      aria-label="Duration in minutes"
                      type="number"
                      min="1"
                      max="1440"
                      value={activity.durationMinutes}
                      onChange={(event) => updateActivity(activity.id, { durationMinutes: Number(event.target.value) })}
                    />
                  </div>
                  <div className="activity-controls">
                    <label className="enabled-toggle">
                      <input
                        type="checkbox"
                        checked={activity.enabled}
                        onChange={(event) => updateActivity(activity.id, { enabled: event.target.checked })}
                      />
                      <span className="toggle-track" />
                      Enabled
                    </label>
                    <button type="button" aria-label="Move activity up" disabled={index === 0} onClick={() => moveActivity(index, -1)}>
                      <ArrowUp size={14} />
                    </button>
                    <button type="button" aria-label="Move activity down" disabled={index === dayDraft.activities.length - 1} onClick={() => moveActivity(index, 1)}>
                      <ArrowDown size={14} />
                    </button>
                    <button type="button" aria-label="Delete activity" onClick={() => updateSelectedDay((day) => ({
                      ...day,
                      activities: day.activities.filter((item) => item.id !== activity.id),
                    }))}>
                      <Trash2 size={14} />
                    </button>
                    <select
                      aria-label="Duplicate activity to another day"
                      defaultValue=""
                      onChange={(event) => {
                        duplicateActivity(activity.id, event.target.value)
                        event.target.value = ''
                      }}
                    >
                      <option value="" disabled>Duplicate to…</option>
                      {DAYS.filter((day) => day.id !== selectedDay).map((day) => (
                        <option value={day.id} key={day.id}>{day.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="template-subtasks">
                    {(activity.subtasks ?? []).map((subtask) => (
                      <div className="template-subtask" key={subtask.id}>
                        <input
                          aria-label="Subtask name"
                          value={subtask.title}
                          placeholder="Subtask name"
                          onChange={(event) => updateSubtask(activity.id, subtask.id, event.target.value)}
                        />
                        <button
                          type="button"
                          aria-label="Delete subtask"
                          onClick={() => deleteSubtask(activity.id, subtask.id)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      className="template-add-subtask"
                      onClick={() => addSubtask(activity.id)}
                    >
                      <Plus size={12} /> Add subtask
                    </button>
                  </div>
                </article>
              ))}
            </div>

            <div className="add-activity-row">
              <button type="button" className="template-outline-button" onClick={() => addActivity()}>
                <Plus size={15} /> Add activity
              </button>
              <select
                aria-label="Activity library"
                value={libraryActivity}
                onChange={(event) => {
                  const activity = ACTIVITY_LIBRARY.find((item) => item.title === event.target.value)
                  if (activity) addActivity(activity)
                  setLibraryActivity('')
                }}
              >
                <option value="">Activity library</option>
                {ACTIVITY_LIBRARY.map((activity) => (
                  <option key={activity.title} value={activity.title}>{activity.title}</option>
                ))}
              </select>
            </div>

            <div className="template-actions">
              <button type="button" className="template-primary-button" onClick={handleSave} disabled={!isDirty}>
                Save template
              </button>
              <button type="button" className="template-outline-button" onClick={handleApply}>
                Apply template
              </button>
              <button type="button" className="template-outline-button" onClick={handleDuplicate}>
                <Copy size={13} /> Duplicate template
              </button>
              <button type="button" className="template-delete-button" onClick={handleDelete}>
                Delete template
              </button>
            </div>
          </section>
        ) : (
          <section className="template-editor template-empty-editor">
            <Layers size={22} />
            <h2>Select or create a weekly template</h2>
            <p>Build a repeatable plan and edit it whenever your week changes.</p>
          </section>
        )}
      </div>
    </div>
  )
}
