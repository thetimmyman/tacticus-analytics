'use client'

import { useEffect, useRef, useState } from 'react'
import { Panel } from '@tacticus/ui-kit'
import { Plus } from 'lucide-react'
import { useMetaTeams } from '@/app/hooks/useMetaTeams'
import RequirementCard from './RequirementCard'
import { TeamEditor } from './min-requirements/TeamEditor'
import {
  scopeFor,
  scopeLabel,
  teamDraft,
  type TeamDraft,
  type Requirements,
  type RequirementEntry,
  type RaidTeam
} from './min-requirements/requirements-shared'

type Props = {
  bossId: string
  canEdit: boolean
  raidTeams: RaidTeam[]
  onDirtyChange: (dirty: boolean) => void
}

const action =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-(--card-border) px-3 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg)'

export function MinimumRequirementsEditor({
  bossId,
  canEdit,
  raidTeams,
  onDirtyChange
}: Props) {
  const [{ attempt, failed }, setRequest] = useState({
    attempt: 0,
    failed: false
  })
  const [data, setData] = useState<Requirements | null>(null)
  const [initial, setInitial] = useState<TeamDraft | null>(null)
  const [saved, setSaved] = useState<RequirementEntry | null>(null)
  const list = useRef<HTMLDivElement>(null)
  const {
    metaTeams,
    loading: loadingTeams,
    error: teamsError
  } = useMetaTeams(canEdit)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    async function load() {
      try {
        const response = await fetch(
          '/api/playbooks/' + bossId + '/requirements',
          { signal }
        )
        if (!response.ok) throw new Error('Requirements unavailable')
        const result: Requirements = await response.json()
        if (
          !Array.isArray(result?.requirements) ||
          !Array.isArray(result.guild_requirements) ||
          !['cluster', 'global'].includes(result.shared_scope)
        )
          throw new Error('Incomplete requirements')
        if (!signal.aborted) setData(result)
      } catch {
        if (!signal.aborted) setRequest({ attempt, failed: true })
      }
    }
    void load()
    return () => controller.abort()
  }, [attempt, bossId])
  if (failed)
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-2 text-sm text-primary-wh40k"
      >
        Couldn’t load team requirements.
        <button
          type="button"
          className={action}
          onClick={() => setRequest({ attempt: attempt + 1, failed: false })}
        >
          Retry requirements
        </button>
      </div>
    )
  if (!data)
    return (
      <p role="status" className="py-3 text-sm text-secondary-wh40k">
        Loading requirements…
      </p>
    )
  function close(entry?: RequirementEntry) {
    onDirtyChange(false)
    setInitial(null)
    setSaved(entry ?? null)
    if (entry) {
      const key = entry.guild_code ? 'guild_requirements' : 'requirements'
      setData(
        (current) =>
          current && {
            ...current,
            [key]: [entry, ...current[key].filter((row) => row.id !== entry.id)]
          }
      )
    }
    requestAnimationFrame(() => {
      const node = list.current
      if (node && !node.closest('[hidden]')) {
        node.focus({ preventScroll: true })
        node.scrollIntoView?.({ block: 'start' })
      }
    })
  }
  if (initial && canEdit)
    return (
      <TeamEditor
        bossId={bossId}
        data={data}
        initial={initial}
        close={close}
        onDirtyChange={onDirtyChange}
        metaTeams={metaTeams}
        raidTeams={raidTeams}
      />
    )
  const entries = [...data.guild_requirements, ...data.requirements]
  if (saved)
    entries.sort(
      (a, b) => Number(b.id === saved.id) - Number(a.id === saved.id)
    )
  return (
    <div ref={list} className="min-w-0 scroll-mt-16 rounded-xl" tabIndex={-1}>
      <Panel
        title="Team requirements"
        meta={
          entries.length
            ? 'Guild requirements take priority over shared versions.'
            : undefined
        }
        actions={
          canEdit && metaTeams.length > 0 ? (
            <button
              type="button"
              className={action}
              onClick={() => setInitial(teamDraft(data.shared_scope))}
            >
              <Plus className="size-4" aria-hidden />
              Set requirements
            </button>
          ) : undefined
        }
      >
        {canEdit && loadingTeams && (
          <p role="status" className="pb-2 text-sm text-secondary-wh40k">
            Loading team options…
          </p>
        )}
        {canEdit && !loadingTeams && !metaTeams.length && (
          <p className="pb-2 text-sm text-secondary-wh40k">
            {teamsError
              ? 'Team options couldn’t load. Refresh to create a new requirement.'
              : 'No teams available for setup.'}
          </p>
        )}
        {saved && (
          <p
            role="status"
            className="mb-2 rounded-lg border border-(--card-border) bg-(--bg-secondary) p-2 text-sm font-medium wrap-anywhere text-primary-wh40k"
          >
            {scopeLabel[scopeFor(saved)]} requirements saved for{' '}
            {saved.team_name || 'this team'}.
          </p>
        )}
        {entries.length > 0 ? (
          <ul>
            {entries.map((entry) => {
              const scope = scopeFor(entry)
              const editable =
                canEdit &&
                (scope === data.shared_scope ||
                  (scope === 'guild' && !!data.user_guild_code))
              return (
                <RequirementCard
                  key={entry.id}
                  requirement={entry}
                  onEdit={
                    editable
                      ? () =>
                          setInitial(
                            teamDraft(
                              scope,
                              metaTeams.find(
                                (team) => team.id === entry.meta_team_id
                              ),
                              entry
                            )
                          )
                      : undefined
                  }
                />
              )
            })}
          </ul>
        ) : (
          <p className="text-sm text-secondary-wh40k">
            No team requirements saved for this boss.
          </p>
        )}
      </Panel>
    </div>
  )
}
