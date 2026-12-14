import { afterEach, describe, it, expect, vi } from 'vitest'
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { DeploymentManager } from '@/app/(dashboard)/admin/deployments/DeploymentManager'

const current = { version: '1.2.3', buildNumber: 42, lastUpdated: '2026-05-01' }
const report = {
  current,
  services: [],
  selfHosted: true,
  managementAvailable: false,
  timestamp: '2026-08-03T12:00:00Z'
}
function mount(...results: Response[]) {
  const load = vi.fn(async () => {
    const response = results.shift()
    if (!response) throw Error('Example connection lost')
    return response
  })
  vi.stubGlobal('fetch', load)
  render(<DeploymentManager />)
  return load
}
const check = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
const error = (status: number) =>
  Response.json({ error: { message: 'private example' } }, { status })
function paths() {
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
    'Release information'
  )
  expect(
    screen.getByRole('link', { name: 'Admin dashboard' }).getAttribute('href')
  ).toBe('/admin/feature-releases')
  expect(
    screen.getByRole('link', { name: 'Service status' }).getAttribute('href')
  ).toBe('/status')
  expect(
    screen.queryByRole('button', { name: /rollback|remove|clean|deploy/i })
  ).toBeNull()
  expect(screen.queryByText('private example')).toBeNull()
}
afterEach(() => vi.unstubAllGlobals())
describe('Deployment report', () => {
  it('displays version metadata and a separate check time using read requests only', async () => {
    const load = mount(
      Response.json(report),
      Response.json({ ...report, current: { ...current, version: '1.2.4' } })
    )
    await screen.findByText('1.2.3')
    paths()
    expect(screen.getByText('42')).toBeTruthy()
    expect(screen.getByText('2026-05-01')).toBeTruthy()
    expect(
      screen.getByText(/last checked/i).parentElement?.querySelector('time')
        ?.dateTime
    ).toBe(report.timestamp)
    expect(screen.getByText(/operator release runbook/)).toBeTruthy()
    check()
    await screen.findByText('1.2.4')
    expect(load).toHaveBeenCalledTimes(2)
    expect(load).toHaveBeenNthCalledWith(
      1,
      '/api/admin/deployments',
      expect.objectContaining({ method: 'GET', cache: 'no-store' })
    )
    expect(load).toHaveBeenNthCalledWith(
      2,
      '/api/admin/deployments',
      expect.objectContaining({ method: 'GET' })
    )
  })
  it('omits absent build metadata', async () => {
    mount(Response.json({ ...report, current: { version: 'example-release' } }))
    await screen.findByText('example-release')
    expect(screen.queryByText('Build number')).toBeNull()
    expect(screen.queryByText('Version updated')).toBeNull()
  })
  it('explains the missing file fallback without publishing fake build zero', async () => {
    mount(
      Response.json({
        ...report,
        current: { version: 'unknown', buildNumber: 0, lastUpdated: '' }
      })
    )
    await screen.findByText(/No version was recorded/i)
    paths()
    expect(screen.queryByText('0')).toBeNull()
    expect(screen.queryByText('unknown')).toBeNull()
  })
  it('distinguishes an unsupported installation from an interrupted check', async () => {
    mount(error(400))
    await screen.findByText(/self-hosted installations/)
    expect(screen.queryByRole('alert')).toBeNull()
    paths()
  })
  it('provides a retry when a report is interrupted', async () => {
    mount(error(500), Response.json(report))
    await screen.findByRole('alert')
    expect(screen.queryByText(/self-hosted installations/)).toBeNull()
    paths()
    check()
    await screen.findByText('1.2.3')
    expect(screen.queryByRole('alert')).toBeNull()
  })
  it('keeps the last confirmed version clearly dated on a transient interruption', async () => {
    mount(Response.json(report))
    await screen.findByText('1.2.3')
    check()
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /last successful check/
    )
    expect(screen.getByText('1.2.3')).toBeTruthy()
    expect(screen.getByText('Previous result')).toBeTruthy()
  })
  it.each([401, 403])(
    'clears prior metadata when access changes (%d)',
    async (status) => {
      mount(Response.json(report), error(status))
      await screen.findByText('1.2.3')
      check()
      await waitFor(() => expect(screen.queryByText('1.2.3')).toBeNull())
      expect(screen.getByRole('alert').textContent).toMatch(/admin access/i)
      paths()
    }
  )
  it('does not treat malformed data as version metadata', async () => {
    mount(Response.json({ ...report, current: { version: { private: true } } }))
    await screen.findByRole('alert')
    paths()
  })
  it('ignores a late response after a stalled check has timed out and the next one succeeded', async () => {
    vi.useFakeTimers()
    try {
      let resolve: (input: Response) => void = () => {}
      const load = vi
        .fn()
        .mockReturnValueOnce(
          new Promise<Response>((done) => {
            resolve = done
          })
        )
        .mockResolvedValueOnce(Response.json(report))
      vi.stubGlobal('fetch', load)
      render(<DeploymentManager />)
      expect(screen.getByRole('status').textContent).toMatch(/Checking/)
      check()
      expect(load).toHaveBeenCalledTimes(1)
      await act(async () => {
        await vi.advanceTimersByTimeAsync(15001)
      })
      expect(screen.getByRole('alert')).toBeTruthy()
      await act(async () => {
        check()
      })
      expect(screen.getByText('1.2.3')).toBeTruthy()
      await act(async () => {
        resolve(Response.json({ ...report, current: { version: 'previous' } }))
      })
      expect(screen.queryByText('previous')).toBeNull()
      expect(screen.getByText('1.2.3')).toBeTruthy()
    } finally {
      vi.useRealTimers()
    }
  })
})
