'use client'
import { Input } from '@tacticus/ui-kit'
import type { BrandingStepProps } from '../_lib/cluster-types'
import { Field, SkipStep } from './Field'

export function StepBranding({
  data,
  setData,
  skipBranding,
  setSkipBranding,
  errors = {}
}: BrandingStepProps) {
  return (
    <>
      <SkipStep
        label="Use default branding"
        checked={skipBranding}
        change={setSkipBranding}
      />
      {skipBranding ? (
        <p className="text-sm text-secondary-wh40k">
          Your custom colors and links won’t be submitted.
        </p>
      ) : (
        <div className="space-y-(--kit-pad)">
          <div className="grid grid-cols-1 gap-(--kit-gap) md:grid-cols-3">
            {(
              [
                ['primaryColor', 'Primary color'],
                ['secondaryColor', 'Secondary color'],
                ['accentColor', 'Accent color']
              ] as const
            ).map(([id, label]) => (
              <Field key={id} label={label} id={id} error={errors[id]}>
                <div className="flex items-center gap-2">
                  <input
                    aria-label={'Choose ' + label.toLowerCase()}
                    type="color"
                    className="size-11 shrink-0 cursor-pointer rounded-lg border border-(--card-border) bg-(--card-bg)"
                    value={
                      /^#[\da-f]{6}$/i.test(data[id]) ? data[id] : '#000000'
                    }
                    onChange={(e) => setData({ ...data, [id]: e.target.value })}
                  />
                  <Input
                    id={id}
                    className="min-h-11 min-w-0 font-mono"
                    value={data[id]}
                    maxLength={7}
                    spellCheck={false}
                    onChange={(e) => setData({ ...data, [id]: e.target.value })}
                    aria-invalid={!!errors[id]}
                    aria-describedby={errors[id] ? id + '-hint' : undefined}
                  />
                </div>
              </Field>
            ))}
          </div>
          <div className="overflow-hidden rounded-xl border border-(--card-border)">
            <div className="flex h-5" aria-hidden="true">
              {(['primaryColor', 'secondaryColor', 'accentColor'] as const).map(
                (color) => (
                  <span
                    key={color}
                    className={color === 'primaryColor' ? 'flex-3' : 'flex-1'}
                    style={{ backgroundColor: data[color] }}
                  />
                )
              )}
            </div>
            <p className="px-3 py-2 font-semibold wrap-anywhere">
              {data.displayName}
            </p>
          </div>
          <div className="grid gap-(--kit-gap) sm:grid-cols-2">
            {(
              [
                ['logoUrl', 'Logo URL'],
                ['bannerUrl', 'Banner URL']
              ] as const
            ).map(([id, label]) => (
              <Field key={id} label={label} id={id} error={errors[id]}>
                <Input
                  className="min-h-11"
                  id={id}
                  value={data[id]}
                  type="url"
                  onChange={(e) =>
                    setData({ ...data, [id]: e.target.value.trim() })
                  }
                  placeholder="https://"
                  aria-invalid={!!errors[id]}
                  aria-describedby={errors[id] ? id + '-hint' : undefined}
                />
              </Field>
            ))}
          </div>
        </div>
      )}
    </>
  )
}
