'use client'
import { useState } from 'react'
import { Button, Input } from '@tacticus/ui-kit'
import { Check, Copy, Search } from 'lucide-react'
import { COMMAND_MANIFEST } from '@/app/api/discord/interactions/command-manifest'

const details: Record<string, [string, string?]> = {
  help: ['List bot commands and examples.'],
  status: ['Check which guild is linked here.'],
  link: ['Link one guild to a server using its invite code.', '<invite-code>'],
  'link-cluster': [
    'Link every enabled guild in the cluster using a guild invite code.',
    '<invite-code>'
  ],
  unlink: ['Remove a guild link from this server.', 'guild:<tag-or-code>'],
  'set-default-guild': [
    'Set the default guild for a channel.',
    'guild:<tag-or-code>'
  ],
  'set-user-guild': [
    'Choose your personal guild, overriding the channel default.',
    'guild:<tag-or-code>'
  ],
  tokens: ['Check guild token reserves and bomb readiness.'],
  bombs: ['See bomb cooldowns or filter to ready players.'],
  'token-usage': ['Compare token use and top spenders.'],
  'token-overview': ['Review available tokens, usage and players behind pace.'],
  'time-to-burn': ['Check how long a player has until the next token burn.'],
  'token-reminder': ['Turn automatic cap reminders on or off for a channel.'],
  'player-time': ['Check when a player is most active.', '<player>'],
  'player-tokens': ['Check one player’s token and bomb status.', '<player>'],
  'player-stats': [
    'Review a player’s raid performance this season.',
    '<player>'
  ],
  stats: ['Short form of /player-stats.', '<player>'],
  'raid-status': ['Review current raid availability and recent activity.'],
  raid: ['Short form of /raid-status.'],
  'guild-stats': ['See the boss leaderboard by tier and lap.'],
  boss: ['Short form of /guild-stats.'],
  'player-performance': ['View the player performance chart.'],
  ask: ['Get an answer based on the frequently asked questions.', '<question>'],
  playbook: ['Look up strategy notes and requirements for a boss.', '<boss>']
}

const reference = COMMAND_MANIFEST.map((entry) => {
  const [description, syntax] = details[entry.name] ?? ['See /help in Discord.']
  return { ...entry, description, syntax }
})

export function BotCommandGuide() {
  const [query, setQuery] = useState('')
  const [access, setAccess] = useState('')
  const [feedback, setFeedback] = useState<{
    name: string
    copied: boolean
  } | null>(null)
  const results = reference.filter(
    (row) =>
      (!access || row.gating === access) &&
      ('/' + row.name + ' ' + row.description)
        .toLowerCase()
        .includes(query.toLowerCase().trim())
  )
  async function copy(name: string) {
    try {
      await navigator.clipboard.writeText('/' + name)
      setFeedback({ name, copied: true })
    } catch {
      setFeedback({ name, copied: false })
    }
  }
  return (
    <details className="border-t border-(--card-border)">
      <summary className="min-h-11 cursor-pointer py-3 font-semibold">
        Slash commands · {reference.length}
      </summary>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-48">
          <Search
            aria-hidden="true"
            className="absolute top-3.5 left-3 size-4 text-secondary-wh40k"
          />
          <Input
            type="search"
            aria-label="Search commands"
            placeholder="Search commands"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setFeedback(null)
            }}
            className="min-h-11 pl-9"
          />
        </div>
        <select
          aria-label="Command access"
          value={access}
          onChange={(e) => {
            setAccess(e.target.value)
            setFeedback(null)
          }}
          className="input-wh40k min-h-11 min-w-0 rounded-lg border border-(--card-border) bg-(--card-bg) px-3 text-sm"
        >
          <option value="">All commands</option>
          <option value="member">Everyone</option>
          <option value="officer">Officers and leaders</option>
        </select>
      </div>
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 text-xs text-secondary-wh40k">
        <p role="status">
          {results.length} of {reference.length} commands
        </p>
        {(query || access) && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="min-h-11"
            onClick={() => {
              setQuery('')
              setAccess('')
              setFeedback(null)
            }}
          >
            Clear filters
          </Button>
        )}
      </div>
      {!results.length && <p>No matching commands. Try a shorter name.</p>}
      <ul className="divide-y divide-(--card-border)">
        {results.map((row) => (
          <li
            key={row.name}
            className="flex items-start justify-between gap-2 py-2"
          >
            <div className="min-w-0 flex-1 wrap-anywhere">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <code className="font-semibold select-text">
                  /{row.name}
                  {row.syntax && ' ' + row.syntax}
                </code>
                <span className="text-xs text-secondary-wh40k">
                  {row.gating === 'officer'
                    ? 'Officers and leaders'
                    : 'Everyone'}
                </span>
              </div>
              <p className="mt-0.5 text-sm text-secondary-wh40k">
                {row.description}
              </p>
              {feedback?.name === row.name && (
                <p className="mt-1 text-xs" role="status">
                  {feedback.copied
                    ? 'Command copied.'
                    : 'Clipboard unavailable. Select the command above to copy it.'}
                </p>
              )}
            </div>
            <button
              type="button"
              aria-label={'Copy /' + row.name}
              className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-(--hover-bg)"
              onClick={() => copy(row.name)}
            >
              {feedback?.name === row.name && feedback.copied ? (
                <Check aria-hidden="true" className="size-4" />
              ) : (
                <Copy aria-hidden="true" className="size-4" />
              )}
            </button>
          </li>
        ))}
      </ul>
    </details>
  )
}
