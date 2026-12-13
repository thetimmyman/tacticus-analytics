'use client'

import { useId, useState } from 'react'
import { ChevronDown, Eye, Lightbulb, Snowflake } from 'lucide-react'
import { Button } from '@tacticus/ui-kit'
import { useWinterTheme } from './WinterThemeProvider'
import { EffectToggle, type EffectProps } from './EffectToggle'

export function WinterThemeToggle({
  variant = 'full',
  className = ''
}: EffectProps) {
  const {
    isWinterThemeActive: active,
    toggleWinterTheme,
    snowIntensity,
    setSnowIntensity,
    showLights,
    setShowLights,
    showElves,
    setShowElves
  } = useWinterTheme()
  const [expanded, setExpanded] = useState(false)
  const panel = useId()
  const control = (
    <EffectToggle
      active={active}
      toggle={toggleWinterTheme}
      icon={Snowflake}
      label="Winter Wonderland Theme"
      description={
        active
          ? 'Snow and seasonal decorations on this device.'
          : 'Enable to see snow, lights, decorations and hidden elves.'
      }
      title={active ? 'Disable Winter Theme' : 'Enable Winter Theme'}
      shortLabel={active ? 'Winter Mode On' : 'Enable Winter Theme'}
      variant={variant}
      className={variant !== 'full' ? className : ''}
    />
  )
  if (variant !== 'full') return control
  return (
    <div
      className={
        'rounded-lg border border-(--card-border) bg-(--bg-secondary) p-3 ' +
        className
      }
    >
      {control}
      {active && (
        <>
          <Button
            variant="outline"
            type="button"
            onClick={() => setExpanded((value) => !value)}
            aria-expanded={expanded}
            aria-controls={panel}
            className="mt-2 min-h-11 w-full gap-2 text-sm"
          >
            Customize effects{' '}
            <ChevronDown
              aria-hidden
              className={'size-4 ' + (expanded ? 'rotate-180' : '')}
            />
          </Button>
          <div id={panel} hidden={!expanded} className="mt-3">
            <fieldset className="mb-1 min-w-0">
              <legend className="mb-1 text-sm font-medium text-primary-wh40k">
                Snow Intensity
              </legend>
              <div className="grid grid-cols-3 gap-1">
                {(['light', 'medium', 'heavy'] as const).map((value) => (
                  <button
                    key={value}
                    aria-pressed={snowIntensity === value}
                    onClick={() => setSnowIntensity(value)}
                    type="button"
                    className="min-h-11 rounded-md border border-(--card-border) text-xs text-primary-wh40k capitalize hover:inset-ring-1 aria-pressed:bg-accent-wh40k aria-pressed:font-bold aria-pressed:text-on-accent-wh40k"
                  >
                    {value}
                  </button>
                ))}
              </div>
            </fieldset>
            <EffectToggle
              label="Christmas lights"
              icon={Lightbulb}
              active={showLights}
              toggle={() => setShowLights(!showLights)}
            />
            <EffectToggle
              label="Hidden elves"
              icon={Eye}
              active={showElves}
              toggle={() => setShowElves(!showElves)}
            />
          </div>
        </>
      )}
    </div>
  )
}
