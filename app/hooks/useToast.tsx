'use client'

import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useRef,
  useMemo
} from 'react'
import { applyMechanicusVoice } from '@tacticus/app-core/mechanicus-voice'

export interface Toast {
  id: string
  type: 'success' | 'error' | 'warning' | 'info'
  title: string
  description?: string
  duration?: number
}

interface ToastContextType {
  toasts: Toast[]
  addToast: (toast: Omit<Toast, 'id'>) => void
  removeToast: (id: string) => void
  clearToasts: () => void
  setReading: (reading: boolean) => void
}

const ToastContext = createContext<ToastContextType | undefined>(undefined)

let toastCounter = 0

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const [reading, setReading] = useState(false)
  const [hidden, setHidden] = useState(false)
  const remaining = useRef(new Map<string, number>())

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const addToast = useCallback((toast: Omit<Toast, 'id'>) => {
    const id = `toast-${Date.now()}-${++toastCounter}`
    setToasts((previous) => [...previous, { ...toast, id }])
  }, [])

  useEffect(() => {
    const update = () => setHidden(document.visibilityState === 'hidden')
    update()
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])

  // Keep the remainder when another message arrives, the reader pauses or
  // the tab goes into the background. Zero duration always means persistent.
  useEffect(() => {
    const durations = remaining.current
    const present = new Set(toasts.map((item) => item.id))
    for (const id of durations.keys())
      if (!present.has(id)) durations.delete(id)
    if (reading || hidden || toasts.length === 0) return
    const started = Date.now()
    const timers = new Map<string, number>()
    for (const item of toasts) {
      if (item.duration === 0) continue
      const time = durations.get(item.id) ?? item.duration ?? 5000
      durations.set(item.id, time)
      timers.set(
        item.id,
        window.setTimeout(() => removeToast(item.id), time)
      )
    }
    return () => {
      const elapsed = Math.max(0, Date.now() - started)
      for (const [id, timer] of timers) {
        window.clearTimeout(timer)
        durations.set(id, Math.max(0, (durations.get(id) ?? 0) - elapsed))
      }
    }
  }, [toasts, removeToast, reading, hidden])

  const clearToasts = useCallback(() => {
    setToasts([])
  }, [])

  return (
    <ToastContext.Provider
      value={{ toasts, addToast, removeToast, clearToasts, setReading }}
    >
      {children}
    </ToastContext.Provider>
  )
}

export function useToastContext() {
  const context = useContext(ToastContext)
  const [isClient, setIsClient] = useState(false)

  useEffect(() => {
    setIsClient(true)
  }, [])

  if (!isClient || !context) {
    // No-op during SSR or outside the provider.
    return {
      toasts: [],
      addToast: () => {},
      removeToast: () => {},
      clearToasts: () => {},
      setReading: () => {}
    }
  }
  return context
}

export function useToast() {
  const { addToast, removeToast, clearToasts } = useToastContext()

  return useMemo(() => {
    // Failure toasts only: themes the description, or the title when absent.
    const themed = (title: string, description?: string) =>
      description
        ? { title, description: applyMechanicusVoice({ message: description }) }
        : { title: applyMechanicusVoice({ message: title }) }
    return {
      toast: {
        success: (title: string, description?: string, duration?: number) =>
          addToast({ type: 'success', title, description, duration }),
        error: (title: string, description?: string, duration?: number) =>
          addToast({ type: 'error', ...themed(title, description), duration }),
        warning: (title: string, description?: string, duration?: number) =>
          addToast({
            type: 'warning',
            ...themed(title, description),
            duration
          }),
        info: (title: string, description?: string, duration?: number) =>
          addToast({ type: 'info', title, description, duration })
      },
      dismiss: removeToast,
      dismissAll: clearToasts
    }
  }, [addToast, removeToast, clearToasts])
}
