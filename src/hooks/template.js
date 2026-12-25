// Purpose: Subscribes to template data and exposes loading, errors, and template actions.
import { useCallback, useEffect, useState } from 'react'
import {
  createTemplate as createTemplateRequest,
  deleteTemplate as deleteTemplateRequest,
  setActiveTemplate as setActiveTemplateRequest,
  subscribeToActiveTemplate,
  subscribeToTemplates,
  updateTemplate as updateTemplateRequest,
} from '../api'

function getErrorMessage(error) {
  return error instanceof Error ? error.message : 'An unexpected template error occurred.'
}

export default function useTemplates() {
  const [templates, setTemplates] = useState([])
  const [activeTemplateId, setActiveTemplateId] = useState(null)
  const [activeTemplateLoading, setActiveTemplateLoading] = useState(true)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const handleError = (subscriptionError) => {
      setError(getErrorMessage(subscriptionError))
      setLoading(false)
      setActiveTemplateLoading(false)
    }

    let unsubscribeTemplates
    let unsubscribeActiveTemplate
    try {
      unsubscribeTemplates = subscribeToTemplates((nextTemplates) => {
        setTemplates(nextTemplates)
        setLoading(false)
      }, handleError)
      unsubscribeActiveTemplate = subscribeToActiveTemplate((templateId) => {
        setActiveTemplateId(templateId)
        setActiveTemplateLoading(false)
      }, handleError)
    } catch (subscriptionError) {
      handleError(subscriptionError)
    }

    return () => {
      unsubscribeTemplates?.()
      unsubscribeActiveTemplate?.()
    }
  }, [])

  const runRequest = useCallback(async (request) => {
    setError('')
    try {
      return await request()
    } catch (requestError) {
      setError(getErrorMessage(requestError))
      throw requestError
    }
  }, [])

  return {
    templates,
    activeTemplateId,
    activeTemplateLoading,
    loading,
    error,
    clearError: () => setError(''),
    createTemplate: (template) => runRequest(() => createTemplateRequest(template)),
    updateTemplate: (templateId, updates) => runRequest(() => updateTemplateRequest(templateId, updates)),
    deleteTemplate: (templateId) => runRequest(() => deleteTemplateRequest(templateId)),
    setActiveTemplate: (templateId) => runRequest(() => setActiveTemplateRequest(templateId)),
  }
}
