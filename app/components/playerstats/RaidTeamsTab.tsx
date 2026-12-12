'use client'

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, ChevronRight, RefreshCw, Users } from 'lucide-react'
import { castRpcResult } from '@tacticus/app-core/database-extensions'
import { dbClient } from '@/app/lib/db/client'
import { useMediaQuery } from '@/app/lib/hooks/useMediaQuery'
import type { GuildTeamRosterEntry } from '@/app/(dashboard)/guild-teams/types'
import { TeamPortrait } from '@/app/(dashboard)/guild-teams/components/TeamPortrait'
import { playerTeams, teamUnitIds, type PlayerTeam } from './player-teams'
import { TeamLineup } from './TeamLineup'
import { precise } from './report-values'

interface RaidTeamsTabProps {
  playerName: string
  guildCode: string
  guildLink?: boolean
}

const surface =
  'min-w-0 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad)'
type Result =
  { kind: 'loading' | 'failed' } | { kind: 'ready'; teams: PlayerTeam[] }

export function RaidTeamsTab(props: RaidTeamsTabProps) {
  return (
    <TeamReport
      key={JSON.stringify([props.guildCode, props.playerName])}
      {...props}
    />
  )
}

function TeamReport({ playerName, guildCode, guildLink }: RaidTeamsTabProps) {
  const [result, setResult] = useState<Result>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    async function read() {
      const { data, error } = await dbClient().rpc('get_guild_team_roster', {
        p_guild_code: guildCode,
        p_unit_ids: teamUnitIds
      })
      if (error) throw error
      const rows = castRpcResult<GuildTeamRosterEntry[]>(data)
      return playerTeams(rows ?? [], playerName)
    }
    void read().then(
      (teams) => {
        if (active) setResult({ kind: 'ready', teams })
      },
      () => {
        if (active) setResult({ kind: 'failed' })
      }
    )
    return () => {
      active = false
    }
  }, [guildCode, playerName, attempt])

  if (result.kind === 'loading')
    return (
      <p role="status" className={surface + ' text-sm text-secondary-wh40k'}>
        Loading raid teams…
      </p>
    )
  if (result.kind === 'ready' && result.teams.length)
    return <TeamBrowser teams={result.teams} guildLink={guildLink} />
  return (
    <section className={surface + ' flex items-start gap-3'}>
      <Users
        className="mt-1 size-5 shrink-0 text-secondary-wh40k"
        aria-hidden
      />
      <div>
        <h3 className="text-base font-semibold">
          {result.kind === 'failed'
            ? 'Team report unavailable'
            : 'No team data yet'}
        </h3>
        <p
          role={result.kind === 'failed' ? 'alert' : 'status'}
          className="mt-1 text-sm text-secondary-wh40k"
        >
          {result.kind === 'failed'
            ? 'We couldn’t read this player’s roster. You can retry without leaving the report.'
            : 'No synced characters match these raid teams. A score needs at least one reported character.'}
        </p>
        {result.kind === 'failed' && (
          <button
            type="button"
            className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-lg border border-(--card-border) px-3 text-sm font-semibold hover:bg-(--hover-bg)"
            onClick={() => {
              setResult({ kind: 'loading' })
              setAttempt((n) => n + 1)
            }}
          >
            <RefreshCw className="size-4" aria-hidden />
            Retry teams
          </button>
        )}
      </div>
    </section>
  )
}

function TeamBrowser({
  teams,
  guildLink
}: {
  teams: PlayerTeam[]
  guildLink?: boolean
}) {
  const wide = useMediaQuery('(min-width: 1024px)')
  const [selection, choose] = useState(0)
  const [opened, setOpened] = useState(false)
  const selected = teams[selection]
  const destination = useRef<HTMLElement>(null)
  const selectedButton = useRef<HTMLButtonElement>(null)
  const moving = useRef(false)
  const group = useId()
  const showDetails = wide || opened
  function back() {
    moving.current = true
    setOpened(false)
  }
  function select(index: number) {
    choose(index)
    if (!wide) {
      moving.current = true
      setOpened(true)
    }
  }
  useLayoutEffect(() => {
    if (!moving.current) return
    moving.current = false
    const item = showDetails ? destination.current : selectedButton.current
    item?.focus({ preventScroll: true })
    item?.scrollIntoView?.({ block: showDetails ? 'start' : 'center' })
  }, [showDetails])

  return (
    <div className="grid min-w-0 items-start gap-(--kit-gap) text-primary-wh40k lg:grid-cols-[minmax(316px,0.9fr)_1.75fr]">
      {(wide || !opened) && (
        <section className={surface} aria-label="Raid teams">
          <div className="flex flex-wrap items-center justify-between gap-x-1">
            <h3 className="text-base font-semibold">Raid teams</h3>
            {guildLink && (
              <Link
                href="/guild-teams"
                className="inline-flex min-h-11 items-center gap-1 rounded-lg px-1 text-xs font-semibold hover:underline"
              >
                Guild Meta Tracker
                <ArrowUpRight className="size-3.5" aria-hidden />
              </Link>
            )}
          </div>
          <p className="mb-2 text-xs text-secondary-wh40k">
            Ranked by roster score. Core counts show characters with data.
          </p>
          <ol className="space-y-1.5">
            {teams.map((team, index) => {
              const chosen = index === selection
              return (
                <li key={team.id}>
                  <button
                    type="button"
                    className="group flex min-h-16 w-full min-w-0 items-center gap-2 rounded-lg border border-(--card-border) px-2 py-2.5 text-left hover:bg-(--hover-bg) aria-pressed:border-(--accent) aria-pressed:bg-[color-mix(in_srgb,var(--accent)_9%,transparent)]"
                    ref={chosen ? selectedButton : undefined}
                    aria-pressed={wide ? chosen : undefined}
                    aria-controls={wide ? group : undefined}
                    onClick={() => select(index)}
                  >
                    <span className="flex shrink-0 -space-x-3" aria-hidden>
                      {team.core.slice(0, 3).map((hero, i) => (
                        <TeamPortrait
                          key={hero.unitId}
                          unitId={hero.unitId}
                          name={hero.displayName}
                          icon={hero.entry?.web_icon_url}
                          className={
                            'size-9 rounded-full! ring-2 ring-(--dropdown-bg-solid) ' +
                            (!hero.entry ? 'grayscale ' : '') +
                            (i === 2 ? 'max-[365px]:hidden' : '')
                          }
                        />
                      ))}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold wrap-anywhere">
                        {team.name}
                      </span>
                      <span className="block text-xs tabular-nums text-secondary-wh40k">
                        {team.coreCount}/{team.core.length} core
                      </span>
                    </span>
                    <span className="text-right text-sm font-semibold tabular-nums">
                      {team.count ? precise(team.score) : '—'}
                      <span className="block text-xs font-normal text-secondary-wh40k">
                        {team.count ? 'Score' : 'No data'}
                      </span>
                    </span>
                    <ChevronRight
                      className="size-4 shrink-0 text-secondary-wh40k group-aria-pressed:text-primary-wh40k"
                      aria-hidden
                    />
                  </button>
                </li>
              )
            })}
          </ol>
          <details className="mt-1 text-sm">
            <summary className="cursor-pointer rounded-lg py-3 font-medium">
              How scores work
            </summary>
            <p className="text-xs leading-relaxed text-secondary-wh40k">
              Progression, rank and ability levels contribute to each score.
              Core characters count in full, secondary characters count half and
              tertiary characters count one third. Unreported characters add no
              points. Scores reflect the synced roster and don’t predict damage.
            </p>
          </details>
        </section>
      )}
      {showDetails && selected && (
        <section
          ref={destination}
          id={group}
          tabIndex={-1}
          aria-label={selected.name + ' roster'}
          className={surface + ' @container scroll-mt-24'}
          onKeyDown={(event) => {
            if (!wide && event.key === 'Escape') {
              event.preventDefault()
              back()
            }
          }}
        >
          <TeamLineup
            key={selected.id}
            team={selected}
            back={wide ? undefined : back}
          />
        </section>
      )}
    </div>
  )
}
