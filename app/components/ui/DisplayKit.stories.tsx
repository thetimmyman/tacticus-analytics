import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import {
  Chip,
  DataTable,
  PageHeader,
  Panel,
  SegmentedToggle,
  Stat,
  type DataTableColumn
} from '@tacticus/ui-kit'
import { MetricBar } from './MetricBar'

/**
 * Compact display kit: Panel, Stat, Chip, SegmentedToggle, PageHeader,
 * MetricBar and the DataTable edge shadow and sticky header. All colours are the
 * runtime theme tokens, so render each story in dark, light and special themes.
 * Names and numbers are invented.
 */

const meta: Meta = {
  title: 'UI/Display kit',
  parameters: { layout: 'fullscreen' }
}

export default meta

type Story = StoryObj

interface SampleRow {
  id: string
  name: string
  runs: number
  rate: number
  avg: number
  best: number
  note: string
}

const ROWS: SampleRow[] = Array.from({ length: 18 }, (_, index) => ({
  id: `row-${index + 1}`,
  name: `Example Unit ${index + 1}`,
  runs: 40 + ((index * 7) % 23),
  rate: 35 + ((index * 11) % 60),
  avg: 120_000 + index * 8_250,
  best: 210_000 + index * 11_500,
  note: index % 3 === 0 ? 'Needs more data' : 'Stable sample'
}))

const COLUMNS: DataTableColumn<SampleRow>[] = [
  { key: 'name', header: 'Unit', render: (row) => row.name },
  { key: 'runs', header: 'Runs', align: 'right', render: (row) => row.runs },
  {
    key: 'rate',
    header: 'Win rate',
    align: 'right',
    render: (row) => `${row.rate}%`,
    sortValue: (row) => row.rate
  },
  {
    key: 'avg',
    header: 'Average',
    align: 'right',
    render: (row) => row.avg.toLocaleString('en-US'),
    sortValue: (row) => row.avg
  },
  {
    key: 'best',
    header: 'Best',
    align: 'right',
    render: (row) => row.best.toLocaleString('en-US'),
    sortValue: (row) => row.best
  },
  { key: 'note', header: 'Note', render: (row) => row.note }
]

function ViewToggle({ semantics }: { semantics: 'radio' | 'tab' }) {
  const [view, setView] = useState('cards')
  return (
    <SegmentedToggle
      label="Layout"
      semantics={semantics}
      idPrefix={`demo-${semantics}`}
      value={view}
      onChange={setView}
      options={[
        { value: 'cards', label: 'Cards' },
        { value: 'table', label: 'Table' },
        { value: 'chart', label: 'Chart' },
        { value: 'raw', label: 'Raw', disabled: true }
      ]}
    />
  )
}

export const Overview: Story = {
  render: () => (
    <div className="mx-auto max-w-5xl p-2 sm:p-4">
      <PageHeader
        kicker="Example squad"
        title="Season overview"
        meta={<Chip tone="accent">Live</Chip>}
        description="Invented figures for the compact display kit."
        actions={<ViewToggle semantics="radio" />}
      />
      <div className="kit-stack">
        <div className="grid grid-cols-2 gap-(--kit-gap) sm:grid-cols-4">
          {(
            [
              [
                'Tokens left',
                '412',
                { value: '38', direction: 'down', tone: 'bad' }
              ],
              [
                'Win rate',
                '61%',
                { value: '3.2%', direction: 'up', tone: 'good' }
              ],
              ['Damage', '1.8M', { value: '0', direction: 'flat' }],
              ['Losses', '14', { value: '2', direction: 'down', tone: 'good' }]
            ] as const
          ).map(([label, value, delta]) => (
            <Panel key={label} variant="inset">
              <Stat label={label} value={value} delta={delta} size="lg" />
            </Panel>
          ))}
        </div>
        <Panel
          kicker="Progress"
          title="Boss contribution"
          meta="Updated 5 minutes ago"
          actions={
            <>
              <Chip tone="good">On pace</Chip>
              <Chip tone="warn">2 behind</Chip>
              <Chip tone="bad">1 missed</Chip>
              <Chip>Neutral</Chip>
            </>
          }
          flush
          footer="Tick marks the personal goal."
        >
          <div className="divide-y divide-(--card-border)">
            <MetricBar
              label="Example Player One"
              meta="Rank 1"
              value={82}
              target={70}
              tone="success"
              stats={[
                { key: 'a', label: 'Avg', value: '1.2M' },
                { key: 'b', label: 'Best', value: '2.4M' },
                {
                  key: 'c',
                  label: 'Last',
                  value: '1.1M',
                  delta: { value: '8%', direction: 'up', tone: 'good' }
                }
              ]}
            />
            <MetricBar
              label="Example Player Two"
              meta="Rank 2"
              value={48}
              target={70}
              tone="warning"
              stats={[
                { key: 'a', label: 'Avg', value: '0.9M' },
                { key: 'b', label: 'Best', value: '1.7M' },
                {
                  key: 'c',
                  label: 'Last',
                  value: '0.9M',
                  delta: { value: '4%', direction: 'down', tone: 'bad' }
                }
              ]}
            />
            <MetricBar
              label="Example Player Three with a rather long display name"
              value={19}
              target={70}
              tone="danger"
              stats={[
                { key: 'a', label: 'Avg', value: '0.3M' },
                { key: 'b', label: 'Best', value: '0.6M' },
                { key: 'c', label: 'Runs', value: '3' }
              ]}
            />
          </div>
        </Panel>
        <Panel
          variant="raised"
          title="Raised panel"
          meta="Shadow and accent edge"
        >
          Body text on the raised surface.
        </Panel>
      </div>
    </div>
  )
}

export const Toggles: Story = {
  render: () => (
    <div className="space-y-4 p-4">
      <ViewToggle semantics="radio" />
      <ViewToggle semantics="tab" />
    </div>
  )
}

export const Chips: Story = {
  render: () => (
    <div className="flex flex-wrap gap-2 p-4">
      <Chip>Neutral</Chip>
      <Chip tone="accent">Accent</Chip>
      <Chip tone="good">Ready</Chip>
      <Chip tone="warn">Estimated</Chip>
      <Chip tone="bad">Not ready</Chip>
    </div>
  )
}

export const TableAffordances: Story = {
  render: () => (
    <div className="mx-auto max-w-md p-2 sm:p-4">
      <Panel title="Sticky header, edge shadow" flush>
        <DataTable
          rows={ROWS}
          columns={COLUMNS}
          rowKey={(row) => row.id}
          defaultSort={{ key: 'rate', direction: 'desc' }}
          stickyHeader
          maxHeight="22rem"
          tableClassName="min-w-[34rem]"
        />
      </Panel>
    </div>
  )
}
