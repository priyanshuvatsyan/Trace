// Purpose: Subscribes to a date's progress record and exposes optimistic daily updates.
import { useCallback, useEffect, useState } from 'react'
import {
  ensureDateRecord,
  markDateCheckedIn,
  subscribeToDateRecord,
  updateDateRecord,
} from '../api'
import { db } from '../firebase'

function getErrorMessage(error) {
  return error instanceof Error ? error.message : 'An unexpected daily progress error occurred.'
}

export default function useDateRecord(date, initialRecord, ready) {
  const [record, setRecord] = useState(null)
  const [loading, setLoading] = useState(Boolean(db))
  const [error, setError] = useState('')
  const currentPlanSignature = record
    ? JSON.stringify({
      templateId: record.templateId,
      isRestDay: record.isRestDay,
      activities: (record.activities ?? []).map(({ id, name, category, duration }) => ({ id, name, category, duration })),
    })
    : ''

  useEffect(() => {
    if (!db) return undefined
    const unsubscribe = subscribeToDateRecord(date, (nextRecord) => {
      setRecord(nextRecord)
      setLoading(false)
    }, (subscriptionError) => {
      setError(getErrorMessage(subscriptionError))
      setLoading(false)
    })

    return () => unsubscribe?.()
  }, [date])

  useEffect(() => {
    if (!ready || loading || error) return
    ensureDateRecord(date, initialRecord).catch((initializationError) => {
      setError(getErrorMessage(initializationError))
    })
  }, [currentPlanSignature, date, error, initialRecord, loading, ready])

  const updateLocal = useCallback((updates) => {
    setRecord((current) => current ? { ...current, ...updates } : current)
  }, [])

  const save = useCallback(async (updates) => {
    setError('')
    setRecord((current) => current ? { ...current, ...updates } : current)
    try {
      await updateDateRecord(date, updates)
    } catch (saveError) {
      setError(getErrorMessage(saveError))
      throw saveError
    }
  }, [date])

  const checkIn = useCallback(async () => {
    setError('')
    setRecord((current) => current ? { ...current, checkedInAt: new Date() } : current)
    try {
      await markDateCheckedIn(date)
    } catch (checkInError) {
      setError(getErrorMessage(checkInError))
      throw checkInError
    }
  }, [date])

  return { record, loading, error, updateLocal, save, checkIn }
}
