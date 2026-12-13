'use client'

// Styles live in WinterThemeProvider's global style block, which mounts with them.

import React, { useState, useEffect } from 'react'
import {
  Bell,
  Gift,
  Snowflake as SnowflakeIcon,
  Sparkles,
  Star,
  TreePine
} from 'lucide-react'

type WinterFloatingIcon = 'gift' | 'tree' | 'star' | 'bell' | 'sparkle' | 'snow'

const WINTER_FLOATING_ICONS = {
  gift: Gift,
  tree: TreePine,
  star: Star,
  bell: Bell,
  sparkle: Sparkles,
  snow: SnowflakeIcon
} as const

export function FloatingGifts() {
  const [gifts, setGifts] = useState<
    Array<{
      id: number
      x: number
      icon: WinterFloatingIcon
      delay: number
      duration: number
    }>
  >([])
  const timeoutsRef = React.useRef<Set<NodeJS.Timeout>>(new Set())

  useEffect(() => {
    const currentTimeouts = timeoutsRef.current
    const giftIcons: WinterFloatingIcon[] = [
      'gift',
      'sparkle',
      'tree',
      'star',
      'bell',
      'snow'
    ]

    const spawnGift = () => {
      if (Math.random() < 0.3) {
        const icon =
          giftIcons[Math.floor(Math.random() * giftIcons.length)] ?? 'gift'
        const newGift = {
          id: Date.now() + Math.random(),
          x: Math.random() * 100,
          icon,
          delay: Math.random() * 2,
          duration: 15 + Math.random() * 10
        }

        setGifts((prev) => [...prev.slice(-8), newGift])

        const timeout = setTimeout(
          () => {
            setGifts((prev) => prev.filter((g) => g.id !== newGift.id))
            currentTimeouts.delete(timeout)
          },
          (newGift.duration + newGift.delay) * 1000
        )
        currentTimeouts.add(timeout)
      }
    }

    const interval = setInterval(spawnGift, 3000)
    spawnGift()

    return () => {
      clearInterval(interval)
      currentTimeouts.forEach(clearTimeout)
      currentTimeouts.clear()
    }
  }, [])

  return (
    <>
      {gifts.map((gift) => (
        <div
          key={gift.id}
          className="winter-floating-gift"
          style={{
            left: `${gift.x}%`,
            animationDuration: `${gift.duration}s`,
            animationDelay: `${gift.delay}s`
          }}
        >
          {(() => {
            const FloatingIcon = WINTER_FLOATING_ICONS[gift.icon]
            return <FloatingIcon className="h-8 w-8 text-red-200" />
          })()}
        </div>
      ))}
    </>
  )
}

function CollectiblePresent({
  side,
  y,
  onCollect
}: {
  side: 'left' | 'right'
  y: number
  onCollect: () => void
}) {
  const [isCollected, setIsCollected] = useState(false)

  // The gifts are decorative. React to nearby touches and pointer motion
  // without ever taking the tap away from a link or control underneath.
  useEffect(() => {
    if (isCollected) return
    const collect = (event: PointerEvent) => {
      const dx = event.clientX - (side === 'left' ? 11 : window.innerWidth - 11)
      const dy = event.clientY - ((window.innerHeight * y) / 100 + 10)
      if (Math.abs(dx) > 28 || Math.abs(dy) > 32) return
      setIsCollected(true)
      onCollect()
    }
    window.addEventListener('pointermove', collect, { passive: true })
    window.addEventListener('pointerdown', collect, { passive: true })
    return () => {
      window.removeEventListener('pointermove', collect)
      window.removeEventListener('pointerdown', collect)
    }
  }, [isCollected, side, y, onCollect])

  if (isCollected) {
    return (
      <div className="winter-present-burst" style={{ [side]: 1, top: `${y}%` }}>
        {[
          { key: 'sparkle', Icon: Sparkles },
          { key: 'star', Icon: Star },
          { key: 'snow', Icon: SnowflakeIcon },
          { key: 'gift', Icon: Gift }
        ].map(({ key, Icon }, i) => (
          <span
            key={key}
            className="present-sparkle"
            style={{ '--angle': `${i * 90}deg` } as React.CSSProperties}
          >
            <Icon className="h-4 w-4" />
          </span>
        ))}
      </div>
    )
  }

  return (
    <div
      className="winter-collectible-present"
      style={{ [side]: 1, top: `${y}%` }}
    >
      <Gift className="size-5 text-red-300" />
    </div>
  )
}

export function RandomPresents() {
  const [presents, setPresents] = useState<
    Array<{ id: number; side: 'left' | 'right'; y: number }>
  >([])
  const timeoutsRef = React.useRef<Set<NodeJS.Timeout>>(new Set())

  useEffect(() => {
    const currentTimeouts = timeoutsRef.current
    const spawnPresent = () => {
      if (Math.random() < 0.2) {
        const newPresent = {
          id: Date.now(),
          side:
            window.innerWidth < 1024 && Math.random() < 0.5
              ? ('left' as const)
              : ('right' as const),
          y: 20 + Math.random() * 60
        }
        setPresents((prev) => (prev.length < 3 ? [...prev, newPresent] : prev))
      }
    }

    const interval = setInterval(spawnPresent, 8000)
    const initialTimeout = setTimeout(spawnPresent, 2000)
    currentTimeouts.add(initialTimeout)

    return () => {
      clearInterval(interval)
      currentTimeouts.forEach(clearTimeout)
      currentTimeouts.clear()
    }
  }, [])

  const collectPresent = (id: number) => {
    const timeout = setTimeout(() => {
      setPresents((prev) => prev.filter((p) => p.id !== id))
      timeoutsRef.current.delete(timeout)
    }, 800)
    timeoutsRef.current.add(timeout)
  }

  return (
    <>
      {presents.map((present) => (
        <CollectiblePresent
          key={present.id}
          side={present.side}
          y={present.y}
          onCollect={() => collectPresent(present.id)}
        />
      ))}
    </>
  )
}

export interface Firework {
  id: number
  x: number
  y: number
  color: string
  particles: Array<{ angle: number; distance: number; delay: number }>
}

export function FireworksDisplay({ fireworks }: { fireworks: Firework[] }) {
  return (
    <>
      {fireworks.map((fw) => (
        <div
          key={fw.id}
          className="winter-firework"
          style={{ left: `${fw.x}px`, top: `${fw.y}px` }}
        >
          <div
            className="firework-burst"
            style={{ '--fw-color': fw.color } as React.CSSProperties}
          >
            {fw.particles.map((p) => (
              <div
                key={`${p.angle}-${p.distance}`}
                className="firework-particle"
                style={
                  {
                    '--angle': `${p.angle}deg`,
                    '--distance': `${p.distance}px`,
                    animationDelay: `${p.delay}s`
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
          <div className="firework-sparkles">
            {[0, 45, 90, 135, 180, 225, 270, 315].map((angle, angleIndex) => (
              <span
                key={`fw-sparkle-angle-${angle}`}
                className="firework-sparkle"
                style={
                  {
                    '--angle': `${angle}deg`,
                    animationDelay: `${angleIndex * 0.05}s`
                  } as React.CSSProperties
                }
              >
                <Sparkles className="h-3 w-3" />
              </span>
            ))}
          </div>
        </div>
      ))}
    </>
  )
}
