import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import MyTeamsPanel from '@/app/(dashboard)/war-room/MyTeamsPanel'
import { HeroCatalog } from '@/app/lib/catalogs/heroes'
import type { PersonalTeam } from '@/app/lib/war/personal-teams'

/**
 * Visual qualification fixtures for a member's own War Room teams and defence
 * line. The route is replaced by an in-memory response, so every name here is
 * invented. Rendered at phone and desktop width in both supported themes.
 */

const meta: Meta = {
  title: 'War Room/My teams',
  parameters: { layout: 'fullscreen' }
}

export default meta

type Story = StoryObj

const hero = (unitId: string, displayName: string) => ({
  unitId,
  displayName,
  faction: 'Sample Faction',
  traits: [],
  iconUrl: '',
  category: 'hero' as const,
  engineId: unitId
})

const catalog = new HeroCatalog([
  hero('alphaOne', 'Alpha One'),
  hero('bravoTwo', 'Bravo Two'),
  hero('charlieThree', 'Charlie Three'),
  hero('deltaFour', 'Delta Four'),
  hero('echoFive', 'Echo Five With A Long Name'),
  { ...hero('mowSix', 'Sample Machine'), category: 'mow' as const }
])

const team = (
  n: number,
  side: 'offense' | 'defense',
  name: string,
  heroes: PersonalTeam['heroes'],
  extra: Partial<PersonalTeam> = {}
): PersonalTeam => ({
  id: `00000000-0000-4000-8000-00000000000${n}`,
  side,
  name,
  priority: null,
  notes: null,
  heroes,
  linePosition: null,
  updatedAt: '2026-03-04T18:12:00.000Z',
  ...extra
})

const populated: PersonalTeam[] = [
  team(
    1,
    'defense',
    'Front wall',
    [
      { unitId: 'alphaOne', role: 'core' },
      { unitId: 'bravoTwo', role: 'core' },
      { unitId: 'mowSix', role: 'mow' }
    ],
    { linePosition: 1, priority: 1 }
  ),
  team(
    2,
    'defense',
    'Second wall with a deliberately long team name',
    [
      { unitId: 'charlieThree', role: 'core' },
      { unitId: 'echoFive', role: 'flex' }
    ],
    { linePosition: 2 }
  ),
  team(3, 'defense', 'Spare wall', [{ unitId: 'deltaFour', role: 'core' }]),
  team(
    4,
    'offense',
    'Opening strike',
    [
      { unitId: 'alphaOne', role: 'core' },
      { unitId: 'deltaFour', role: 'flex' }
    ],
    { priority: 2, notes: 'Lead with this when the zone is open.' }
  )
]

type Body = PersonalTeam[] | 'error' | 'pending'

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

function Fixture({ body }: { body: Body }) {
  const [client] = useState(() => {
    window.fetch = respond(body)
    return new QueryClient({ defaultOptions: { queries: { retry: false } } })
  })
  return (
    <QueryClientProvider client={client}>
      <div className="mx-auto max-w-3xl p-3 sm:p-6">
        <MyTeamsPanel
          catalog={catalog}
          getHeroById={() => undefined}
          rosterStatus="ready"
        />
      </div>
    </QueryClientProvider>
  )
}

export const Populated: Story = {
  render: () => <Fixture body={populated} />
}

export const Empty: Story = {
  render: () => <Fixture body={[]} />
}

export const Unavailable: Story = {
  render: () => <Fixture body="error" />
}

export const Loading: Story = {
  render: () => <Fixture body="pending" />
}
