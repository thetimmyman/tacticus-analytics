import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MobileCardList, type MobileCardListItem } from './MobileCardList'

function items(overrides: Partial<MobileCardListItem> = {}) {
  const onAction = vi.fn()
  const list: MobileCardListItem[] = [
    {
      id: 'a',
      title: 'Alpha',
      state: 'Ready',
      expand: <p>Alpha details</p>,
      action: <button onClick={onAction}>Alpha action</button>,
      ...overrides
    },
    { id: 'b', title: 'Beta', expand: <p>Beta details</p> },
    { id: 'c', title: 'Plain', detail: 'Not expandable' }
  ]
  return { list, onAction }
}

describe('MobileCardList collapsible rows', () => {
  it('renders collapsed rows with a disclosure button and no panel', () => {
    render(<MobileCardList items={items().list} />)
    const toggle = screen.getByRole('button', { name: /Alpha/ })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(toggle.getAttribute('aria-controls')).toBeTruthy()
    expect(screen.queryByText('Alpha details')).toBeNull()
    expect(screen.queryByText('Alpha action')).toBeNull()
  })

  it('opens in place and links the button to its panel', () => {
    render(<MobileCardList items={items().list} />)
    const toggle = screen.getByRole('button', { name: /Alpha/ })
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    const panel = document.getElementById(
      toggle.getAttribute('aria-controls') ?? ''
    )
    expect(panel?.textContent).toContain('Alpha details')
    expect(panel?.textContent).toContain('Alpha action')
    // Other rows stay closed.
    expect(screen.queryByText('Beta details')).toBeNull()
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
  })

  it('does not toggle when an action inside the panel is used', () => {
    const { list, onAction } = items()
    render(<MobileCardList items={list} />)
    const toggle = screen.getByRole('button', { name: /Alpha/ })
    fireEvent.click(toggle)
    fireEvent.click(screen.getByRole('button', { name: 'Alpha action' }))
    expect(onAction).toHaveBeenCalledTimes(1)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
  })

  it('keeps a row open when the same ids arrive again with new data', () => {
    const { rerender } = render(<MobileCardList items={items().list} />)
    fireEvent.click(screen.getByRole('button', { name: /Alpha/ }))
    rerender(
      <MobileCardList
        items={items({ title: 'Alpha (refreshed)', state: 'Used' }).list}
      />
    )
    const toggle = screen.getByRole('button', { name: /Alpha \(refreshed\)/ })
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByText('Alpha details')).toBeTruthy()
  })

  it('leaves rows without expand as before', () => {
    render(<MobileCardList items={items().list} />)
    expect(screen.getByText('Not expandable')).toBeTruthy()
    expect(screen.getAllByRole('button')).toHaveLength(2)
  })

  it('renders the empty node when there are no items', () => {
    render(<MobileCardList items={[]} empty={<p>Nothing here</p>} />)
    expect(screen.getByText('Nothing here')).toBeTruthy()
  })
})
