'use client'
import { Flag, Link2, Shield } from 'lucide-react'
import { Input } from '@tacticus/ui-kit'
import { SettingsSection } from './SettingsSection'
import type { GuildDraft } from './settings-draft'

interface IdentitySettingsPanelProps {
  displayName: string
  guildTag?: string | null
  draft: GuildDraft
  update: (draft: Partial<GuildDraft>) => void
  saving: boolean
}

export function IdentitySettingsPanel({
  guildTag,
  displayName,
  draft,
  update,
  saving
}: IdentitySettingsPanelProps) {
  return (
    <>
      <SettingsSection icon={Flag} title="Guild identity">
        <div className="grid items-start gap-(--kit-pad) lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">
          <div className="space-y-3">
            <div>
              <label
                className="flex items-center justify-between gap-2 font-semibold"
                htmlFor="tagline"
              >
                Tagline{' '}
                <span className="text-xs font-normal tabular-nums text-secondary-wh40k">
                  {draft.tagline.length} / 100
                </span>
              </label>
              <Input
                id="tagline"
                value={draft.tagline}
                disabled={saving}
                onChange={(e) => update({ tagline: e.target.value })}
                maxLength={100}
                placeholder="A short line about your guild"
                className="mt-1 min-h-11 scroll-mt-40"
              />
            </div>
            <div>
              <label
                className="flex items-center justify-between gap-2 font-semibold"
                htmlFor="description"
              >
                Description{' '}
                <span className="text-xs font-normal tabular-nums text-secondary-wh40k">
                  {draft.description.length} / 500
                </span>
              </label>
              <textarea
                id="description"
                value={draft.description}
                disabled={saving}
                onChange={(e) => update({ description: e.target.value })}
                maxLength={500}
                placeholder="Raid goals, activity and who can join"
                rows={4}
                className="mt-1 block w-full scroll-mt-40 rounded-lg border border-(--card-border) bg-(--card-bg) p-3 text-sm text-primary-wh40k placeholder:text-secondary-wh40k focus-visible:ring-2 focus-visible:ring-(--accent)"
              />
            </div>
          </div>
          <aside
            aria-label="Guild identity preview"
            className="rounded-xl border border-(--card-border) bg-linear-to-br from-[color-mix(in_srgb,var(--accent)_10%,transparent)] to-transparent p-(--kit-pad) wrap-anywhere"
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-secondary-wh40k">
              Preview
            </p>
            <div className="my-3 flex items-center gap-2">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent-wh40k text-on-accent-wh40k">
                <Shield aria-hidden="true" className="size-6" />
              </span>
              <div className="min-w-0">
                <p className="text-base font-bold">{displayName}</p>
                {guildTag && (
                  <p className="font-mono text-xs text-secondary-wh40k">
                    {guildTag}
                  </p>
                )}
              </div>
            </div>
            {draft.tagline.trim() && (
              <p className="font-semibold">{draft.tagline}</p>
            )}
            {draft.description.trim() && (
              <p className="mt-1 whitespace-pre-line text-secondary-wh40k">
                {draft.description}
              </p>
            )}
            <p className="mt-3 border-t border-(--card-border) pt-2 text-xs text-secondary-wh40k">
              Name and tag come from Tacticus.
            </p>
          </aside>
        </div>
      </SettingsSection>
      <SettingsSection
        icon={Link2}
        title="Community links"
        description="Use full addresses including https://. Leave unused links blank."
      >
        <div className="grid gap-(--kit-gap) md:grid-cols-3">
          {(
            [
              ['discordInvite', 'Discord invite'],
              ['website', 'Website'],
              ['twitter', 'Twitter / X']
            ] as const
          ).map(([id, label]) => (
            <div key={id}>
              <label htmlFor={id} className="font-semibold">
                {label}
              </label>
              <Input
                id={id}
                type="url"
                placeholder="https://"
                disabled={saving}
                value={draft[id]}
                onChange={(e) => update({ [id]: e.target.value })}
                className="mt-1 min-h-11 scroll-mt-40"
              />
            </div>
          ))}
        </div>
      </SettingsSection>
    </>
  )
}
