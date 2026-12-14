'use client'
import { Input } from '@tacticus/ui-kit'
import type { DiscordStepProps } from '../_lib/cluster-types'
import { Field, SkipStep } from './Field'

export function StepDiscord({
  data,
  setData,
  skipDiscord,
  setSkipDiscord,
  errors = {}
}: DiscordStepProps) {
  return (
    <>
      <SkipStep
        label="Skip Discord"
        checked={skipDiscord}
        change={setSkipDiscord}
      />
      {skipDiscord ? (
        <p className="text-sm text-secondary-wh40k">
          Discord details won’t be submitted.
        </p>
      ) : (
        <div className="space-y-(--kit-pad)">
          {(
            [
              ['discordServerId', 'Discord server ID', 'text'],
              ['discordInviteUrl', 'Discord invite URL', 'url'],
              ['discordWebhookUrl', 'Discord webhook URL', 'password']
            ] as const
          ).map(([id, label, type]) => (
            <Field
              key={id}
              id={id}
              label={label}
              error={errors[id]}
              hint={
                type === 'password'
                  ? 'Copy the webhook URL from your channel settings. Keep it private.'
                  : undefined
              }
            >
              <Input
                id={id}
                type={type}
                className="min-h-11"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                data-1p-ignore
                data-lpignore="true"
                data-bwignore="true"
                value={data[id]}
                placeholder="Optional"
                onChange={(e) =>
                  setData({ ...data, [id]: e.target.value.trim() })
                }
                aria-invalid={!!errors[id]}
                aria-describedby={
                  errors[id] || type === 'password' ? id + '-hint' : undefined
                }
              />
            </Field>
          ))}
        </div>
      )}
    </>
  )
}
