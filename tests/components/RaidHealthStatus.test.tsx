import { render, screen } from '@testing-library/react'
import { describe, it, vi, expect, afterEach } from 'vitest'
import { SystemHealthWidget } from '@/app/components/dashboard/SystemHealthWidget'

afterEach(() => vi.unstubAllGlobals())

describe('Raid health status', () => {
  it('keeps a report available if health returns an error document', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({ error: 'Unavailable' }, { status: 503 })
      )
    )
    render(<SystemHealthWidget />)
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Service status unavailable'
    )
    expect(screen.queryByText(/Healthy/)).toBeNull()
  })
  it('states the check outcomes it knows without treating missing checks as healthy', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          status: 'degraded',
          checks: { database: { status: 'pass' }, auth: { status: 'fail' } }
        })
      )
    )
    render(<SystemHealthWidget />)
    const status = await screen.findByRole('status')
    expect(status).toHaveTextContent(/Database.*Available/)
    expect(status).toHaveTextContent(/Sign-in.*Unavailable/)
    expect(status).toHaveTextContent(/Metrics.*Unknown/)
  })
})
