'use client'
import { useState } from 'react'
import { ArrowUpRight, Mail, Plus } from 'lucide-react'
import { Button } from '@tacticus/ui-kit'
import { ModalShell } from '@/app/components/ui/ModalShell'
import { DISCORD_INVITE_URL } from '@/app/components/navigation/config'

const platforms = [
  'YouTube',
  'TikTok',
  'Twitch',
  'Website/Blog',
  'Google Sheets',
  'GitHub',
  'Reddit',
  'Discord',
  'Other'
]
const kinds = [
  'Strategy Guides',
  'Video Tutorials',
  'Planning Tools',
  'Data Analytics',
  'Team Compositions',
  'Boss Strategies',
  'Entertainment',
  'Other'
]
const control =
  'block min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) px-2 py-1.5 text-base font-normal text-primary-wh40k placeholder:text-secondary-wh40k sm:text-sm'
const field = 'min-w-0 space-y-1 text-sm font-semibold'
const empty = { name: '', platform: '', url: '', kind: '', description: '' }
export function CreatorRequest({ email }: { email: string }) {
  const [draft, change] = useState(empty)
  const [open, show] = useState(false)
  function update(key: keyof typeof empty, value: string) {
    change((previous) => ({ ...previous, [key]: value }))
  }
  return (
    <>
      <Button
        variant="outline"
        size="sm"
        type="button"
        className="min-h-11 gap-1.5 text-sm"
        aria-haspopup="dialog"
        onClick={() => show(true)}
      >
        <Plus aria-hidden="true" className="size-4" />
        Suggest a resource
      </Button>
      {open && (
        <ModalShell
          size="md"
          ariaLabel="Suggest a resource"
          closeLabel="Close suggestion"
          onClose={() => show(false)}
        >
          <h2 className="text-lg font-bold">Suggest a resource</h2>
          <p className="text-sm text-secondary-wh40k">
            Share a public guide, tool or channel for the directory. Include a
            link and what it helps players do.
          </p>
          {email ? (
            <form
              className="min-w-0 space-y-3"
              aria-label="Creator listing"
              action={'mailto:' + email}
              method="post"
              encType="text/plain"
            >
              <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                <div className={field}>
                  <label htmlFor="name">Your name</label>
                  <input
                    id="name"
                    name="name"
                    className={control}
                    value={draft.name}
                    onChange={(e) => update('name', e.currentTarget.value)}
                    placeholder="Name or creator handle"
                    required
                  />
                </div>
                <div className={field}>
                  <label htmlFor="platform">Primary platform</label>
                  <select
                    id="platform"
                    name="platform"
                    className={control}
                    value={draft.platform}
                    onChange={(e) => update('platform', e.currentTarget.value)}
                    required
                  >
                    <option value="">Select platform</option>
                    {platforms.map((platform) => (
                      <option key={platform}>{platform}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className={field}>
                <label htmlFor="content-url">Content URL</label>
                <input
                  id="content-url"
                  name="content-url"
                  className={control}
                  value={draft.url}
                  onChange={(e) => update('url', e.currentTarget.value)}
                  type="url"
                  placeholder="https://"
                  required
                />
              </div>
              <div className={field}>
                <label htmlFor="content-type">Type of content</label>
                <select
                  id="content-type"
                  name="content-type"
                  className={control}
                  value={draft.kind}
                  onChange={(e) => update('kind', e.currentTarget.value)}
                  required
                >
                  <option value="">Select content type</option>
                  {kinds.map((kind) => (
                    <option key={kind}>{kind}</option>
                  ))}
                </select>
              </div>
              <div className={field}>
                <label htmlFor="description">Description</label>
                <textarea
                  id="description"
                  name="description"
                  rows={3}
                  className={control}
                  value={draft.description}
                  onChange={(e) => update('description', e.currentTarget.value)}
                  required
                />
              </div>
              <p id="send-details" className="text-sm text-secondary-wh40k">
                All fields are required. Review and send the message in your
                email app.
              </p>
              <div className="flex flex-wrap items-center justify-between gap-1">
                <Button
                  variant="ghost"
                  type="button"
                  size="sm"
                  className="min-h-11"
                  onClick={() => show(false)}
                >
                  Close
                </Button>
                <Button
                  type="submit"
                  className="min-h-11 gap-1.5"
                  aria-describedby="send-details"
                >
                  <Mail className="size-4 shrink-0" aria-hidden="true" />
                  Open email draft
                </Button>
              </div>
            </form>
          ) : (
            <a
              href={DISCORD_INVITE_URL}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-(--card-border) px-3 text-sm font-semibold text-(--accent)"
              target="_blank"
              rel="noopener noreferrer"
            >
              Suggest on Discord
              <ArrowUpRight className="size-4" aria-hidden="true" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          )}
        </ModalShell>
      )}
    </>
  )
}
