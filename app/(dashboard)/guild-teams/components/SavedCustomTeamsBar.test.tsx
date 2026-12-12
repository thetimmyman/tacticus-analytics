import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '@/tests/utils/render'
import type { RaidTeamHero } from '@/app/lib/constants/guild-raid-teams'
import type { SavedTeam } from '@/app/lib/guild-teams/saved-teams'
import { SavedCustomTeamsBar } from './SavedCustomTeamsBar'

const saved = (n: number, name: string): SavedTeam => ({
  id: `00000000-0000-4000-8000-00000000000${n}`,
  name,
  heroes: [
    { unitId: 'alphaOne', tier: 'core' },
    { unitId: 'retired', tier: 'secondary' }
  ],
  updatedAt: '2026-01-01T00:00:00Z'
})

const mappings = {
  alphaOne: { display_name: 'Alpha One' },
  bravoTwo: { display_name: 'Bravo Two' }
}

const building: RaidTeamHero[] = [
  { unitId: 'bravoTwo', displayName: 'Bravo Two', tier: 'core' }
]

describe('SavedCustomTeamsBar', () => {
  let teams: SavedTeam[]
  let calls: Array<{ method: string; url: string; body: unknown }>
  let onLoad: ReturnType<typeof vi.fn<(heroes: RaidTeamHero[]) => void>>

  beforeEach(() => {
    teams = [saved(1, 'Opening line')]
    calls = []
    onLoad = vi.fn<(heroes: RaidTeamHero[]) => void>()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const method = init?.method ?? 'GET'
        const body = init?.body ? JSON.parse(String(init.body)) : undefined
        if (method !== 'GET') calls.push({ method, url, body })
        if (method === 'DELETE') teams = []
        return new Response(JSON.stringify({ teams, ok: true }), {
          status: 200
        })
      })
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const renderBar = (heroes: RaidTeamHero[] = building) =>
    renderWithProviders(
      <SavedCustomTeamsBar
        customHeroes={heroes}
        onLoad={onLoad}
        heroMappings={mappings}
      />
    )

  it('loads a saved team, skipping heroes missing from the catalog', async () => {
    const user = userEvent.setup()
    renderBar()
    await user.click(
      await screen.findByRole('button', {
        name: /^Load Opening line · [12] hero/
      })
    )
    expect(onLoad).toHaveBeenCalledWith([
      { unitId: 'alphaOne', displayName: 'Alpha One', tier: 'core' }
    ])
    expect(screen.getByLabelText('Saved team name')).toHaveProperty(
      'value',
      'Opening line'
    )
  })

  it('restores unsaved work after loading a team with missing heroes', async () => {
    function Builder() {
      const [heroes, change] = useState(building)
      return (
        <>
          <output>{heroes.map((hero) => hero.unitId).join(',')}</output>
          <SavedCustomTeamsBar
            customHeroes={heroes}
            onLoad={change}
            heroMappings={mappings}
          />
        </>
      )
    }
    const user = userEvent.setup()
    renderWithProviders(<Builder />)
    await user.type(screen.getByLabelText('Saved team name'), 'Draft')
    await user.click(
      await screen.findByRole('button', {
        name: /^Load Opening line · [12] hero/
      })
    )
    expect(screen.getByText('alphaOne')).toBeTruthy()
    expect(screen.getByText(/1 hero unavailable/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Undo load' }))
    expect(screen.getByText('bravoTwo')).toBeTruthy()
    expect(screen.getByLabelText('Saved team name')).toHaveProperty(
      'value',
      'Draft'
    )
    expect(calls).toHaveLength(0)
  })

  it('explains the saved size limit without changing the builder', async () => {
    const user = userEvent.setup()
    renderBar(
      Array.from({ length: 16 }, (_, id) => ({
        unitId: 'hero' + id,
        displayName: 'Hero ' + id,
        tier: 'core'
      }))
    )
    await screen.findByRole('button', {
      name: /^Load Opening line · [12] hero/
    })
    await user.type(screen.getByLabelText('Saved team name'), 'Largest')
    expect(screen.getByText(/at most 15 heroes/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty(
      'disabled',
      true
    )
    expect(calls).toHaveLength(0)
  })

  it('keeps the line-up when the entire saved catalog has gone away', async () => {
    const user = userEvent.setup()
    teams[0]!.heroes = [{ unitId: 'retired', tier: 'core' }]
    renderBar()
    await user.click(
      await screen.findByRole('button', {
        name: /^Load Opening line · [12] hero/
      })
    )
    expect(onLoad).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toMatch(
      /no heroes available/i
    )
    expect(calls).toHaveLength(0)
  })

  it('saves the builder line-up under a new name', async () => {
    const user = userEvent.setup()
    renderBar()
    await screen.findByRole('button', {
      name: /^Load Opening line · [12] hero/
    })
    await user.type(screen.getByLabelText('Saved team name'), '  Late push ')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(await screen.findByText(/Saved “Late push”/)).toBeTruthy()
    expect(calls[0]).toMatchObject({
      method: 'POST',
      body: {
        name: 'Late push',
        heroes: [{ unitId: 'bravoTwo', tier: 'core' }]
      }
    })
  })

  it('updates the existing team when the name matches', async () => {
    const user = userEvent.setup()
    renderBar()
    await screen.findByRole('button', {
      name: /^Load Opening line · [12] hero/
    })
    await user.type(screen.getByLabelText('Saved team name'), 'opening LINE')
    await user.click(screen.getByRole('button', { name: 'Update' }))
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(await screen.findByText(/Updated “opening LINE”/)).toBeTruthy()
    expect(calls[0]).toMatchObject({
      method: 'PATCH',
      body: { id: teams[0]!.id, name: 'opening LINE' }
    })
  })

  it('cannot save an empty line-up', async () => {
    const user = userEvent.setup()
    renderBar([])
    await screen.findByRole('button', {
      name: /^Load Opening line · [12] hero/
    })
    await user.type(screen.getByLabelText('Saved team name'), 'Empty')
    expect(
      (screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement)
        .disabled
    ).toBe(true)
  })

  it('deletes only after confirmation', async () => {
    const user = userEvent.setup()
    renderBar()
    await user.click(
      await screen.findByRole('button', { name: 'Delete Opening line' })
    )
    expect(calls).toHaveLength(0)
    await user.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(calls).toHaveLength(1))
    expect(await screen.findByText(/Deleted “Opening line”/)).toBeTruthy()
    expect(calls[0]).toMatchObject({ method: 'DELETE' })
    expect(calls[0]!.url).toContain(`id=${saved(1, '').id}`)
  })
})
