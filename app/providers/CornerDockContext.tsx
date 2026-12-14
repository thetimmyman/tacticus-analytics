'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from 'react'

interface CornerDockContextValue {
  dockActive: boolean
  registerDock: () => () => void
  systemStatus: boolean
  registerSystemStatus: () => () => void
  mobile: HTMLDivElement | null
  desktop: HTMLDivElement | null
  setMobile: (slot: HTMLDivElement | null) => void
  setDesktop: (slot: HTMLDivElement | null) => void
}

const CornerDockContext = createContext<CornerDockContextValue>({
  dockActive: false,
  registerDock: () => () => {},
  systemStatus: false,
  registerSystemStatus: () => () => {},
  mobile: null,
  desktop: null,
  setMobile: () => {},
  setDesktop: () => {}
})

function useRegistrations() {
  const [count, setCount] = useState(0)
  const register = useCallback(() => {
    setCount((c) => c + 1)
    return () => setCount((c) => Math.max(0, c - 1))
  }, [])
  return [count > 0, register] as const
}

export function CornerDockProvider({
  children
}: {
  children: React.ReactNode
}) {
  const [dockActive, registerDock] = useRegistrations()
  const [systemStatus, registerSystemStatus] = useRegistrations()
  const [mobile, setMobile] = useState<HTMLDivElement | null>(null)
  const [desktop, setDesktop] = useState<HTMLDivElement | null>(null)
  const value = useMemo(
    () => ({
      dockActive,
      registerDock,
      systemStatus,
      registerSystemStatus,
      mobile,
      desktop,
      setMobile,
      setDesktop
    }),
    [
      dockActive,
      registerDock,
      systemStatus,
      registerSystemStatus,
      mobile,
      desktop
    ]
  )
  return (
    <CornerDockContext.Provider value={value}>
      {children}
    </CornerDockContext.Provider>
  )
}

export function useCornerDock() {
  return useContext(CornerDockContext)
}

/** Navigation renders two responsive layouts. One global sync control moves
 * between these slots without restarting a request or losing its cooldown. */
export function StatusSlot({ layout }: { layout: 'desktop' | 'mobile' }) {
  const { setMobile, setDesktop } = useCornerDock()
  return (
    <div
      className="shrink-0 empty:hidden"
      ref={layout === 'mobile' ? setMobile : setDesktop}
    />
  )
}

/** Keep platform checks scoped to the hosted dashboard. */
export function HostedStatusScope() {
  const { registerSystemStatus } = useCornerDock()
  useEffect(registerSystemStatus, [registerSystemStatus])
  return null
}
