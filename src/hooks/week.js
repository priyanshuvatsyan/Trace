// Purpose: Combines a week's Firestore records, syncs its summary, and saves review/activity changes.
import { useCallback, useEffect, useState } from 'react'
import {
  ensureDateRecord,
  ensureWeekRecord,
  subscribeToWeekDateRecords,
  subscribeToWeekRecord,
  updateDateRecord,
  updateWeekReview,
} from '../api'
import { db } from '../firebase'

function getErrorMessage(error) {
  return error instanceof Error ? error.message : 'An unexpected weekly tracker error occurred.'
}

function getStats(activities) {
  const regularActivities = activities.filter((activity) => !activity.isBonus)
  const planned = regularActivities.length
  const completed = regularActivities.filter((activity) => activity.completed).length
  return {
    planned,
    completed,
    percentage: planned > 0 ? Math.round((completed / planned) * 100) : 0,
  }
}

function getStatus(isRestDay, stats) {
  if (isRestDay) return 'rest_day'
  if (stats.planned > 0 && stats.completed === stats.planned) return 'completed'
  if (stats.completed > 0) return 'in_progress'
  return 'planned'
}

export default function useWeek(weekStart, weekEnd) {
  const [weekSnapshot, setWeekSnapshot] = useState({ weekStart, record: null })
  const [datesSnapshot, setDatesSnapshot] = useState({ weekStart, records: [] })
  const [errorState, setErrorState] = useState({
    weekStart,
    message: db ? '' : 'Firebase is not configured. Configure Firebase to load weekly data.',
  })
  const weekRecord = weekSnapshot.weekStart === weekStart ? weekSnapshot.record : null
  const dateRecords = datesSnapshot.weekStart === weekStart ? datesSnapshot.records : []
  const loading = Boolean(db) && (weekSnapshot.weekStart !== weekStart || datesSnapshot.weekStart !== weekStart)
  const error = errorState.weekStart === weekStart
    ? errorState.message
    : db
      ? ''
      : 'Firebase is not configured. Configure Firebase to load weekly data.'

  useEffect(() => {
    if (!db) return undefined
    let unsubscribeWeek
    let unsubscribeDates
    unsubscribeWeek = subscribeToWeekRecord(weekStart, (record) => {
      setWeekSnapshot({ weekStart, record })
    }, (subscriptionError) => {
      setWeekSnapshot({ weekStart, record: null })
      setErrorState({ weekStart, message: getErrorMessage(subscriptionError) })
    })
    unsubscribeDates = subscribeToWeekDateRecords(weekStart, weekEnd, (records) => {
      setDatesSnapshot({ weekStart, records })
    }, (subscriptionError) => {
      setDatesSnapshot({ weekStart, records: [] })
      setErrorState({ weekStart, message: getErrorMessage(subscriptionError) })
    })

    return () => {
      unsubscribeWeek?.()
      unsubscribeDates?.()
    }
  }, [weekEnd, weekStart])

  const syncWeekStats = useCallback(async (templateId, stats) => {
    setErrorState({ weekStart, message: '' })
    try {
      await ensureWeekRecord(weekStart, weekEnd, templateId, stats)
    } catch (syncError) {
      setErrorState({ weekStart, message: getErrorMessage(syncError) })
    }
  }, [weekEnd, weekStart])

  const saveReview = useCallback(async (review) => {
    setErrorState({ weekStart, message: '' })
    try {
      await updateWeekReview(weekStart, review)
    } catch (reviewError) {
      setErrorState({ weekStart, message: getErrorMessage(reviewError) })
      throw reviewError
    }
  }, [weekStart])

  const saveDayActivities = useCallback(async (date, initialRecord, activities) => {
    setErrorState({ weekStart, message: '' })
    const stats = getStats(activities)
    try {
      await ensureDateRecord(date, initialRecord)
      await updateDateRecord(date, {
        activities,
        stats,
        status: getStatus(initialRecord.isRestDay, stats),
      })
    } catch (activityError) {
      setErrorState({ weekStart, message: getErrorMessage(activityError) })
      throw activityError
    }
  }, [weekStart])

  const saveDayRest = useCallback(async (date, initialRecord, isRestDay) => {
    setErrorState({ weekStart, message: '' })
    const activities = isRestDay ? [] : initialRecord.activities
    const stats = getStats(activities)
    try {
      await ensureDateRecord(date, initialRecord)
      await updateDateRecord(date, {
        isRestDay,
        restDayOverride: true,
        activities,
        stats,
        status: getStatus(isRestDay, stats),
      })
    } catch (restError) {
      setErrorState({ weekStart, message: getErrorMessage(restError) })
      throw restError
    }
  }, [weekStart])

  return { weekRecord, dateRecords, loading, error, syncWeekStats, saveReview, saveDayActivities, saveDayRest }
}
