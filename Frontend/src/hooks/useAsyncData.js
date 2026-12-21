import { useCallback, useEffect, useRef, useState } from 'react'

export function useAsyncData(loader, key = null) {
  const loaderRef = useRef(loader)
  const [revision, setRevision] = useState(0)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    loaderRef.current = loader
  }, [loader])

  const refresh = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await loaderRef.current()
      setData(result)
      return result
    } catch (loadError) {
      setError(loadError.message || 'Could not load data.')
      throw loadError
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const task = window.setTimeout(() => { refresh().catch(() => {}) }, 0)
    return () => window.clearTimeout(task)
  }, [refresh, revision, key])

  return { data, setData, loading, error, refresh, reload: () => setRevision((value) => value + 1) }
}
