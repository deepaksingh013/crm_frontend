import { useCallback, useEffect, useRef, useState } from 'react'
import axios from 'axios'
import Cookies from 'js-cookie'

const API_URL = process.env.REACT_APP_API_URL?.trim()

// Drops empty values so they don't reach the query string
const cleanParams = (params = {}) =>
  Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== null && value !== ''
    )
  )

export const getReportErrorMessage = (error) =>
  error?.response?.data?.message || error?.message || 'Something went wrong'

// One GET call to the report APIs (dashboard / performance / overdue / duplicates)
export const fetchReport = async (path, params, signal) => {
  const response = await axios.get(`${API_URL}${path}`, {
    params: cleanParams(params),
    headers: { Authorization: `Bearer ${Cookies.get('token')}` },
    signal,
  })

  return response.data
}

// One POST call (assign / transfer actions on report pages)
export const postReport = async (path, body) => {
  const response = await axios.post(`${API_URL}${path}`, body, {
    headers: { Authorization: `Bearer ${Cookies.get('token')}` },
  })

  return response.data
}

// Loads `path` with `params` and reloads whenever they change.
// Each call keeps its own loading / error / data, so a page can
// run several report calls side by side.
//
// Pass `enabled: false` to skip the call (e.g. until a value is picked).
export const useReport = (path, params = {}, { enabled = true } = {}) => {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(enabled)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const paramsKey = JSON.stringify(cleanParams(params))
  const latestRequest = useRef(0)

  useEffect(() => {
    if (!enabled || !path) {
      setLoading(false)
      return undefined
    }

    const controller = new AbortController()
    const requestId = latestRequest.current + 1
    latestRequest.current = requestId

    setLoading(true)
    setError('')

    fetchReport(path, JSON.parse(paramsKey), controller.signal)
      .then((result) => {
        if (latestRequest.current === requestId) setData(result)
      })
      .catch((err) => {
        if (axios.isCancel(err) || latestRequest.current !== requestId) return
        setError(getReportErrorMessage(err))
      })
      .finally(() => {
        if (latestRequest.current === requestId) setLoading(false)
      })

    return () => controller.abort()
  }, [path, paramsKey, enabled, reloadKey])

  const reload = useCallback(() => setReloadKey((key) => key + 1), [])

  return { data, loading, error, reload }
}
