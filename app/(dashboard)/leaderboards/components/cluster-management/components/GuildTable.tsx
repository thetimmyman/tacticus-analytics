'use client'

import { useRef, useState } from 'react'
import {
  ClientDate,
  DataTable,
  Panel,
  Stat,
  type DataTableColumn
} from '@tacticus/ui-kit'
import {
  CheckCircle2,
  CircleAlert,
  CircleDashed,
  Pause,
  Search,
  Settings2,
  Webhook
} from 'lucide-react'
import { FilterBar } from '@/app/components/ui/FilterBar'
import { formatGuildDisplayLabel, formatGuildTag } from '@/app/lib/format/guild'
import type { Guild } from '../types'
import { fieldStyle } from './GuildDialog'

interface GuildTableProps {
  guilds: Guild[]
  userGuildCode?: string
  clusterId: string | null
  onEdit: (guild: Guild) => void
  onDelete: (code: string) => void
  onToggleWebhooks: (code: string | null) => void
  expandedWebhooks: string | null
  getApiKeyStatus: (guild: Guild) => { text: string; color: string }
}
const name = (guild: Guild) => formatGuildDisplayLabel(guild)
const action =
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-primary-wh40k hover:bg-(--hover-bg) hover:underline'
function monogram(row: Guild) {
  const words = name(row).split(/\s+/)
  return words.length > 1
    ? words
        .slice(0, 2)
        .map((s) => Array.from(s)[0])
        .join('')
        .toUpperCase()
    : Array.from(name(row)).slice(0, 2).join('').toUpperCase()
}
const check = (row: Guild) => row.api_key_is_valid === true
export function GuildTable({
  guilds,
  userGuildCode,
  clusterId,
  onEdit,
  onDelete,
  onToggleWebhooks,
  expandedWebhooks,
  getApiKeyStatus
}: GuildTableProps) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('')
  const input = useRef<HTMLInputElement>(null)
  if (!guilds.length)
    return (
      <Panel>
        <p className="text-sm text-secondary-wh40k">
          No guilds in this cluster yet. Add a guild to start managing it here.
        </p>
      </Panel>
    )
  const query = search.trim().toLowerCase()
  const rows = guilds.filter(
    (row) =>
      (filter === 'enabled'
        ? row.enabled
        : filter === 'disabled'
          ? !row.enabled
          : filter === 'key'
            ? !check(row)
            : true) &&
      (!query ||
        [name(row), formatGuildTag(row)].some((text) =>
          text.toLowerCase().includes(query)
        ))
  )
  const reset = () => {
    setSearch('')
    setFilter('')
    input.current?.focus()
  }
  const identity = (row: Guild) => (
    <div className="flex min-w-0 items-center gap-2.5">
      <span
        aria-hidden
        className="grid size-10 shrink-0 place-items-center rounded-xl border border-(--card-border) bg-linear-to-br/srgb from-[color-mix(in_srgb,var(--accent)_18%,var(--card-bg))] to-(--card-bg) text-xs font-bold text-primary-wh40k"
      >
        {monogram(row)}
      </span>
      <div className="min-w-0 wrap-anywhere">
        <span className="block text-sm font-bold text-primary-wh40k">
          {name(row)}
        </span>
        <span className="block text-xs font-medium text-secondary-wh40k">
          {formatGuildTag(row)}
          {row.guild_code === userGuildCode ? ' · Your guild' : ''}
        </span>
      </div>
    </div>
  )
  const status = (row: Guild) => {
    const Icon = check(row)
      ? CheckCircle2
      : row.api_key_is_valid === false
        ? CircleAlert
        : CircleDashed
    return (
      <div className="min-w-0 space-y-0.5">
        <div className="flex items-center gap-1.5 text-sm font-semibold text-primary-wh40k">
          <Icon
            aria-hidden
            className={
              'size-4 shrink-0 ' +
              (check(row)
                ? 'text-(--success)'
                : row.api_key_is_valid === false
                  ? 'text-(--danger)'
                  : 'text-secondary-wh40k')
            }
          />
          {getApiKeyStatus(row).text}
        </div>
        {row.api_key_last_validated && (
          <span className="block text-xs text-secondary-wh40k">
            <ClientDate date={row.api_key_last_validated} format="date" />
          </span>
        )}
      </div>
    )
  }
  const state = (row: Guild) => (
    <span
      className={
        'inline-flex min-h-6 items-center gap-1 rounded-md border border-(--card-border) px-2 text-xs font-semibold text-primary-wh40k ' +
        (row.enabled ? 'bg-(--hover-bg)' : '')
      }
    >
      {!row.enabled && <Pause className="size-3" aria-hidden />}
      {row.enabled ? 'Enabled' : 'Disabled'}
    </span>
  )
  const controls = (row: Guild) => (
    <div className="flex flex-wrap items-center justify-start gap-x-1 lg:flex-nowrap lg:justify-end">
      <button
        type="button"
        className={action}
        onClick={() => onEdit(row)}
        aria-haspopup="dialog"
        aria-label={'Edit ' + name(row)}
      >
        <Settings2 aria-hidden className="size-4" />
        Edit
      </button>
      {clusterId && (
        <button
          type="button"
          className={action}
          onClick={() => onToggleWebhooks(row.guild_code)}
          aria-haspopup="dialog"
          aria-label={'Manage webhooks for ' + name(row)}
          aria-expanded={expandedWebhooks === row.guild_code}
          aria-controls={
            expandedWebhooks === row.guild_code
              ? 'guild-webhooks-' + row.guild_code
              : undefined
          }
        >
          <Webhook aria-hidden className="size-4" />
          Webhooks
        </button>
      )}
      {row.enabled && (
        <button
          type="button"
          className={action + ' ml-auto lg:ml-0'}
          aria-label={'Disable ' + name(row)}
          aria-haspopup="dialog"
          onClick={() => onDelete(row.guild_code)}
        >
          Disable
        </button>
      )}
    </div>
  )
  const columns: DataTableColumn<Guild>[] = [
    {
      key: 'name',
      header: 'Guild',
      rowHeader: true,
      sortValue: name,
      render: (row) => <div className="min-w-32 max-w-56">{identity(row)}</div>
    },
    {
      key: 'enabled',
      header: 'Guild status',
      sortValue: (row) => Number(row.enabled),
      render: state
    },
    {
      key: 'key',
      header: 'Last API check',
      sortValue: (row) => getApiKeyStatus(row).text,
      render: status
    },
    {
      key: 'owner',
      header: 'Key owner',
      sortValue: (row) => row.api_owner_display ?? '',
      render: (row) => (
        <span className="block max-w-52 wrap-anywhere">
          {row.api_owner_display || '—'}
        </span>
      )
    },
    {
      key: 'raid',
      header: 'Raid rank',
      align: 'right',
      sortValue: (row) => row.GR_Ranking ?? Number.MAX_SAFE_INTEGER,
      render: (row) => row.GR_Ranking ?? '—'
    },
    {
      key: 'war',
      header: 'War rank',
      align: 'right',
      sortValue: (row) => row.GW_Ranking ?? Number.MAX_SAFE_INTEGER,
      render: (row) => row.GW_Ranking ?? '—'
    },
    {
      key: 'actions',
      header: 'Manage',
      align: 'right',
      sortable: false,
      render: controls
    }
  ]
  return (
    <div className="space-y-(--kit-gap)">
      <Panel className="bg-[radial-gradient(ellipse_at_left_top,color-mix(in_srgb,var(--accent)_11%,transparent),transparent_70%)]">
        <div className="grid grid-cols-3 gap-2">
          <Stat label="Guilds" value={guilds.length} size="lg" />
          <Stat
            label="Enabled"
            value={guilds.filter((row) => row.enabled).length}
            size="lg"
          />
          <Stat
            label="Valid keys"
            value={guilds.filter(check).length}
            size="lg"
          />
        </div>
      </Panel>
      <FilterBar
        inlineSearch
        search={
          <label className="relative block min-w-0 flex-[1_1_10rem]">
            <Search
              aria-hidden
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-secondary-wh40k"
            />
            <input
              type="search"
              ref={input}
              aria-label="Search guilds"
              value={search}
              placeholder="Name or tag"
              className={fieldStyle + ' mt-0! pl-9!'}
              onChange={(e) => setSearch(e.currentTarget.value)}
            />
          </label>
        }
        primaryFilters={
          <select
            aria-label="Guild status"
            value={filter}
            onChange={(e) => setFilter(e.currentTarget.value)}
            className={
              fieldStyle +
              ' mt-0! w-auto! min-w-32! grow [--select-arrow-space:1.6rem] [background-size:16px_16px] [background-position:right_5px_center] sm:max-w-52'
            }
          >
            <option value="">All statuses</option>
            <option value="enabled">Enabled</option>
            <option value="disabled">Disabled</option>
            <option value="key">Needs check</option>
          </select>
        }
        activeCount={Number(!!query) + Number(!!filter)}
        onReset={reset}
        resultCount={
          rows.length > 0 && rows.length < guilds.length
            ? rows.length + ' of ' + guilds.length + ' guilds'
            : undefined
        }
      />
      {rows.length ? (
        <div className="min-w-0 lg:overflow-hidden lg:rounded-xl lg:border lg:border-(--card-border) lg:bg-(--card-bg)">
          <DataTable<Guild>
            columns={columns}
            rows={rows}
            defaultSort={{ key: 'name', direction: 'asc' }}
            rowKey={(row) => row.guild_code}
            density="compact"
            stickyFirstColumn
            stickyHeader
            aria-label="Cluster guild directory"
            mobileCard={(row) => (
              <div className="min-w-0 space-y-3">
                <div className="flex min-w-0 items-start justify-between gap-2">
                  {identity(row)}
                  {state(row)}
                </div>
                <dl className="grid grid-cols-2 gap-2.5 text-xs text-secondary-wh40k sm:grid-cols-4">
                  {columns.slice(2, 6).map((col) => (
                    <div key={col.key} className="min-w-0 wrap-anywhere">
                      <dt>{col.header}</dt>
                      <dd className="mt-1 text-sm font-semibold text-primary-wh40k tabular-nums">
                        {col.render(row)}
                      </dd>
                    </div>
                  ))}
                </dl>
                <div className="border-t border-(--card-border) pt-1">
                  {controls(row)}
                </div>
              </div>
            )}
          />
        </div>
      ) : (
        <Panel>
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 text-sm text-primary-wh40k"
          >
            No guilds match these filters.{' '}
            <button type="button" className={action} onClick={reset}>
              Clear filters
            </button>
          </div>
        </Panel>
      )}
    </div>
  )
}
