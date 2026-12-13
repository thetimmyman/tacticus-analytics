'use client'

import { useId, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { PageHeader, SegmentedToggle } from '@tacticus/ui-kit'
import { dbClient } from '@/app/lib/db/client'
import { guildWarSeasonIds, seasonLabel } from './_data/guild-war-map'
import { useMapRotation } from './_data/useMapRotation'
import { WarReadNotice } from '../_components/WarReadNotice'
import ZoneManagement from '../_components/ZoneManagement'
import GuildWarBattlefields from './_components/GuildWarBattlefields'

interface MapsClientProps {
  guildCode: string
  userRole: string
  openPlanner?: boolean
}

type MapsTab = 'map' | 'zones'
const sections = [
  { value: 'map', label: 'War Map' },
  { value: 'zones', label: 'Zone Planner' }
] as const
const rotations = guildWarSeasonIds.map((value) => ({
  value,
  label: seasonLabel(value)
}))

function matchLabel(matches: string[], active: boolean) {
  if (!matches.length)
    return 'No matching zones yet. Choose a season to explore.'
  if (matches.length === rotations.length)
    return 'The observed zones appear in every season.'
  const source = active ? 'Active war' : 'Last completed war'
  return (
    source + ' · Zones match ' + matches.map(seasonLabel).join(' or ') + '.'
  )
}

export default function MapsClient({
  guildCode,
  userRole,
  openPlanner = false
}: MapsClientProps) {
  const prefix = useId()
  const [tab, show] = useState<MapsTab>(openPlanner ? 'zones' : 'map')
  const [seen, visit] = useState(openPlanner)
  const [picked, pick] = useState<string>()
  const rotation = useMapRotation(guildCode)
  const seasonId = picked ?? rotation.matches[0] ?? guildWarSeasonIds[0] ?? ''
  const canManage = userRole === 'leader' || userRole === 'officer'
  const settings = useQuery({
    queryKey: ['guildWarSettings', guildCode],
    enabled: !!guildCode && seen && canManage,
    queryFn: async () => {
      const { data, error } = await dbClient()
        .from('guild_war_settings')
        .select('preferred_battlefield_level')
        .eq('guild_code', guildCode)
        .maybeSingle()
      if (error) throw error
      return data
    },
    retry: false,
    staleTime: 5 * 60_000
  })
  const preferred = canManage
    ? settings.data?.preferred_battlefield_level
    : undefined
  return (
    <div className="min-w-0 space-y-(--kit-gap) text-primary-wh40k">
      <PageHeader
        title="War Maps"
        className="items-center justify-between [&>div:first-child]:basis-auto [&>div:last-child]:basis-auto"
        actions={
          <SegmentedToggle<MapsTab>
            label="War maps sections"
            semantics="tab"
            value={tab}
            idPrefix={prefix}
            className="[&_button]:min-h-11 [&_button]:px-2 sm:[&_button]:px-4 sm:[&_button]:text-sm"
            options={sections.map((item) => ({
              ...item,
              controls: prefix + '-panel-' + item.value
            }))}
            onChange={(value) => {
              show(value)
              if (value === 'zones') visit(true)
            }}
          />
        }
      />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <SegmentedToggle
          label="Guild War season"
          value={seasonId}
          onChange={pick}
          options={rotations}
          className="w-full sm:w-auto [&_button]:min-h-11 [&_button]:px-1 sm:[&_button]:px-4 sm:[&_button]:text-sm"
        />
        {rotation.failed ? (
          <WarReadNotice
            area="map rotation"
            retry={rotation.retry}
            stale={false}
            busy={rotation.busy}
          />
        ) : (
          <p
            role="status"
            className="min-w-0 flex-1 basis-52 text-xs text-secondary-wh40k sm:text-sm"
          >
            {rotation.loading
              ? 'Checking the latest war…'
              : matchLabel(rotation.matches, !!rotation.current)}
          </p>
        )}
      </div>
      <div
        id={prefix + '-panel-map'}
        role="tabpanel"
        aria-labelledby={prefix + '-map'}
        hidden={tab !== 'map'}
        className="space-y-(--kit-gap)"
      >
        <GuildWarBattlefields seasonId={seasonId} />
      </div>
      <div
        id={prefix + '-panel-zones'}
        role="tabpanel"
        aria-labelledby={prefix + '-zones'}
        hidden={tab !== 'zones'}
        className="space-y-(--kit-gap)"
      >
        {!guildCode ? (
          <p role="status" className="text-sm">
            Join a guild to see its defense plan.
          </p>
        ) : (
          seen && (
            <>
              {canManage && settings.error && (
                <WarReadNotice
                  area="preferred level"
                  retry={() => void settings.refetch()}
                  busy={settings.isFetching}
                  stale={!!settings.data}
                />
              )}
              <ZoneManagement
                key={guildCode}
                guildCode={guildCode}
                userRole={userRole}
                seasonId={seasonId}
                findingPreference={
                  settings.isLoading || (!picked && rotation.loading)
                }
                preferredBattlefieldLevel={
                  preferred === 1 ||
                  preferred === 2 ||
                  preferred === 3 ||
                  preferred === 4 ||
                  preferred === 5
                    ? preferred
                    : undefined
                }
              />
            </>
          )
        )}
      </div>
    </div>
  )
}
