import { useEffect, useState } from 'react'
import { Button } from '@tacticus/ui-kit'
import type { GuildStyle } from './identity'

export type Overrides = Partial<
  Pick<GuildStyle, 'primary' | 'accent' | 'logo' | 'crestLayout'>
>

const layouts = { logo: 'Logo only', shield: 'Winged shield' } as const

export function GuildStyleControls({
  style,
  change
}: {
  style: GuildStyle
  change: (patch: Overrides) => void
}) {
  const [error, setError] = useState('')
  const [local, setLocal] = useState<string>()
  const hasLogo = !!(style.logo || style.fallbackLogo)
  useEffect(
    () => () => {
      if (local) URL.revokeObjectURL(local)
    },
    [local]
  )
  return (
    <details className="text-sm open:basis-full">
      <summary className="min-h-11 cursor-pointer py-3 font-medium">
        Guild style
        <span aria-hidden className="ml-2 inline-flex gap-1 align-middle">
          {(['primary', 'accent'] as const).map((key) => (
            <span
              key={key}
              className="size-3.5 rounded-full border border-white/40"
              style={{ backgroundColor: style[key] }}
            />
          ))}
        </span>
      </summary>
      <div className="grid grid-cols-2 items-center gap-1 pt-1 sm:flex sm:flex-wrap sm:gap-x-4">
        {hasLogo && (
          <div
            role="group"
            aria-label="Crest layout"
            className="col-span-2 grid grid-cols-2 gap-1 sm:flex"
          >
            {(['logo', 'shield'] as const).map((key) => {
              const active = (style.crestLayout ?? 'logo') === key
              return (
                <Button
                  key={key}
                  type="button"
                  size="sm"
                  className="min-h-11 grow px-2! aria-pressed:border aria-pressed:border-transparent"
                  variant={active ? 'default' : 'outline'}
                  aria-pressed={active}
                  onClick={() => {
                    if (!active) change({ ...style, crestLayout: key })
                  }}
                >
                  {layouts[key]}
                </Button>
              )
            })}
          </div>
        )}
        {(['primary', 'accent'] as const).map((key) => (
          <label
            key={key}
            className="inline-flex items-center gap-2 capitalize"
          >
            <input
              aria-label={'Guild ' + key + ' color'}
              className="size-11 cursor-pointer"
              type="color"
              value={style[key]}
              onChange={(e) => change({ ...style, [key]: e.target.value })}
            />
            {key}
          </label>
        ))}
        <label className="relative inline-flex min-h-11 cursor-pointer items-center justify-center rounded-md border border-(--card-border) px-2 focus-within:ring-2">
          {local ? 'Replace crest' : hasLogo ? 'Change crest' : 'Choose crest'}
          <input
            type="file"
            accept="image/png,image/webp,image/jpeg"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              if (
                !['image/png', 'image/webp', 'image/jpeg'].includes(
                  file.type
                ) ||
                file.size > 4 * 1024 * 1024
              ) {
                setError('Choose a PNG, WebP or JPEG up to 4 MB.')
                return
              }
              const url = URL.createObjectURL(file)
              setError('')
              setLocal(url)
              change({ ...style, logo: url })
            }}
          />
        </label>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="min-h-11"
          onClick={() => {
            setLocal(undefined)
            setError('')
            change({})
          }}
        >
          Reset
        </Button>
        <p
          role="status"
          className="col-span-2 basis-full text-xs text-secondary-wh40k"
        >
          {error ||
            (local
              ? 'This crest stays on your device. Reset restores the guild style.'
              : hasLogo
                ? 'The guild logo is used automatically when available. Changes only affect this preview and its PNGs.'
                : 'Changes only affect this preview and its PNGs. Your crest stays on this device.')}
        </p>
      </div>
    </details>
  )
}
