import { useCallback, useEffect, useState } from 'react'

/**
 * Runs an async loader on mount (and whenever `load` changes) and exposes the
 * result plus `reload`/`setData` for after writes.
 *
 * Pass a loader wrapped in useCallback, so React's hook rules can check its
 * dependencies and it only re-runs when they change.
 */
export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | undefined>(undefined)
  const [error, setError] = useState<unknown>(undefined)

  const reload = useCallback(async () => {
    try {
      setData(await load())
      setError(undefined)
    } catch (e) {
      setError(e)
    }
  }, [load])

  useEffect(() => {
    let cancelled = false
    load().then(
      (value) => !cancelled && setData(value),
      (e: unknown) => !cancelled && setError(e),
    )
    return () => {
      cancelled = true
    }
  }, [load])

  return { data, error, reload, setData }
}
