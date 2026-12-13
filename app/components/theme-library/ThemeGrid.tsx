import { Check, Eye } from 'lucide-react'
import type { KeyboardEvent } from 'react'
import type { GuildTheme } from '@/app/lib/theme-system'
import type { ThemeEntry } from './catalogue'
import { ThemeSample } from './ThemeSample'

interface Props {
  items: ThemeEntry[]
  active: string
  preview: string | null
  palette?: GuildTheme
  disabled: boolean
  onChoose: (code: string) => void
}
export function ThemeGrid({
  items,
  active,
  preview,
  palette,
  disabled,
  onChoose
}: Props) {
  const selected = preview ?? active
  const tabStop = items.some((item) => item.code === selected)
    ? selected
    : items[0]?.code
  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const buttons = Array.from(
      event.currentTarget.parentElement?.querySelectorAll('button') ?? []
    )
    if (buttons.length === 0) return
    const columns = buttons.filter(
      (button) => button.offsetTop === buttons[0]?.offsetTop
    ).length
    let next = index
    switch (event.key) {
      case 'ArrowRight':
        next = (index + 1) % buttons.length
        break
      case 'ArrowLeft':
        next = (index + buttons.length - 1) % buttons.length
        break
      case 'ArrowDown':
        next =
          index + columns < buttons.length ? index + columns : index % columns
        break
      case 'ArrowUp':
        next =
          index >= columns
            ? index - columns
            : index +
              Math.floor((buttons.length - 1 - index) / columns) * columns
        break
      case 'Home':
        next = 0
        break
      case 'End':
        next = buttons.length - 1
        break
      default:
        return
    }
    event.preventDefault()
    buttons[next]?.focus()
    buttons[next]?.click()
  }
  return (
    <div
      role="radiogroup"
      aria-label="Theme previews"
      className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6"
    >
      {items.map((item, index) => {
        const { code, name, group } = item
        const saved = code === active
        const trying = code === preview
        const shown = (saved && !preview) || trying ? palette : undefined
        const swatch = shown ?? item.palette
        return (
          <button
            type="button"
            role="radio"
            key={code}
            aria-checked={selected === code}
            aria-current={saved ? 'true' : undefined}
            tabIndex={code === tabStop ? 0 : -1}
            onClick={() => onChoose(code)}
            onKeyDown={(e) => navigate(e, index)}
            disabled={disabled}
            className="group flex min-w-0 scroll-mt-56 scroll-mb-20 flex-col rounded-xl border border-(--card-border) bg-(--dropdown-bg-solid) p-1.5 text-left text-primary-wh40k hover:border-(--accent) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--text-primary) aria-checked:border-(--accent) aria-checked:inset-ring-1 aria-checked:inset-ring-(--accent) sm:scroll-mt-40"
          >
            <ThemeSample item={item} palette={swatch} />
            <span className="flex w-full grow flex-col justify-between gap-1 px-1 pt-1.5 pb-0.5">
              <span className="text-sm leading-tight font-semibold wrap-anywhere">
                {name}
              </span>
              <span className="flex flex-wrap items-center justify-between gap-x-1 text-xs text-secondary-wh40k">
                {saved || trying ? (
                  <span className="inline-flex items-center gap-1 font-medium text-primary-wh40k">
                    {saved ? (
                      <Check aria-hidden className="size-3.5" />
                    ) : (
                      <Eye aria-hidden className="size-3.5" />
                    )}
                    {saved ? 'Current' : 'Preview'}
                  </span>
                ) : (
                  group
                )}
                <span aria-hidden className="flex gap-0.5">
                  {[
                    swatch.primary,
                    swatch.secondary,
                    swatch.semanticOverrides?.accent ?? swatch.accent
                  ].map((color, i) => (
                    <span
                      key={['primary', 'secondary', 'accent'][i]}
                      className="size-2.5 rounded-full border border-(--text-primary)/25"
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </span>
              </span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
