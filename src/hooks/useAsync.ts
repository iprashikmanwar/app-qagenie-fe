import { useCallback, useEffect, useRef, useState } from 'react'
import { HttpError } from '@/services'

export interface AsyncState<T> {
  data: T | null
  loading: boolean
  error: string | null
  /** 0 when no backend is reachable (network error) — used to show a
   *  "backend not connected" hint vs. a real server error. */
  errorStatus: number | null
  reload: () => void
}

function toMessage(err: unknown): { message: string; status: number | null } {
  if (err instanceof HttpError) return { message: err.message, status: err.status }
  if (err instanceof Error) return { message: err.message, status: null }
  return { message: 'Something went wrong', status: null }
}

/**
 * Runs an async loader (typically a service call) on mount and whenever the
 * provided deps change, exposing {data, loading, error, reload}. Aborts the
 * in-flight request on unmount / re-run.
 */
export function useAsync<T>(
  loader: (signal: AbortSignal) => Promise<T>,
  deps: readonly unknown[] = [],
): AsyncState<T> {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [errorStatus, setErrorStatus] = useState<number | null>(null)
  const [tick, setTick] = useState(0)
  const loaderRef = useRef(loader)
  loaderRef.current = loader

  const reload = useCallback(() => setTick((t) => t + 1), [])

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    setLoading(true)
    setError(null)
    setErrorStatus(null)
    loaderRef
      .current(controller.signal)
      .then((result) => {
        if (active) setData(result)
      })
      .catch((err) => {
        if (!active || controller.signal.aborted) return
        const { message, status } = toMessage(err)
        setError(message)
        setErrorStatus(status)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
      controller.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, ...deps])

  return { data, loading, error, errorStatus, reload }
}
