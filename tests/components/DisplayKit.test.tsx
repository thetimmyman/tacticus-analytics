import { fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import {
  Chip,
  DataTable,
  PageHeader,
  Panel,
  SegmentedToggle,
  Stat,
  cn
} from '@tacticus/ui-kit'
import { MetricBar } from '@/app/components/ui'

const OPTIONS = [
  { value: 'cards', label: 'Cards' },
  { value: 'table', label: 'Table' },
  { value: 'raw', label: 'Raw', disabled: true },
  { value: 'chart', label: 'Chart' }
]

function Harness({ semantics }: { semantics?: 'radio' | 'tab' }) {
  const [value, setValue] = useState('cards')
  return (
    <SegmentedToggle
      label="Layout"
      semantics={semantics}
      idPrefix="t"
      value={value}
      onChange={setValue}
      options={OPTIONS}
    />
  )
}

describe('SegmentedToggle', () => {
  it('is a labelled radio group with one segment in the tab order', () => {
    render(<Harness />)
    const group = screen.getByRole('radiogroup', { name: 'Layout' })
    const radios = within(group).getAllByRole('radio')
    expect(radios.map((r) => r.getAttribute('aria-checked'))).toEqual([
      'true',
      'false',
      'false',
      'false'
    ])
    expect(radios.map((r) => r.tabIndex)).toEqual([0, -1, -1, -1])
  })

  it('moves and selects with arrows, Home and End, skipping disabled segments', () => {
    render(<Harness />)
    const group = screen.getByRole('radiogroup')
    fireEvent.keyDown(group, { key: 'ArrowRight' })
    expect(screen.getByRole('radio', { name: 'Table' })).toBeChecked()
    // "Raw" is disabled, so the next stop is Chart.
    fireEvent.keyDown(group, { key: 'ArrowRight' })
    expect(screen.getByRole('radio', { name: 'Chart' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Chart' })).toHaveFocus()
    fireEvent.keyDown(group, { key: 'ArrowRight' })
    expect(screen.getByRole('radio', { name: 'Cards' })).toBeChecked()
    fireEvent.keyDown(group, { key: 'End' })
    expect(screen.getByRole('radio', { name: 'Chart' })).toBeChecked()
    fireEvent.keyDown(group, { key: 'Home' })
    expect(screen.getByRole('radio', { name: 'Cards' })).toBeChecked()
    fireEvent.keyDown(group, { key: 'ArrowLeft' })
    expect(screen.getByRole('radio', { name: 'Chart' })).toBeChecked()
  })

  it('ignores unrelated keys and clicks on disabled segments', () => {
    render(<Harness />)
    fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'a' })
    fireEvent.click(screen.getByRole('radio', { name: 'Raw' }))
    expect(screen.getByRole('radio', { name: 'Cards' })).toBeChecked()
  })

  it('offers tab semantics with ids and selected state', () => {
    render(<Harness semantics="tab" />)
    const list = screen.getByRole('tablist', { name: 'Layout' })
    const tabs = within(list).getAllByRole('tab')
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
    expect(tabs[0]).toHaveAttribute('id', 't-cards')
    expect(tabs[0]).not.toHaveAttribute('aria-checked')
    fireEvent.keyDown(list, { key: 'ArrowRight' })
    expect(screen.getByRole('tab', { name: 'Table' })).toHaveAttribute(
      'aria-selected',
      'true'
    )
  })
})

describe('Stat', () => {
  it('states direction and tone in words, not only colour', () => {
    render(
      <Stat
        label="Win rate"
        value="61%"
        delta={{ value: '3.2%', direction: 'down', tone: 'bad' }}
      />
    )
    expect(screen.getByText(/Decrease, unfavourable/u)).toBeInTheDocument()
    expect(screen.getByText(/3\.2%/u)).toBeInTheDocument()
  })

  it('names a flat change', () => {
    render(
      <Stat label="Runs" value="4" delta={{ value: '0', direction: 'flat' }} />
    )
    expect(screen.getByText(/No change/u)).toBeInTheDocument()
  })
})

describe('Chip', () => {
  it.each(['good', 'warn', 'bad'] as const)(
    'draws a glyph for %s so the tone is not hue alone',
    (tone) => {
      const { container } = render(<Chip tone={tone}>Label</Chip>)
      expect(container.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
      expect(screen.getByText('Label')).toBeInTheDocument()
    }
  )

  it('keeps neutral and accent plain and lets a caller replace the glyph', () => {
    const { container, rerender } = render(<Chip>Plain</Chip>)
    expect(container.querySelector('svg')).toBeNull()
    rerender(
      <Chip tone="good" icon={null}>
        Quiet
      </Chip>
    )
    expect(container.querySelector('svg')).toBeNull()
  })
})

describe('Panel and PageHeader', () => {
  it('labels the region by its title and renders every slot', () => {
    render(
      <Panel
        kicker="Kicker"
        title="Boss damage"
        meta="Meta"
        actions={<button type="button">Act</button>}
        footer="Footer"
      >
        Body
      </Panel>
    )
    const region = screen.getByRole('region', { name: 'Boss damage' })
    expect(within(region).getByRole('heading', { level: 3 })).toHaveTextContent(
      'Boss damage'
    )
    for (const text of ['Kicker', 'Meta', 'Footer', 'Body']) {
      expect(within(region).getByText(text)).toBeInTheDocument()
    }
    expect(within(region).getByRole('button', { name: 'Act' })).toBeVisible()
  })

  it('renders a bare panel without a header', () => {
    const { container } = render(<Panel variant="inset">Body</Panel>)
    expect(container.querySelector('h3')).toBeNull()
    expect(screen.queryByRole('region')).toBeNull()
  })

  it('only fits compact actions alongside the heading when requested', () => {
    const control = <button type="button">Review</button>
    const { rerender } = render(<PageHeader title="Access" actions={control} />)
    const actions = () =>
      screen.getByRole('button', { name: 'Review' }).parentElement
    expect(actions()).toHaveClass('basis-full')
    rerender(<PageHeader title="Access" actions={control} inlineActions />)
    expect(actions()).toHaveClass('basis-auto')
    expect(screen.getByRole('heading').closest('header')).toHaveClass(
      'flex-wrap'
    )
  })

  it('renders the page header as an h1 with its slots', () => {
    render(
      <PageHeader
        title="Overview"
        kicker="Kicker"
        meta={<Chip>Live</Chip>}
        description="About"
        actions={<button type="button">Go</button>}
      />
    )
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Overview'
    )
    expect(screen.getByText('Live')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Go' })).toBeInTheDocument()
  })
})

describe('MetricBar', () => {
  it('names the bar, states the target and shows its stats', () => {
    render(
      <MetricBar
        label="Example Player"
        value={42}
        target={70}
        stats={[
          { key: 'a', label: 'Avg', value: '1.2M' },
          { key: 'b', label: 'Best', value: '2.4M' }
        ]}
      />
    )
    const bar = screen.getByRole('progressbar', { name: 'Example Player' })
    expect(bar).toHaveAttribute('aria-valuenow', '42')
    expect(bar).toHaveAttribute('aria-valuetext', '42%, target 70%')
    expect(screen.getByText('1.2M')).toBeInTheDocument()
  })
})

describe('DataTable affordances', () => {
  const rows = [
    { id: 'a', name: 'Alpha' },
    { id: 'b', name: 'Beta' }
  ]
  const columns = [
    { key: 'name', header: 'Name', render: (r: { name: string }) => r.name }
  ]

  it('keeps the header sticky inside a bounded scroller when asked', () => {
    render(
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(r) => r.id}
        stickyHeader
        maxHeight="12rem"
      />
    )
    const header = screen.getByRole('columnheader', { name: /Name/u })
    expect(header.className).toContain('sticky')
    expect(header.className).toContain('top-0')
    expect(header.closest('div')?.getAttribute('style')).toContain('12rem')
  })

  it('can keep player names in view on desktop while using mobile cards', () => {
    const { container } = render(
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(r) => r.id}
        mobileCard="auto"
        stickyFirstColumn
      />
    )
    expect(container.querySelector('th')?.className).toContain('left-0')
    expect(container.querySelector('td')?.className).toContain('sticky')
    expect(screen.getByTestId('datatable-mobile-cards').textContent).toContain(
      'Alpha'
    )
  })

  it('does not change a plain table', () => {
    render(<DataTable rows={rows} columns={columns} rowKey={(r) => r.id} />)
    const header = screen.getByRole('columnheader', { name: /Name/u })
    expect(header.className).not.toContain('sticky')
  })

  it('makes tall results keyboard-scrollable without offering horizontal controls', () => {
    render(
      <DataTable
        stickyHeader
        rows={rows}
        columns={columns}
        rowKey={(r) => r.id}
      />
    )
    const scroller = screen.getByRole('table').parentElement as HTMLElement
    Object.defineProperties(scroller, {
      clientWidth: { value: 800 },
      scrollWidth: { value: 800 },
      clientHeight: { value: 240 },
      scrollHeight: { value: 940, configurable: true }
    })
    fireEvent.scroll(scroller)
    expect(screen.getByRole('region', { name: 'Scrollable data table' })).toBe(
      scroller
    )
    expect(scroller).toHaveAttribute('tabindex', '0')
    expect(screen.queryByRole('button', { name: 'Next columns' })).toBeNull()
    Object.defineProperty(scroller, 'scrollHeight', { value: 240 })
    fireEvent.scroll(scroller)
    expect(scroller).not.toHaveAttribute('tabindex')
  })

  it('reveals a partially visible sort control beside a pinned first column', () => {
    render(
      <DataTable
        rows={rows}
        columns={[
          ...columns,
          { ...columns[0]!, key: 'season', header: 'Season' }
        ]}
        rowKey={(r) => r.id}
        stickyFirstColumn
      />
    )
    const frame = screen.getByRole('table').parentElement as HTMLElement
    const scrollBy = vi.fn()
    Object.defineProperties(frame, {
      clientWidth: { value: 480 },
      scrollWidth: { value: 500 },
      scrollBy: { value: scrollBy }
    })
    fireEvent.scroll(frame)
    const sort = screen.getByRole('button', { name: 'Sort by Season' })
    vi.spyOn(sort, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(417, 0, 75, 44)
    )
    fireEvent.focus(sort)
    expect(scrollBy).toHaveBeenCalledWith(expect.objectContaining({ left: 12 }))
  })

  it('offers column controls only on an overflowing table and stops at the edges', () => {
    render(<DataTable rows={rows} columns={columns} rowKey={(r) => r.id} />)
    const scroller = screen.getByRole('table').parentElement as HTMLElement
    expect(screen.queryByRole('button', { name: 'Next columns' })).toBeNull()
    const scrollBy = vi.fn()
    Object.defineProperties(scroller, {
      clientWidth: { value: 300 },
      scrollWidth: { value: 900, configurable: true },
      scrollBy: { value: scrollBy }
    })
    fireEvent.scroll(scroller)
    const next = screen.getByRole('button', { name: 'Next columns' })
    const prev = screen.getByRole('button', { name: 'Previous columns' })
    expect(next).toHaveAttribute('aria-controls', scroller.id)
    expect(prev).toBeDisabled()
    fireEvent.click(next)
    expect(scrollBy).toHaveBeenCalledWith(
      expect.objectContaining({ left: expect.any(Number) })
    )
    expect(scrollBy.mock.calls[0]?.[0].left).toBeGreaterThan(0)
    scroller.scrollLeft = 600
    fireEvent.scroll(scroller)
    expect(next).toBeDisabled()
    fireEvent.click(prev)
    expect(scrollBy.mock.calls[1]?.[0].left).toBeLessThan(0)
    scroller.scrollLeft = 0
    Object.defineProperty(scroller, 'scrollWidth', { value: 300 })
    fireEvent.scroll(scroller)
    expect(screen.queryByRole('button', { name: 'Next columns' })).toBeNull()
  })

  it('gives a rich header a distinct name and announces the resolved mobile order', () => {
    render(
      <DataTable
        rows={rows}
        columns={[
          { ...columns[0]!, header: <span>Player</span>, headerTitle: 'Player' }
        ]}
        rowKey={(r) => r.id}
        mobileCard="auto"
      />
    )
    const field = screen.getByRole('combobox', { name: 'Sort by' })
    expect(within(field).getByRole('option', { name: 'Player' })).toHaveValue(
      'name'
    )
    fireEvent.change(field, { target: { value: 'name' } })
    expect(screen.getByRole('status')).toHaveTextContent(
      'Sorted by Player, descending'
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'Sort Player ascending' })
    )
    expect(screen.getByRole('status')).toHaveTextContent(
      'Sorted by Player, ascending'
    )
    expect(screen.getByRole('columnheader')).toHaveAttribute(
      'aria-sort',
      'ascending'
    )
  })

  it('shows an edge shadow only on a side with more content', () => {
    render(<DataTable rows={rows} columns={columns} rowKey={(r) => r.id} />)
    const scroller = screen.getByRole('table').parentElement as HTMLElement
    const start = screen.getByTestId('datatable-edge-start')
    const end = screen.getByTestId('datatable-edge-end')
    Object.defineProperty(scroller, 'clientWidth', { value: 100 })
    Object.defineProperty(scroller, 'scrollWidth', { value: 300 })
    scroller.scrollLeft = 0
    fireEvent.scroll(scroller)
    expect(start).toHaveClass('opacity-0')
    expect(end).toHaveClass('opacity-100')
    scroller.scrollLeft = 200
    fireEvent.scroll(scroller)
    expect(start).toHaveClass('opacity-100')
    expect(end).toHaveClass('opacity-0')
  })
})

describe('cn', () => {
  it('keeps a text colour when a text-micro size is added', () => {
    expect(cn('text-primary-wh40k text-xs', 'text-micro')).toBe(
      'text-primary-wh40k text-micro'
    )
  })
})
