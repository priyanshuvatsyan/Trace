// Purpose: Provides Firestore operations for templates and date- or week-keyed progress records.
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import { db } from './firebase'

const TEMPLATE_COLLECTION = 'templates'
const ACTIVE_TEMPLATE_DOC = ['workspaceSettings', 'weeklyPlan']
const DATE_COLLECTION = 'dates'
const WEEK_COLLECTION = 'week'

function requireDb() {
  if (!db) {
    throw new Error('Firebase is not configured. Add your Firebase environment variables to access app data.')
  }

  return db
}

export function subscribeToTemplates(onChange, onError) {
  const firestore = requireDb()
  return onSnapshot(
    collection(firestore, TEMPLATE_COLLECTION),
    (snapshot) => {
      const templates = snapshot.docs
        .map((templateDoc) => {
          const data = templateDoc.data()
          return { id: templateDoc.id, ...data, name: data.name ?? 'Untitled template' }
        })
        .sort((a, b) => a.name.localeCompare(b.name))
      onChange(templates)
    },
    onError,
  )
}

export function subscribeToActiveTemplate(onChange, onError) {
  const firestore = requireDb()
  return onSnapshot(
    doc(firestore, ...ACTIVE_TEMPLATE_DOC),
    (snapshot) => onChange(snapshot.exists() ? snapshot.data().templateId ?? null : null),
    onError,
  )
}

export async function createTemplate(template) {
  const firestore = requireDb()
  const result = await addDoc(collection(firestore, TEMPLATE_COLLECTION), {
    ...template,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  })
  return result.id
}

export async function updateTemplate(templateId, updates) {
  const firestore = requireDb()
  await updateDoc(doc(firestore, TEMPLATE_COLLECTION, templateId), {
    ...updates,
    updatedAt: new Date().toISOString(),
  })
}

export async function deleteTemplate(templateId) {
  const firestore = requireDb()
  const activeTemplateRef = doc(firestore, ...ACTIVE_TEMPLATE_DOC)
  const activeTemplateSnapshot = await getDoc(activeTemplateRef)
  const batch = writeBatch(firestore)

  batch.delete(doc(firestore, TEMPLATE_COLLECTION, templateId))
  if (activeTemplateSnapshot.exists() && activeTemplateSnapshot.data().templateId === templateId) {
    batch.delete(activeTemplateRef)
  }

  await batch.commit()
}

export async function setActiveTemplate(templateId) {
  const firestore = requireDb()
  await setDoc(doc(firestore, ...ACTIVE_TEMPLATE_DOC), {
    templateId,
    updatedAt: new Date().toISOString(),
  })
}

export function subscribeToDateRecord(date, onChange, onError) {
  const firestore = requireDb()
  return onSnapshot(
    doc(firestore, DATE_COLLECTION, date),
    (snapshot) => onChange(snapshot.exists() ? snapshot.data() : null),
    onError,
  )
}

export async function ensureDateRecord(date, proposedRecord) {
  const firestore = requireDb()
  const dateRef = doc(firestore, DATE_COLLECTION, date)
  await runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(dateRef)
    if (!snapshot.exists()) {
      transaction.set(dateRef, {
        ...proposedRecord,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      return
    }

    const current = snapshot.data()
    if (current.restDayOverride) {
      return
    }

    if (!proposedRecord.templateId) return

    const currentActivities = current.activities ?? []
    const recurringActivities = currentActivities.filter((activity) => !activity.isOneOff)
    const oneOffActivities = currentActivities.filter((activity) => activity.isOneOff)
    const activities = [
      ...proposedRecord.activities.map((activity) => ({
        ...activity,
        completed: recurringActivities.find((currentActivity) => currentActivity.id === activity.id)?.completed ?? false,
        subtasks: recurringActivities.find((currentActivity) => currentActivity.id === activity.id)?.subtasks
          ?? (activity.subtasks ?? []).map((subtask) => ({ ...subtask, completed: false })),
      })),
      ...oneOffActivities,
    ]
    const hasPlanChanged = current.templateId !== proposedRecord.templateId
      || current.isRestDay !== proposedRecord.isRestDay
      || JSON.stringify(currentActivities.map(({ id, name, category, duration }) => ({ id, name, category, duration })))
        !== JSON.stringify(activities.map(({ id, name, category, duration }) => ({ id, name, category, duration })))

    if (!hasPlanChanged) return

    const regularActivities = activities.filter((activity) => !activity.isBonus)
    const planned = regularActivities.length
    const completed = regularActivities.filter((activity) => activity.completed).length
    transaction.update(dateRef, {
      weekId: proposedRecord.weekId,
      dayOfWeek: proposedRecord.dayOfWeek,
      templateId: proposedRecord.templateId,
      status: proposedRecord.isRestDay
        ? 'rest_day'
        : completed === planned && planned > 0
          ? 'completed'
          : completed > 0
            ? 'in_progress'
            : 'planned',
      isRestDay: proposedRecord.isRestDay,
      activities,
      stats: {
        planned,
        completed,
        percentage: planned > 0 ? Math.round((completed / planned) * 100) : 0,
      },
      updatedAt: serverTimestamp(),
    })
  })
}

export async function updateDateRecord(date, updates) {
  const firestore = requireDb()
  await updateDoc(doc(firestore, DATE_COLLECTION, date), {
    ...updates,
    updatedAt: serverTimestamp(),
  })
}

export async function markDateCheckedIn(date) {
  const firestore = requireDb()
  await updateDoc(doc(firestore, DATE_COLLECTION, date), {
    checkedInAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
}

export function subscribeToWeekRecord(weekStart, onChange, onError) {
  const firestore = requireDb()
  return onSnapshot(
    doc(firestore, WEEK_COLLECTION, weekStart),
    (snapshot) => onChange(snapshot.exists() ? snapshot.data() : null),
    onError,
  )
}

export function subscribeToDateRecords(startDate, endDate, onChange, onError) {
  const firestore = requireDb()
  const dateQuery = query(
    collection(firestore, DATE_COLLECTION),
    where('date', '>=', startDate),
    where('date', '<=', endDate),
  )
  return onSnapshot(
    dateQuery,
    (snapshot) => onChange(snapshot.docs.map((dateDoc) => dateDoc.data())),
    onError,
  )
}

export async function clearDateRecords() {
  const firestore = requireDb()
  const snapshot = await getDocs(collection(firestore, DATE_COLLECTION))
  let deletedCount = 0

  for (let offset = 0; offset < snapshot.docs.length; offset += 450) {
    const batch = writeBatch(firestore)
    const documents = snapshot.docs.slice(offset, offset + 450)
    documents.forEach((dateDoc) => batch.delete(dateDoc.ref))
    try {
      await batch.commit()
      deletedCount += documents.length
    } catch (error) {
      if (deletedCount > 0) {
        const reason = error instanceof Error ? error.message : 'Unknown Firestore error.'
        throw new Error(`Deleted ${deletedCount} daily records before the remaining records failed: ${reason}`)
      }
      throw error
    }
  }

  return deletedCount
}

export function subscribeToWeekDateRecords(weekStart, weekEnd, onChange, onError) {
  return subscribeToDateRecords(weekStart, weekEnd, onChange, onError)
}

export async function ensureWeekRecord(weekStart, weekEnd, templateId, stats) {
  const firestore = requireDb()
  const weekRef = doc(firestore, WEEK_COLLECTION, weekStart)
  await runTransaction(firestore, async (transaction) => {
    const snapshot = await transaction.get(weekRef)
    if (!snapshot.exists()) {
      transaction.set(weekRef, {
        weekStart,
        weekEnd,
        templateId: templateId ?? null,
        stats,
        review: {
          whatWorked: '',
          whatSlowedMeDown: '',
          improvements: '',
          completed: false,
        },
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      return
    }

    const current = snapshot.data()
    const nextTemplateId = templateId ?? current.templateId ?? null
    if (
      current.weekEnd === weekEnd
      && current.templateId === nextTemplateId
      && JSON.stringify(current.stats) === JSON.stringify(stats)
    ) {
      return
    }

    transaction.update(weekRef, {
      weekEnd,
      templateId: nextTemplateId,
      stats,
      updatedAt: serverTimestamp(),
    })
  })
}

export async function updateWeekReview(weekStart, review) {
  const firestore = requireDb()
  await updateDoc(doc(firestore, WEEK_COLLECTION, weekStart), {
    review: { ...review, completed: true },
    updatedAt: serverTimestamp(),
  })
}
