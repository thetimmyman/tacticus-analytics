'use client'

import { useId, useState } from 'react'
import { SegmentedToggle } from '@tacticus/ui-kit'
import Link from 'next/link'
import { ArrowLeft, ArrowUpRight, Dna } from 'lucide-react'
import { BossTactics, QuickStatsCard } from '../components/QuickStatsCard'
import { RaidTeamsSection } from '../components/RaidTeamsSection'
import { MinimumRequirementsEditor } from '../components/MinimumRequirementsEditor'
import { MapsBoardsSection } from '../components/MapsBoardsSection'
import { useGuideTeams } from '../components/useGuideTeams'
import type { Boss } from '../types'

type GuideView = 'teams' | 'tactics' | 'requirements' | 'maps'

interface BossPlaybookDetailProps {
  boss: Boss
  canEdit?: boolean
  embedded?: boolean
}

export function BossPlaybookDetail(props: BossPlaybookDetailProps) {
  return <Guide key={props.boss.id} {...props} />
}

const linkClass =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-1.5 text-sm font-medium text-primary-wh40k hover:bg-(--hover-bg) hover:underline'

function Guide({
  boss,
  canEdit = false,
  embedded = false
}: BossPlaybookDetailProps) {
  const id = useId()
  const [view, setView] = useState<GuideView>('teams')
  const [opened, setOpened] = useState<GuideView[]>(['teams'])
  const teams = useGuideTeams(boss.id)
  const [dirty, setDirty] = useState(false)
  const separate = dirty ? { target: '_blank', rel: 'noopener noreferrer' } : {}
  const options = [
    { value: 'teams', label: 'Teams' },
    { value: 'tactics', label: 'Tactics' },
    { value: 'requirements', label: 'Requirements' },
    { value: 'maps', label: 'Maps' }
  ] as const

  return (
    <div className="@container/guidebook min-w-0 space-y-(--kit-gap)">
      <div className="flex flex-wrap items-center justify-between gap-1">
        {embedded ? (
          <Link className={linkClass} href={'/boss-playbooks/' + boss.id}>
            Full playbook <ArrowUpRight className="size-4" aria-hidden />
          </Link>
        ) : (
          <Link
            {...separate}
            className={linkClass}
            href="/boss-playbooks?view=library"
          >
            <ArrowLeft aria-hidden className="size-4" />
            All playbooks
          </Link>
        )}
        <Link
          {...separate}
          className={linkClass}
          href={'/meta-atlas?boss=' + encodeURIComponent(boss.name)}
        >
          <Dna className="size-4" aria-hidden />
          Meta Atlas
          <ArrowUpRight aria-hidden className="size-3.5" />
        </Link>
      </div>
      {dirty && (
        <p role="status" className="text-xs font-medium text-secondary-wh40k">
          Unsaved requirements · Guide links open in a new tab.
        </p>
      )}
      <QuickStatsCard boss={boss} />
      <SegmentedToggle<GuideView>
        label="Playbook sections"
        idPrefix={id}
        semantics="tab"
        className="w-full [&>button]:min-h-11 [&>button]:px-1 @min-[22rem]/guidebook:[&>button]:px-2 @min-[25rem]/guidebook:w-auto @min-[25rem]/guidebook:[&>button]:px-4 @min-[25rem]/guidebook:[&>button]:text-sm"
        value={view}
        options={options.map((option) => ({
          ...option,
          controls: id + '-' + option.value + '-panel'
        }))}
        onChange={(next) => {
          setView(next)
          setOpened((previous) =>
            previous.includes(next) ? previous : [...previous, next]
          )
        }}
      />
      {options.map(({ value }) => (
        <div
          key={value}
          role="tabpanel"
          id={id + '-' + value + '-panel'}
          aria-labelledby={id + '-' + value}
          hidden={view !== value}
          tabIndex={value === 'tactics' ? 0 : undefined}
        >
          {opened.includes(value) &&
            (value === 'teams' ? (
              <RaidTeamsSection teams={teams} />
            ) : value === 'tactics' ? (
              <BossTactics boss={boss} />
            ) : value === 'requirements' ? (
              <MinimumRequirementsEditor
                bossId={boss.id}
                canEdit={canEdit}
                raidTeams={teams.lineups}
                onDirtyChange={setDirty}
              />
            ) : (
              <MapsBoardsSection bossId={boss.id} />
            ))}
        </div>
      ))}
    </div>
  )
}
