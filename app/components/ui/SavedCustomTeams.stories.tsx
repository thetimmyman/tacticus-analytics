import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { SavedCustomTeamsBar } from '@/app/(dashboard)/guild-teams/components/SavedCustomTeamsBar'
import type { RaidTeamHero } from '@/app/lib/constants/guild-raid-teams'
import type { SavedTeam } from '@/app/lib/guild-teams/saved-teams'

/**
 * Visual qualification fixtures for a member's saved custom line-ups on the
 * Guild Meta Tracker. The route is replaced by an in-memory response, so every
 * name here is invented. Rendered at phone and desktop width in both themes.
 */

const meta: Meta = {
  title: 'Guild Teams/Saved custom teams',
  parameters: { layout: 'fullscreen' }
}

export default meta

type Story = StoryObj

const mappings = {
  alphaOne: { display_name: 'Alpha One' },
  bravoTwo: { display_name: 'Bravo Two' },
  charlieThree: { display_name: 'Charlie Three' }
}

const building: RaidTeamHero[] = [
  { unitId: 'alphaOne', displayName: 'Alpha One', tier: 'core' },
  { unitId: 'bravoTwo', displayName: 'Bravo Two', tier: 'secondary' }
]

const team = (n: number, name: string): SavedTeam => ({
  id: `00000000-0000-4000-8000-00000000000${n}`,
  name,
  heroes: [
    { unitId: 'alphaOne', tier: 'core' },
    { unitId: 'bravoTwo', tier: 'secondary' },
    { unitId: 'charlieThree', tier: 'tertiary' }
  ],
  updatedAt: '2026-03-04T18:12:00.000Z'
})

const populated: SavedTeam[] = [
  team(1, 'Opening line'),
  team(2, 'Second wave with a deliberately long saved team name'),
  team(3, 'Mop up')
]

type Body = SavedTeam[] | 'error' | 'pending'

function respond(body: Body): typeof fetch {
  return () => {
    if (body === 'pending') return new Promise<Response>(() => {})
    if (body === 'error') {
      return Promise.resolve(new Response('{}', { status: 500 }))
    }
    return Promise.resolve(
      new Response(JSON.stringify({ teams: body }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    )
  }
}

function Fixture({ body, heroes }: { body: Body; heroes: RaidTeamHero[] }) {
  const [client] = useState(() => {
    window.fetch = respond(body)
    return new QueryClient({ defaultOptions: { queries: { retry: false } } })
  })
  return (
    <QueryClientProvider client={client}>
      <div className="mx-auto max-w-3xl p-3 sm:p-6">
        <SavedCustomTeamsBar
          customHeroes={heroes}
          onLoad={() => {}}
          heroMappings={mappings}
        />
      </div>
    </QueryClientProvider>
  )
}

export const Populated: Story = {
  render: () => <Fixture body={populated} heroes={building} />
}

export const Empty: Story = {
  render: () => <Fixture body={[]} heroes={[]} />
}

export const Unavailable: Story = {
  render: () => <Fixture body="error" heroes={building} />
}

export const Loading: Story = {
  render: () => <Fixture body="pending" heroes={building} />
}
