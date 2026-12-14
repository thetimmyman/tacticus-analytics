'use client'

import { useEffect, useState } from 'react'

const endpoint = '/api/gdpr/my-data'
const interval = 3000

type ExportState =
  | { kind: 'idle' | 'recovering' | 'creating' }
  | {
      kind: 'createError' | 'recoverError' | 'failed' | 'expired'
      message: string
    }
  | { kind: 'checking'; requestId: string }
  | { kind: 'checkError'; requestId: string; message: string }
  | { kind: 'ready'; requestId: string; href: string; expiresAt?: string }

interface ExportResponse {
  requestId?: string | null
  status?: string
  downloadUrl?: string | null
  expiresAt?: string | null
}

const expired: ExportState = {
  kind: 'expired',
  message: 'This export has expired. Request a new copy.'
}

function startCheck(data: ExportResponse): ExportState {
  if (typeof data.requestId !== 'string' || !data.requestId.trim())
    throw new Error('No export reference')
  return { kind: 'checking', requestId: data.requestId }
}

export function useDataExport(local: boolean) {
  const [open, setOpen] = useState(false)
  const [state, setState] = useState<ExportState>({ kind: 'idle' })

  function changeOpen(next: boolean) {
    setOpen(next)
    // Do not restart a POST. Only the local service supports looking up
    // the latest export. Hosted checks need the original reference.
    if (next && local && state.kind !== 'creating')
      setState({ kind: 'recovering' })
    if (!next && state.kind === 'ready')
      setState({ kind: 'checking', requestId: state.requestId })
  }

  async function request() {
    if (state.kind !== 'idle' && state.kind !== 'createError') return
    setState({ kind: 'creating' })
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      })
      if (!response.ok) throw new Error('Request failed')
      // The creation response has no download link, even for a completed job.
      setState(startCheck(await response.json()))
    } catch {
      setState({
        kind: 'createError',
        message: 'Could not confirm the export request. Try again.'
      })
    }
  }

  useEffect(() => {
    if (!open || (state.kind !== 'checking' && state.kind !== 'recovering'))
      return
    const current = state
    const controller = new AbortController()
    const { signal } = controller
    let timer: ReturnType<typeof setTimeout>
    let attempts = 0
    async function read() {
      const id = current.kind === 'checking' ? current.requestId : null
      const path = id ? endpoint + '/' + encodeURIComponent(id) : endpoint
      try {
        const response = await fetch(path, { signal, cache: 'no-store' })
        if (signal.aborted) return
        if (id && response.status === 404) {
          setState({
            kind: 'failed',
            message: 'This export is no longer available. Request a new copy.'
          })
          return
        }
        if (!response.ok) throw new Error('Export unavailable')
        const data: ExportResponse = await response.json()
        if (signal.aborted) return
        if (!id) {
          setState(
            data.status === 'idle' && !data.requestId
              ? { kind: 'idle' }
              : startCheck(data)
          )
          return
        }
        if (data.requestId !== id) throw new Error('Unconfirmed export')
        if (data.status === 'pending' || data.status === 'processing') {
          // Wait for one response before scheduling another. Give slow
          // exports a manual continuation instead of polling indefinitely.
          if (++attempts >= 21)
            setState({
              kind: 'checkError',
              requestId: id,
              message:
                'Your export is still in progress. Check again in a moment.'
            })
          else timer = setTimeout(read, interval)
          return
        }
        if (data.status === 'failed') {
          setState({
            kind: 'failed',
            message: 'The export could not be prepared. Request a new copy.'
          })
          return
        }
        if (data.status !== 'completed') throw new Error('Unknown status')
        if (data.expiresAt && Date.parse(data.expiresAt) <= Date.now()) {
          setState(expired)
          return
        }
        const href = data.downloadUrl
        if (
          !href ||
          (local ? href !== path + '/download' : !/^https?:\/\//i.test(href))
        )
          throw new Error('No download')
        setState({
          kind: 'ready',
          requestId: id,
          href,
          expiresAt: data.expiresAt ?? undefined
        })
      } catch {
        if (signal.aborted) return
        setState(
          id
            ? {
                kind: 'checkError',
                requestId: id,
                message:
                  'Could not check this export. Check again to resume the same request.'
              }
            : {
                kind: 'recoverError',
                message: 'Could not check your latest local export. Try again.'
              }
        )
      }
    }
    void read()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [open, state, local])

  useEffect(() => {
    if (!open || state.kind !== 'ready' || !state.expiresAt) return
    const remaining = Date.parse(state.expiresAt) - Date.now()
    if (!Number.isFinite(remaining) || remaining > 2147483647) return
    const timer = setTimeout(() => setState(expired), Math.max(0, remaining))
    return () => clearTimeout(timer)
  }, [open, state])

  function retry() {
    if (state.kind === 'recoverError') setState({ kind: 'recovering' })
    if (state.kind === 'checkError')
      setState({ kind: 'checking', requestId: state.requestId })
  }

  return {
    open,
    changeOpen,
    state,
    request,
    retry,
    reset: () => setState({ kind: 'idle' })
  }
}
