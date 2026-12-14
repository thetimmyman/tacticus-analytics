'use client'

import { useState } from 'react'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import {
  Panel,
  Input,
  Button,
  DataTable,
  type DataTableColumn,
  SegmentedToggle,
  type SortDirection
} from '@tacticus/ui-kit'
import { formatGuildDisplayLabel, isGuildUuid } from '@/app/lib/format/guild'
import {
  activityShare,
  countFormat,
  type ProfileActivity,
  titleCase
} from '@/app/lib/analytics/profile-activity'

type Kind = 'guild' | 'role' | 'cluster'
type SortKey = 'name' | 'active' | 'total' | 'rate'
type Row = {
  key: string
  name: string
  active: number
  total: number
  rate: number
}
const pageSize = 10
const kinds: { value: Kind; label: string }[] = [
  { value: 'guild', label: 'Guilds' },
  { value: 'role', label: 'Roles' },
  { value: 'cluster', label: 'Clusters' }
]

function compareRows(data: ProfileActivity, kind: Kind): Row[] {
  switch (kind) {
    case 'role':
      return data.roleActivity.map((r) => ({
        ...r,
        key: r.role,
        name: titleCase(r.role)
      }))
    case 'cluster':
      return data.clusterActivity.map((r) => ({
        ...r,
        key: r.cluster,
        name: isGuildUuid(r.name) ? 'Cluster' : r.name
      }))
    case 'guild':
      return data.guildActivity.map((r) => ({
        ...r,
        key: r.guild_code,
        name: formatGuildDisplayLabel(
          { display_name: r.guild_name },
          r.guild_code
        )
      }))
  }
}
function Rate({ row }: { row: Row }) {
  return (
    <div className="flex items-center gap-2 tabular-nums">
      <div
        aria-hidden="true"
        className="h-2 flex-1 overflow-hidden rounded-sm bg-(--card-border)"
      >
        <div
          className="no-transition h-full bg-(--accent)"
          style={{
            width: (row.total ? row.active / row.total : 0) * 100 + '%'
          }}
        />
      </div>
      <span className="min-w-16 text-right font-semibold">
        {activityShare(row.active, row.total)}
      </span>
    </div>
  )
}
function CompactRow({ row }: { row: Row }) {
  return (
    <div className="space-y-1 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
        <strong className="wrap-anywhere">{row.name}</strong>
        <span className="tabular-nums text-secondary-wh40k">
          {countFormat.format(row.active)} of {countFormat.format(row.total)}{' '}
          active
        </span>
      </div>
      <Rate row={row} />
    </div>
  )
}
function Breakdown({ kind, data }: { kind: Kind; data: ProfileActivity }) {
  const [sort, setSort] = useState<{ key: SortKey; direction: SortDirection }>({
    key: 'active',
    direction: 'desc'
  })
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const rows = compareRows(data, kind)
  const search = query.trim().toLowerCase()
  const filtered = rows.filter((row) => row.name.toLowerCase().includes(search))
  const matched = filtered.length
  const pages = Math.ceil(matched / pageSize)
  const visible = Math.min(page, Math.max(0, pages - 1))
  const from = visible * pageSize
  const direction = sort.direction === 'asc' ? 1 : -1
  const to = Math.min(matched, from + pageSize)
  const sorted = filtered.sort((a, b) => {
    const byName = a.name.localeCompare(b.name, 'en-US')
    if (sort.key === 'name') return direction * byName
    const metric = (row: Row) =>
      sort.key === 'rate'
        ? row.total
          ? row.active / row.total
          : 0
        : sort.key === 'total'
          ? row.total
          : row.active
    return direction * (metric(a) - metric(b)) || byName
  })
  const columns: DataTableColumn<Row, SortKey>[] = [
    {
      key: 'name',
      header: titleCase(kind),
      rowHeader: true,
      render: (row) => row.name,
      className: 'text-sm font-medium wrap-anywhere whitespace-normal!'
    },
    {
      key: 'active',
      header: 'Active',
      render: (row) => countFormat.format(row.active),
      align: 'right',
      className: 'tabular-nums text-sm'
    },
    {
      key: 'total',
      header: 'Total',
      render: (row) => countFormat.format(row.total),
      align: 'right',
      className: 'tabular-nums text-sm'
    },
    {
      key: 'rate',
      header: 'Rate',
      render: (row) => <Rate row={row} />,
      align: 'right',
      className: 'w-1/4 text-sm'
    }
  ]
  const pageButton = 'size-11 min-h-11 shrink-0 px-0!'
  return (
    <div className="space-y-2">
      {rows.length > 1 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="relative min-w-0 flex-1 basis-44 sm:max-w-sm">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2"
            />
            <Input
              aria-label={'Search ' + kind + 's'}
              placeholder={'Search ' + kind + 's'}
              type="search"
              value={query}
              className="min-h-11 min-w-0 pl-9! text-base placeholder:opacity-100! sm:text-sm"
              onChange={(e) => {
                setPage(0)
                setQuery(e.target.value)
              }}
            />
          </div>
          <div className="flex items-center gap-2 sm:ml-auto">
            <span
              className="text-sm tabular-nums text-secondary-wh40k"
              role="status"
            >
              {matched
                ? pages > 1
                  ? from + 1 + '–' + to + ' of ' + countFormat.format(matched)
                  : countFormat.format(matched) +
                    ' ' +
                    kind +
                    (matched === 1 ? '' : 's')
                : 'No matches'}
            </span>
            {pages > 1 && (
              <>
                <Button
                  aria-label="Previous page"
                  className={pageButton}
                  variant="outline"
                  disabled={!visible}
                  onClick={() => setPage(visible - 1)}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </Button>
                <Button
                  aria-label="Next page"
                  className={pageButton}
                  variant="outline"
                  disabled={visible + 1 >= pages}
                  onClick={() => setPage(visible + 1)}
                >
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Button>
              </>
            )}
          </div>
        </div>
      )}
      <DataTable
        aria-label={'Activity by ' + kind}
        rows={sorted.slice(from, to)}
        rowKey={(row) => row.key}
        columns={columns}
        sort={sort}
        externallySorted
        onSortChange={(next) => {
          setPage(0)
          setSort(next)
        }}
        mobileCard={(row) => <CompactRow row={row} />}
        empty={
          <p className="p-3 text-center text-sm text-secondary-wh40k">
            No {kind}s match your search.
          </p>
        }
      />
    </div>
  )
}

export function ActivityBreakdown({ data }: { data: ProfileActivity }) {
  const [kind, setKind] = useState<Kind>('guild')
  return (
    <Panel
      title="Compare activity"
      meta={
        'Active profiles as a share of claimed profiles in the last ' +
        data.summary.daysBack +
        ' days.'
      }
      actions={
        <SegmentedToggle
          label="Compare by"
          options={kinds}
          value={kind}
          onChange={setKind}
          className="w-full sm:w-auto [&_button]:min-h-11"
        />
      }
    >
      <Breakdown data={data} kind={kind} key={kind} />
    </Panel>
  )
}
