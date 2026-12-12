'use client'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import { Button, Input } from '@tacticus/ui-kit'
import { Hash, Users } from 'lucide-react'
import type { StepProps } from '../_lib/cluster-types'
import type { useFoundingGuildDraft } from '../_lib/use-founding-guild-draft'
import { Field } from './Field'

export function StepSetupMethod({
  data,
  setData,
  errors = {},
  guild
}: { guild: ReturnType<typeof useFoundingGuildDraft> } & StepProps) {
  const { newGuild, setNewGuild, add, removeAt, pending, clear, error } = guild
  const issue = error || (pending ? errors.guildCode : null)
  return (
    <div className="space-y-(--kit-pad)">
      <fieldset className="grid min-w-0 gap-2 sm:grid-cols-2">
        <legend className="sr-only">How guilds will join</legend>
        {(
          [
            ['direct', 'Direct setup', Users],
            ['invite_code', 'Generate invite code', Hash]
          ] as const
        ).map(([method, label, Icon]) => (
          <label
            key={method}
            className="flex min-h-12 cursor-pointer items-center gap-2 rounded-lg border border-(--card-border) p-2.5 font-semibold has-checked:border-(--accent) has-checked:bg-[color-mix(in_srgb,var(--accent)_7%,transparent)]"
          >
            <input
              type="radio"
              name="setup"
              className="size-4 shrink-0 accent-(--accent)"
              checked={method === data.setupMethod}
              value={method}
              onChange={() =>
                setData({
                  ...data,
                  setupMethod: method,
                  generateInviteCode: method === 'invite_code'
                })
              }
            />
            <Icon aria-hidden="true" className="size-4 shrink-0" />
            {label}
          </label>
        ))}
      </fieldset>
      {data.setupMethod === 'invite_code' ? (
        <div className="space-y-2">
          <p>
            Share the invite code only with guild leaders you trust. They can
            join using their own guild details.
          </p>
          <p className="text-sm text-secondary-wh40k">
            You’ll receive the code after creation. This option creates a
            cluster without adding any guilds directly.
          </p>
        </div>
      ) : (
        <>
          {errors.setupMethod && <p role="alert">{errors.setupMethod}</p>}
          <p className="text-sm text-secondary-wh40k">
            You can add your current guild here. Existing guilds need a matching
            API key. To invite other guilds, choose Generate invite code.
          </p>
          {data.foundingGuilds.length ? (
            data.foundingGuilds.map((item, index) => (
              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--card-border) p-2"
                key={item.guildCode}
              >
                <div className="min-w-0 wrap-anywhere">
                  <strong>{item.displayName}</strong>
                  <p className="text-xs text-secondary-wh40k">
                    {formatGuildDisplayLabel(null, item.guildCode)} ·{' '}
                    {item.apiKey ? 'Key included' : 'No key'}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => removeAt(index)}
                  className="min-h-11"
                >
                  Remove<span className="sr-only"> {item.displayName}</span>
                </Button>
              </div>
            ))
          ) : (
            <div className="space-y-3">
              <div className="grid gap-(--kit-gap) sm:grid-cols-2">
                <Field label="Guild code" id="guildCode">
                  <Input
                    id="guildCode"
                    maxLength={10}
                    autoCapitalize="characters"
                    className="min-h-11"
                    placeholder="Guild tag"
                    value={newGuild.guildCode}
                    onChange={(e) =>
                      setNewGuild({
                        ...newGuild,
                        guildCode: e.target.value.toUpperCase()
                      })
                    }
                    aria-invalid={!!issue}
                    aria-describedby={issue ? 'founding-error' : undefined}
                  />
                </Field>
                <Field label="Guild name" id="founding-name">
                  <Input
                    id="founding-name"
                    className="min-h-11"
                    value={newGuild.displayName}
                    onChange={(e) =>
                      setNewGuild({ ...newGuild, displayName: e.target.value })
                    }
                  />
                </Field>
              </div>
              <Field label="Guild API key" id="founding-key">
                <Input
                  id="founding-key"
                  type="password"
                  autoComplete="off"
                  data-lpignore="true"
                  data-1p-ignore
                  data-bwignore="true"
                  className="min-h-11"
                  value={newGuild.apiKey}
                  onChange={(e) =>
                    setNewGuild({ ...newGuild, apiKey: e.target.value })
                  }
                />
              </Field>
              {issue && (
                <p
                  id="founding-error"
                  role="alert"
                  className="border-l-2 border-(--danger) pl-2 font-semibold"
                >
                  {issue}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={add}
                  className="min-h-11"
                >
                  Add guild
                </Button>
                {pending ? (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={clear}
                    className="min-h-11"
                  >
                    Clear
                  </Button>
                ) : (
                  <p className="flex-1 text-xs text-secondary-wh40k">
                    Leave blank to start with an empty cluster.
                  </p>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
