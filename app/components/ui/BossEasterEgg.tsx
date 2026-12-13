'use client'

import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode
} from 'react'
import { Sparkles } from 'lucide-react'
import { useMediaQuery } from '@/app/lib/hooks/useMediaQuery'
import {
  bossEasterEggConfigs,
  defaultEasterEggConfig,
  type BossEasterEggConfig,
  type BossIntervention
} from '@/app/lib/config/boss-easter-eggs'
import { useBossEasterEggSafe } from '@/app/components/seasonal/BossEasterEggProvider'
import { BossEasterEggInterventionMessage } from './BossEasterEggInterventionMessage'

interface Message {
  config: BossEasterEggConfig
  intervention: BossIntervention
  effect?: BossEasterEggConfig['visualEffects'][number]
}

const Trigger = createContext<{ toggle: () => void; open: boolean } | null>(
  null
)

export function BossMessageTrigger({ children }: { children: ReactNode }) {
  const message = useContext(Trigger)
  if (!message) return <>{children}</>
  return (
    <button
      type="button"
      aria-pressed={message.open}
      onClick={message.toggle}
      title={message.open ? 'Dismiss boss message' : 'Play a boss message'}
      className="inline-flex min-h-11 min-w-0 items-center gap-2 rounded-lg text-left wrap-anywhere hover:underline focus-visible:outline-2 focus-visible:outline-(--text-primary)"
    >
      {children}
      <Sparkles aria-hidden className="size-4 shrink-0" />
      <span className="sr-only">Boss message</span>
    </button>
  )
}

export function BossEasterEgg({
  children,
  bossName
}: {
  children: ReactNode
  bossName?: string
}) {
  const { isBossEasterEggEnabled } = useBossEasterEggSafe()
  const reduce = useMediaQuery('(prefers-reduced-motion: reduce)')
  const enabled = isBossEasterEggEnabled && !reduce
  const config =
    (bossName && bossEasterEggConfigs[bossName.toLowerCase()]) ||
    defaultEasterEggConfig
  const [message, setMessage] = useState<Message | null>(null)
  const last = useRef<BossIntervention | null>(null)
  const open = enabled && message?.config === config

  const play = useCallback(() => {
    const fresh = config.interventions.filter((item) => item !== last.current)
    const choices = fresh.length ? fresh : config.interventions
    const intervention = choices[Math.floor(Math.random() * choices.length)]
    if (!intervention) return
    last.current = intervention
    const effect = config.visualEffects.find(
      (item) => Math.random() < item.chance
    )
    setMessage({ config, intervention, effect })
  }, [config])

  useEffect(() => {
    if (!message) return
    const close = () => setMessage(null)
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) close()
    }
    const timer = setTimeout(
      close,
      open ? 4000 + message.intervention.duration : 0
    )
    document.addEventListener('keydown', dismiss)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('keydown', dismiss)
    }
  }, [message, open])

  useEffect(() => {
    if (!enabled || open) return
    const surprise = () => {
      if (
        document.visibilityState !== 'visible' ||
        document.querySelector('[aria-modal="true"]')
      )
        return
      if (Math.random() < 0.1) play()
    }
    let interval: ReturnType<typeof setInterval> | undefined
    const timer = setTimeout(
      () => {
        surprise()
        interval = setInterval(surprise, 120000)
      },
      15000 + Math.random() * 15000
    )
    return () => {
      clearTimeout(timer)
      clearInterval(interval)
    }
  }, [enabled, play, open])

  const toggle = () => {
    if (open) setMessage(null)
    else play()
  }
  return (
    <Trigger.Provider value={enabled ? { open, toggle } : null}>
      {children}
      {open && (
        <BossEasterEggInterventionMessage
          config={config}
          currentIntervention={message.intervention}
          effect={message.effect}
        />
      )}
    </Trigger.Provider>
  )
}
