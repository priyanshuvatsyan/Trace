// Purpose: Subscribes to date records for an Activity dashboard date range.
import { useEffect, useState } from 'react'
import { subscribeToDateRecords } from '../api'
import { db } from '../firebase'

function getErrorMessage(error) {
  return error instanceof Error ? error.message : 'An unexpected activity history error occurred.'
}

export default function useActivityRecords(startDate, endDate) {
  const rangeKey = `${startDate}:${endDate}`
  const [snapshot, setSnapshot] = useState({ rangeKey: '', records: [] })
  const [errorSnapshot, setErrorSnapshot] = useState({
    rangeKey,
    message: db ? '' : 'Firebase is not configured. Configure Firebase to load activity data.',
  })
  const records = snapshot.rangeKey === rangeKey ? snapshot.records : []
  const loading = Boolean(db) && snapshot.rangeKey !== rangeKey
  const error = errorSnapshot.rangeKey === rangeKey
    ? errorSnapshot.message
    : db
      ? ''
      : 'Firebase is not configured. Configure Firebase to load activity data.'

  useEffect(() => {
    if (!db) return undefined
    const unsubscribe = subscribeToDateRecords(startDate, endDate, (nextRecords) => {
      setSnapshot({ rangeKey, records: nextRecords })
      setErrorSnapshot({ rangeKey, message: '' })
    }, (subscriptionError) => {
      setSnapshot({ rangeKey, records: [] })
      setErrorSnapshot({ rangeKey, message: getErrorMessage(subscriptionError) })
    })

    return () => unsubscribe?.()
  }, [endDate, rangeKey, startDate])

  return { records, loading, error }
}
