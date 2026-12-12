'use client'

import { Input } from '@tacticus/ui-kit'
import { LANGUAGES, TIMEZONES, type StepProps } from '../_lib/cluster-types'
import { Field, control } from './Field'

export function StepBasicInfo({ data, setData, errors = {} }: StepProps) {
  return (
    <div className="grid grid-cols-1 gap-(--kit-gap) sm:grid-cols-2">
      <Field
        label="Cluster code"
        id="clusterCode"
        error={errors.clusterCode}
        hint="2–10 letters or numbers."
        required
      >
        <Input
          className="min-h-11"
          id="clusterCode"
          maxLength={10}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={data.clusterCode}
          onChange={(e) =>
            setData({
              ...data,
              clusterCode: e.target.value.toUpperCase().trim()
            })
          }
          placeholder="NOVA"
          required
          aria-invalid={!!errors.clusterCode}
          aria-describedby="clusterCode-hint"
        />
      </Field>
      <Field
        label="Display name"
        id="displayName"
        error={errors.displayName}
        required
      >
        <Input
          id="displayName"
          className="min-h-11"
          required
          value={data.displayName}
          onChange={(e) => setData({ ...data, displayName: e.target.value })}
          placeholder="Example Alliance"
          aria-invalid={!!errors.displayName}
          aria-describedby={errors.displayName ? 'displayName-hint' : undefined}
        />
      </Field>
      <Field label="Time zone" id="timezone">
        <select
          id="timezone"
          className={control}
          value={data.timezone}
          onChange={(e) => setData({ ...data, timezone: e.target.value })}
        >
          {TIMEZONES.map((zone) => (
            <option key={zone} value={zone}>
              {zone}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Primary language" id="language">
        <select
          id="language"
          className={control}
          value={data.primaryLanguage}
          onChange={(e) =>
            setData({ ...data, primaryLanguage: e.target.value })
          }
        >
          {LANGUAGES.map(({ name, code }) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </select>
      </Field>
      <div className="sm:col-span-2">
        <Field label="Tagline" id="cluster-tagline">
          <Input
            id="cluster-tagline"
            className="min-h-11"
            value={data.tagline}
            onChange={(e) => setData({ ...data, tagline: e.target.value })}
            placeholder="Optional"
          />
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field label="Description" id="cluster-description">
          <textarea
            id="cluster-description"
            rows={2}
            className={control}
            value={data.description}
            onChange={(e) => setData({ ...data, description: e.target.value })}
            placeholder="What connects these guilds?"
          />
        </Field>
      </div>
    </div>
  )
}
