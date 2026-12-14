import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { GuildCard } from '@/app/(public)/explore/components/GuildCard'
import { readHighlights } from '@/app/(public)/explore/public-snapshots'
import type { GuildData } from '@/app/(public)/explore/types'
import type { dbClient } from '@/app/lib/db/client'
import { transformGuildSnapshot } from '@/app/(public)/explore/utils'
import type { GuildSnapshot } from '@tacticus/app-core/database-extensions'

const hit = {
  boss: 'Swarmlord',
  player: 'Sample One',
  set: 2,
  encounterId: 0,
  damage: 56000,
  rarity: 'Mythic',
  tier: 9
}
const source = {
  guild_code: 'TESTING',
  guild_name: 'Sample Guild',
  guild_tag: 'TAG',
  season: 114,
  rank: 16,
  active_players: 10,
  total_battles: 42,
  avg_damage_per_battle: 2300,
  total_damage: 1234567,
  last_updated: '2026-12-06T00:00:00Z',
  top_boss_hits: [
    hit,
    { ...hit, damage: 42000, tier: 7, player: 'Sample Two' },
    { ...hit, encounterId: 1, player: 'Sample Three' }
  ],
  votlw_champions: [{ season: '103', player: 'Sample One', points: 200 }]
}
function db(data: unknown) {
  const query = {
    select: () => query,
    eq: vi.fn(() => query),
    abortSignal: () => query,
    maybeSingle: async () => ({ data, error: null })
  }
  const from = vi.fn(() => query)
  return {
    client: { from } as unknown as ReturnType<typeof dbClient>,
    from,
    eq: query.eq
  }
}
const card = transformGuildSnapshot(source as unknown as GuildSnapshot)
vi.mock('@/app/components/ui/BossPortrait', () => ({
  BossPortrait: () => null
}))
function show(guild: GuildData) {
  return render(
    <GuildCard
      guild={guild}
      hasMounted={true}
      onToggleExpand={vi.fn()}
      isExpanded={true}
      selectedRarities={['Mythic']}
      defaultRarities={['Mythic', 'Legendary']}
    />
  )
}
describe('public guild highlights', () => {
  it('only reads the public view, handles both the winner and hit privacy modes and does not invent a prime', async () => {
    const { client, from, eq } = db({
      ...source,
      explore_privacy_mode: ['hide_primes', 'hide_players', 'obfuscate_values']
    })
    const row = await readHighlights(client, card, new AbortController().signal)
    expect(from.mock.calls).toEqual([['public_guild_snapshots_explore']])
    expect(eq).toHaveBeenCalledWith('guild_code', 'TESTING')
    expect(row?.top_boss_hits).toHaveLength(2)
    expect(
      row?.top_boss_hits.every(
        (x) => x.player === 'Anonymous Warrior' && x.isObfuscated
      )
    ).toBe(true)
    expect(row?.votlw_champions[0]?.player).toBe('Anonymous Warrior')
    const { container } = show(row!)
    expect(container.textContent).not.toContain('Sample One')
    expect(container.textContent).not.toContain('Prime 1')
    expect(container.textContent).toContain('~')
  })
  it.each([
    null,
    { ...source, season: 115 },
    { ...source, guild_code: 'OTHER' },
    { ...source, last_updated: '2026-12-07' },
    { ...source, explore_privacy_mode: 'hide_all' }
  ])('discards unavailable or changed records', async (row) => {
    expect(
      await readHighlights(db(row).client, card, new AbortController().signal)
    ).toBeNull()
  })
  it('can inspect the other tier without replacing the main or prime', async () => {
    const user = userEvent.setup()
    show(card)
    expect(screen.getByText('Prime 1')).toBeTruthy()
    const tiers = screen.getByRole('button', { name: /Show all 2 hits/ })
    expect(tiers.getAttribute('aria-expanded')).toBe('false')
    await user.click(tiers)
    expect(tiers.getAttribute('aria-expanded')).toBe('true')
    const details = document.getElementById(
      tiers.getAttribute('aria-controls')!
    )!
    expect(within(details).getByText('Sample Two')).toBeTruthy()
    expect(details.textContent).toContain('Tier 7')
    expect(details.textContent).toContain('Tier 9')
  })
})
