import { ArrowRight, ExternalLink, KeyRound } from 'lucide-react'
import { Button, Input, Label, Panel } from '@tacticus/ui-kit'
import { ChromeLink as Link } from '@/app/components/navigation/ChromeLink'
import { cn } from '@/app/lib/utils/cn'
import type { useGuildOnboardingSteps } from './useGuildOnboardingSteps'
import type { useOnboardingProgress } from './useOnboardingProgress'
import { displayableStepError, StepErrorBanner } from './OnboardingStatusCards'

const input = 'min-h-11 text-base sm:text-sm'
const help = 'text-sm leading-snug text-secondary-wh40k'

interface GuildFieldsProps {
  state: Pick<
    ReturnType<typeof useOnboardingProgress>,
    | 'progress'
    | 'mode'
    | 'existingGuildCode'
    | 'setExistingGuildCode'
    | 'pendingAction'
  >
  fields: ReturnType<typeof useGuildOnboardingSteps>
  editing: boolean
  onClose: () => void
}

export function GuildSetupForm({
  state,
  fields,
  editing,
  onClose
}: GuildFieldsProps) {
  const {
    mode,
    progress,
    existingGuildCode,
    setExistingGuildCode,
    pendingAction
  } = state
  const joining = mode === 'existing_guild'
  const saving = pendingAction === 'existing' || pendingAction === 'new'
  const choices = [
    ['existing_guild', 'Join Existing Guild'],
    ['new_guild', 'Register New Guild']
  ] as const
  return (
    <Panel
      headingLevel={2}
      title={editing ? 'Change guild' : 'Connect your guild'}
      footer={
        !editing ? (
          <div className="flex flex-wrap items-center justify-between gap-x-2 text-sm">
            <span>Have a player invite?</span>
            <Link
              href="/onboarding/claim"
              className="inline-flex min-h-11 items-center gap-2 rounded-md font-semibold text-(--accent) hover:underline"
            >
              <KeyRound className="size-4" aria-hidden="true" />
              Enter invite code
            </Link>
          </div>
        ) : undefined
      }
    >
      <div className="space-y-3">
        <div
          role="group"
          aria-label="Guild setup options"
          className="grid grid-cols-2 gap-1 rounded-xl border border-(--card-border) bg-(--surface-well) p-1"
        >
          {choices.map(([value, label]) => (
            <button
              type="button"
              key={value}
              aria-pressed={mode === value}
              disabled={pendingAction !== null}
              onClick={() => void fields.handleModeChange(value)}
              className={cn(
                'no-transition flex min-h-11 items-center justify-center rounded-lg border px-1 py-1.5 text-center text-sm leading-tight font-semibold disabled:cursor-wait',
                value === mode
                  ? 'border-[color-mix(in_srgb,var(--accent)_45%,var(--card-border))] bg-(--card-bg) text-primary-wh40k shadow-[inset_0_-2px_0_var(--accent)]'
                  : 'border-transparent text-secondary-wh40k hover:bg-(--hover-bg) hover:text-primary-wh40k'
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {progress.guild_status === 'failed' && (
          <StepErrorBanner
            title="Guild setup failed"
            message={displayableStepError(progress.guild_error_message)}
            fallback="Please check the details above and try again."
          />
        )}
        {progress.guild_status !== 'complete' &&
          progress.sync_status === 'failed' && (
            <StepErrorBanner
              title="Sync failed"
              message={displayableStepError(progress.sync_error_message)}
              fallback="Check the guild details before retrying the import."
            />
          )}
        {(progress.guild_status === 'pending' ||
          progress.guild_status === 'in_progress') && (
          <p role="status" className={help}>
            Guild setup is in progress. Refresh to check for a result.
          </p>
        )}
        <form
          method="post"
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            const saved = joining
              ? await fields.submitExistingGuild()
              : await fields.submitNewGuild()
            if (saved) onClose()
          }}
        >
          {joining ? (
            <div className="space-y-1.5" key="join">
              <Label htmlFor="existingGuildCode">Guild code</Label>
              <Input
                id="existingGuildCode"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                required
                disabled={saving}
                value={existingGuildCode}
                onChange={(e) =>
                  setExistingGuildCode(e.target.value.toUpperCase())
                }
                aria-describedby="existing-guild-hint"
                className={input}
              />
              <p id="existing-guild-hint" className={help}>
                Enter the guild code or the tag on your guild’s overview screen
                in Tacticus. You’ll still need an invite to link your player.
              </p>
            </div>
          ) : (
            <div key="register" className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-[2fr_3fr]">
                <div className="min-w-0 space-y-1.5">
                  <Label htmlFor="newGuildCode">Guild code</Label>
                  <Input
                    id="newGuildCode"
                    required
                    disabled={saving}
                    className={input}
                    value={fields.newGuildCode}
                    onChange={(e) =>
                      fields.setNewGuildCode(e.target.value.toUpperCase())
                    }
                    autoComplete="off"
                    spellCheck={false}
                    autoCapitalize="characters"
                    aria-describedby="code-hint"
                  />
                  <p id="code-hint" className={help}>
                    Choose 2–7 letters for a new code.
                  </p>
                </div>
                <div className="min-w-0 space-y-1.5">
                  <Label htmlFor="newGuildName">Guild name</Label>
                  <Input
                    id="newGuildName"
                    required
                    className={input}
                    disabled={saving}
                    autoComplete="off"
                    value={fields.newGuildName}
                    onChange={(e) => fields.setNewGuildName(e.target.value)}
                    aria-describedby="name-hint"
                  />
                  <p id="name-hint" className={help}>
                    This name appears in guild reports.
                  </p>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="newGuildApiKey">Guild leader API key</Label>
                <Input
                  id="newGuildApiKey"
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  autoCapitalize="none"
                  required
                  className={input}
                  disabled={saving}
                  value={fields.newGuildApiKey}
                  onChange={(e) => fields.setNewGuildApiKey(e.target.value)}
                  aria-describedby="permission-hint"
                />
                <div id="permission-hint" className={help}>
                  <p>
                    Choose “Create New API Key” with read access to{' '}
                    <strong>Guild</strong> and <strong>Guild Raid</strong>.
                    Include <strong>Player</strong> to use the same key when
                    linking your roster entry.
                  </p>
                  <a
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-md font-semibold text-(--accent) hover:underline"
                    href="https://api.tacticusgame.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open Tacticus API{' '}
                    <ExternalLink className="size-4" aria-hidden="true" />
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </div>
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {editing && (
              <Button
                type="button"
                variant="outline"
                className="min-h-11 text-sm"
                disabled={pendingAction !== null}
                onClick={() => {
                  fields.setNewGuildApiKey('')
                  onClose()
                }}
              >
                Cancel
              </Button>
            )}
            <Button
              type="submit"
              loading={saving}
              loadingText="Saving…"
              disabled={pendingAction !== null}
              className="min-h-11 flex-1 gap-2 text-sm"
            >
              <span>{joining ? 'Save guild' : 'Register guild'}</span>
              <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
            </Button>
          </div>
        </form>
      </div>
    </Panel>
  )
}
