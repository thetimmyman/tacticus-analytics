import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import MyWarClient from '@/app/(dashboard)/wars/my-war/MyWarClient'
import type {
  MyAttack,
  MyAttackUnit,
  MyAttacksPage
} from '@/app/lib/war/my-attacks'

/**
 * Visual qualification fixtures for the personal war history. The route is
 * replaced by an in-memory response, so every value here is invented. Rendered
 * at phone and desktop width in both supported themes.
 */

const meta: Meta = {
  title: 'Wars/My War',
  parameters: { layout: 'fullscreen' }
}

export default meta

type Story = StoryObj

const unit = (id: string, hp?: number | null): MyAttackUnit => ({
  id,
  name: id,
  shortCode: id.slice(0, 2).toUpperCase(),
  startingHp: 100,
  remainingHp: hp
})

const attacks: MyAttack[] = [
  {
    id: 'sample-3',
    warId: 'sample-war-2',
    opponentGuildName: 'Sample Guild Two With A Deliberately Long Name',
    zoneType: 'sample_zone',
    time: '2026-03-04T18:12:00.000Z',
    outcome: 'win',
    score: 1240,
    attackerUnits: [
      unit('alphaOne', 40),
      unit('bravoTwo', 70),
      unit('deltaFour', null)
    ],
    defenderUnits: [unit('echoFive', null), unit('foxtrotSix', null)],
    defenderName: 'Sample Defender'
  },
  {
    id: 'sample-2',
    warId: 'sample-war-2',
    opponentGuildName: 'Sample Guild Two With A Deliberately Long Name',
    zoneType: 'sample_zone',
    time: '2026-03-04T09:40:00.000Z',
    outcome: 'loss',
    score: 310,
    attackerUnits: [
      unit('alphaOne', null),
      unit('bravoTwo', null),
      unit('charlieThree', null)
    ],
    defenderUnits: [],
    defenderName: null
  },
  {
    id: 'sample-1',
    warId: 'sample-war-1',
    opponentGuildName: null,
    zoneType: null,
    time: null,
    outcome: 'unknown',
    score: null,
    attackerUnits: [],
    defenderUnits: [],
    defenderName: null
  }
]

function respond(body: MyAttacksPage | 'error' | 'pending'): typeof fetch {
  return () => {
    if (body === 'pending') return new Promise<Response>(() => {})
    if (body === 'error') {
      return Promise.resolve(new Response('{}', { status: 500 }))
    }
    return Promise.resolve(
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      })
    )
  }
}

function Fixture({ body }: { body: MyAttacksPage | 'error' | 'pending' }) {
  const [client] = useState(() => {
    window.fetch = respond(body)
    return new QueryClient({ defaultOptions: { queries: { retry: false } } })
  })
  return (
    <QueryClientProvider client={client}>
      <MyWarClient />
    </QueryClientProvider>
  )
}

export const Populated: Story = {
  render: () => <Fixture body={{ linked: true, attacks, hasMore: true }} />
}

export const Empty: Story = {
  render: () => <Fixture body={{ linked: true, attacks: [], hasMore: false }} />
}

export const Unavailable: Story = {
  render: () => <Fixture body="error" />
}

export const NotLinked: Story = {
  render: () => (
    <Fixture body={{ linked: false, attacks: [], hasMore: false }} />
  )
}

export const Loading: Story = {
  render: () => <Fixture body="pending" />
}
