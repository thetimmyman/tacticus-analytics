'use client'

import { useId, useState } from 'react'
import { PageHeader, Panel, SegmentedToggle } from '@tacticus/ui-kit'
import WarStrategy from '../_components/WarStrategy'
import WarDataImport from '../_components/WarDataImport'
import type { TeamOwner } from '../_components/lineup-storage'
import MyLineups from './MyLineups'

const sections = [
  { value: 'strategy', label: 'Strategy' },
  { value: 'lineups', label: 'My lineups' },
  { value: 'import', label: 'Manual import' }
] as const
type Section = (typeof sections)[number]['value']
type Props = TeamOwner & { userRole: string }

export default function ConfigClient({ guildCode, userRole, userId }: Props) {
  if (!guildCode)
    return (
      <div className="space-y-(--kit-gap) text-primary-wh40k">
        <PageHeader title="War Config" />
        <Panel>
          <p className="text-sm">
            Join a guild to plan strategy, build lineups and import war reports.
          </p>
        </Panel>
      </div>
    )
  return (
    <ConfigSections
      key={guildCode + '-' + userRole + '-' + userId}
      userId={userId}
      guildCode={guildCode}
      userRole={userRole}
    />
  )
}

function ConfigSections({ guildCode, userRole, userId }: Props) {
  const canManage = userRole === 'officer' || userRole === 'leader'
  const initial = canManage ? 'strategy' : 'lineups'
  const prefix = useId()
  const [view, show] = useState<Section>(initial)
  const [seen, visit] = useState<Section[]>([initial])

  return (
    <div className="min-w-0 space-y-(--kit-gap) text-primary-wh40k">
      <PageHeader
        title="War Config"
        className="items-center justify-between [&>div:first-child]:basis-auto [&>div:last-child]:basis-full sm:[&>div:last-child]:basis-auto"
        actions={
          <SegmentedToggle<Section>
            label="War Config sections"
            semantics="tab"
            value={view}
            idPrefix={prefix}
            className="w-full sm:w-auto [&_button]:min-h-11 [&_button]:px-1 sm:[&_button]:px-3 sm:[&_button]:text-sm"
            options={sections.map((item) => ({
              ...item,
              controls: prefix + '-panel-' + item.value
            }))}
            onChange={(next) => {
              show(next)
              visit((prev) => (prev.includes(next) ? prev : [...prev, next]))
            }}
          />
        }
      />
      {sections.map(({ value }) => (
        <div
          key={value}
          role="tabpanel"
          id={prefix + '-panel-' + value}
          aria-labelledby={prefix + '-' + value}
          hidden={value !== view}
        >
          {seen.includes(value) &&
            (value === 'strategy' ? (
              <WarStrategy guildCode={guildCode} canManage={canManage} />
            ) : value === 'lineups' ? (
              <MyLineups guildCode={guildCode} userId={userId} />
            ) : (
              <WarDataImport guildCode={guildCode} userRole={userRole} />
            ))}
        </div>
      ))}
    </div>
  )
}
