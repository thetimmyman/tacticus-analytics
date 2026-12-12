import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within
} from '@testing-library/react'
import LeaderAnalytics from '@/app/(dashboard)/leaderboards/components/LeaderAnalytics'
import {
  clusterReportRpc,
  clusterReportTable,
  startClusterStory
} from '../../.storybook/fixtures/cluster-analytics'

let scene = 'leader'
const seen: string[] = []
const scope = {
  accessLevel: 'cluster',
  clusterCode: 'EX',
  guildCode: 'EXAMPLE',
  hasClusterAccess: true,
  hasGuildAccess: true
}
vi.mock('@/app/lib/hooks/useDataContext', () => ({
  useDataContext: () => ({ context: scope, loading: false })
}))
const database = {
  from: (table: string) => clusterReportTable(scene, table),
  rpc: (name: string) => {
    seen.push(name)
    return clusterReportRpc(scene, name)
  }
}
vi.mock('@/app/lib/db/client', () => ({ dbClient: () => database }))
vi.mock('@/app/components/ui/BossPortrait', () => ({
  BossPortrait: () => null
}))
vi.mock('@/app/components/PlayerBattleLog', () => ({
  default: ({
    guild,
    season,
    bossFilter,
    showAllGuilds
  }: {
    guild?: string
    season: string
    bossFilter?: string
    showAllGuilds: boolean
  }) => (
    <p>
      {[
        season,
        showAllGuilds ? 'All guilds' : guild,
        bossFilter || 'All bosses'
      ].join(' · ')}
    </p>
  )
}))
vi.mock('@/app/lib/hooks/useMediaQuery', () => ({ useMediaQuery: () => false }))

beforeEach(() => {
  scene = 'leader'
  seen.length = 0
  startClusterStory()
})
afterEach(() => cleanup())
const view = () => render(<LeaderAnalytics season="112" />)
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }))
const radio = (name: string) =>
  fireEvent.click(screen.getByRole('radio', { name }))
const select = (name: string, value: string) =>
  fireEvent.change(screen.getByRole('combobox', { name }), {
    target: { value }
  })
const panel = () => within(screen.getByRole('tabpanel'))
it('shows the season and opens a selected guild in activity without reloading the report', async () => {
  view()
  await screen.findAllByText('Vanguard')
  expect(screen.getByText('Season 112')).toBeVisible()
  expect(seen).not.toContain('get_cluster_boss_matrix')
  fireEvent.click(
    screen.getAllByRole('button', { name: 'Activity for Vanguard' })[0]!
  )
  expect(await screen.findByText('112 · EXAMPLE · All bosses')).toBeVisible()
  select('Boss', 'Magnus')
  expect(screen.getByText('112 · EXAMPLE · Magnus')).toBeVisible()
  tab('Guilds')
  tab('Activity')
  expect(screen.getByText('112 · EXAMPLE · Magnus')).toBeVisible()
  fireEvent.click(button('Reset filters'))
  expect(screen.getByText('112 · All guilds · All bosses')).toBeVisible()
  expect(
    seen.filter((name) => name === 'get_leader_analytics_guilds')
  ).toHaveLength(1)
})
it('compares the same boss across guilds and keeps token options independent of finishers', async () => {
  view()
  tab('Bosses')
  const lap = await screen.findByRole('combobox', { name: 'Lap' })
  expect(lap).toHaveValue('2')
  expect(within(lap).getByRole('option', { name: 'Lap 3' })).toBeVisible()
  expect(screen.getByRole('combobox', { name: 'Boss stage' })).toHaveValue('L1')
  const finish = screen.getByRole('checkbox', { name: 'Include finishers' })
  expect(finish).not.toBeChecked()
  fireEvent.click(finish)
  radio('Tokens to kill')
  const sides = screen.getByRole('checkbox', { name: 'Include side bosses' })
  expect(sides).toBeChecked()
  fireEvent.click(sides)
  select('Boss stage', 'L3')
  expect(panel().getAllByText('Live').length).toBeGreaterThan(0)
  select('Lap', '0')
  tab('Guilds')
  tab('Bosses')
  expect(lap).toHaveValue('0')
  expect(screen.getByRole('combobox', { name: 'Boss stage' })).toHaveValue('L3')
  expect(sides).not.toBeChecked()
  radio('Damage per token')
  expect(
    screen.getByRole('checkbox', { name: 'Include finishers' })
  ).toBeChecked()
  expect(
    seen.filter((name) => name === 'get_cluster_boss_matrix')
  ).toHaveLength(1)
})
it('does not call an interrupted season empty and can retry it', async () => {
  scene = 'retry'
  view()
  await screen.findByRole('alert')
  expect(screen.queryByText(/No guild activity/)).toBeNull()
  fireEvent.click(button('Retry guilds'))
  await screen.findAllByText('Vanguard')
})
it('recovers the boss comparison independently of the guild overview', async () => {
  scene = 'matrix-retry'
  view()
  await screen.findAllByText('Vanguard')
  tab('Bosses')
  fireEvent.click(await screen.findByRole('button', { name: 'Retry bosses' }))
  await screen.findByRole('combobox', { name: 'Lap' })
  tab('Guilds')
  expect(
    seen.filter((name) => name === 'get_leader_analytics_guilds')
  ).toHaveLength(1)
})
it('preserves the performance results while identifying unavailable API data', async () => {
  scene = 'partial'
  view()
  await screen.findAllByText('Vanguard')
  radio('Roster & sync')
  expect(panel().getByText(/API coverage is unavailable/)).toBeVisible()
  expect(panel().queryByText('0/0')).toBeNull()
})
it('resets data and filters for a newly selected season', async () => {
  const current = view()
  await screen.findAllByText('Vanguard')
  tab('Activity')
  select('Guild', 'EXAMPLE')
  current.rerender(<LeaderAnalytics season="111" />)
  await screen.findByText('Season 111')
  await screen.findByText(/No guild activity/)
  expect(screen.queryByText('Vanguard')).toBeNull()
})
