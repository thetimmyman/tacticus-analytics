import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import MatchupGridClient from '@/app/(dashboard)/war-room/matchups/MatchupGridClient'
import type { MetaInsightsSnapshot } from '@/app/lib/war/meta-insights/meta-insights'

/**
 * Visual qualification fixtures for the matchup grid. The route is replaced by
 * an in-memory response, so every count here is invented. Rendered at phone and
 * desktop width in both supported themes.
 */

const meta: Meta = {
  title: 'War Room/Matchup Grid',
  parameters: { layout: 'fullscreen' }
}

export default meta

type Story = StoryObj

const types = [
  'Mech',
  'GSC',
  'CRIMJ',
  'Orks',
  'Terminators',
  'Psykers',
  'Tyranids',
  'Blood Angels',
  'Custodes'
]
const matchups: MetaInsightsSnapshot['matchups'] = {}
types.forEach((attack, a) => {
  const row: Record<string, [number, number]> = {}
  types.forEach((defence, d) => {
    // Leave a few pairs out, as the real snapshot omits thin ones.
    if ((a * 3 + d * 5) % 7 === 0 && a !== d) return
    const battles =
      (a * 7 + d * 3) % 5 === 1
        ? 70 + ((a + d) % 3) * 10
        : 120 + ((a * 37 + d * 53) % 9) * 90
    const rate = 0.45 + ((a * 5 + d * 11) % 10) * 0.05
    row[defence] = [Math.round(battles * rate), battles]
  })
  matchups[attack] = row
})

const snapshot: MetaInsightsSnapshot = {
  version: 2,
  generatedAt: '2026-11-30T12:00:00Z',
  seasons: [25, 26, 27],
  battles: 9000,
  attackMow: {},
  defenceMow: {},
  levelHolds: {},
  matchups
}

type Body = { snapshot: MetaInsightsSnapshot | null } | 'error' | 'pending'

function respond(body: Body): typeof fetch {
  return () => {
    if (body === 'pending') return new Promise<Response>(() => {})
    if (body === 'error')
      return Promise.resolve(new Response('{}', { status: 500 }))
    return Promise.resolve(
      new Response(JSON.stringify(body), {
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
      <div className="px-4 py-6">
        <MatchupGridClient />
      </div>
    </QueryClientProvider>
  )
}

export const Populated: Story = {
  render: () => <Fixture body={{ snapshot }} />
}
export const Empty: Story = {
  render: () => <Fixture body={{ snapshot: null }} />
}
export const Unavailable: Story = { render: () => <Fixture body="error" /> }
export const Loading: Story = { render: () => <Fixture body="pending" /> }
