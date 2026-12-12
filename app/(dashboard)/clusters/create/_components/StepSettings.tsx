'use client'
import { Input } from '@tacticus/ui-kit'
import type { StepProps } from '../_lib/cluster-types'
import { Field } from './Field'

export function StepSettings({ data, setData, errors = {} }: StepProps) {
  return (
    <div className="space-y-(--kit-pad)">
      <p className="text-sm text-secondary-wh40k">
        Choose the size of the cluster. Token thresholds apply to new guild
        records created during direct setup.
      </p>
      <div className="grid gap-(--kit-gap) md:grid-cols-3">
        {(
          [
            ['maxGuilds', 'Maximum guilds', 100],
            ['tokenOffenderThreshold', 'Token offender threshold', 30],
            ['tokenAbuserThreshold', 'Token abuser threshold', 30]
          ] as const
        ).map(([id, label, limit]) => (
          <Field
            key={id}
            id={id}
            label={label}
            error={errors[id]}
            hint={'1–' + limit + (limit === 30 ? ' tokens' : ' guilds')}
          >
            <Input
              id={id}
              type="number"
              min={1}
              max={limit}
              step={1}
              required
              className="min-h-11"
              value={data[id] || ''}
              onChange={(e) =>
                setData({ ...data, [id]: Number(e.target.value) })
              }
              aria-invalid={!!errors[id]}
              aria-describedby={id + '-hint'}
            />
          </Field>
        ))}
      </div>
    </div>
  )
}
