import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import SeasonStartBoardView from '@/app/(dashboard)/boss-assignments/season-start/SeasonStartBoardView'
import type { ClaimSlot, SeasonStartBoard } from '@/app/lib/season-start/claims'

/**
 * Visual qualification fixtures for the season start claim board. Every name
 * is invented. Rendered at phone and desktop width in both supported themes.
 */

const meta: Meta = {
  title: 'Boss Assignments/Season start board',
  parameters: { layout: 'padded' }
}

export default meta

type Story = StoryObj

const slots: ClaimSlot[] = [
  { tier: 1, set: 0, bossName: 'Sample Brood Lord' },
  { tier: 1, set: 1, bossName: 'Sample Gate Sentinel' },
  { tier: 1, set: 2, bossName: 'Sample Hive Tyrant With A Long Name' },
  { tier: 2, set: 0, bossName: 'Sample Plague Walker' },
  { tier: 2, set: 1, bossName: 'Sample Daemon Prince' },
  { tier: 3, set: 0, bossName: 'Sample Bio Colossus' },
  { tier: 3, set: 1, bossName: 'Sample Ancient Harvester' }
]

const roster = [
  { playerId: 'p-alpha', name: 'Alpha Sample' },
  { playerId: 'p-bravo', name: 'Bravo With A Very Long Display Name' },
  { playerId: 'p-charlie', name: 'Charlie Sample' },
  { playerId: 'p-delta', name: 'Delta Sample' }
]

const base: SeasonStartBoard = {
  season: 114,
  slots,
  claims: [
    {
      tier: 1,
      set: 1,
      playerId: 'p-bravo',
      playerName: 'Bravo With A Very Long Display Name',
      assigned: false
    },
    {
      tier: 2,
      set: 0,
      playerId: 'p-charlie',
      playerName: 'Charlie Sample',
      assigned: true
    },
    {
      tier: 3,
      set: 0,
      playerId: 'p-alpha',
      playerName: 'Alpha Sample',
      assigned: false
    }
  ],
  me: 'p-alpha',
  canManage: false,
  roster: []
}

function Interactive({ initial }: { initial: SeasonStartBoard }) {
  const [board, setBoard] = useState(initial)
  const name = (id: string) =>
    roster.find((m) => m.playerId === id)?.name ?? 'Sample member'
  return (
    <SeasonStartBoardView
      board={board}
      onClaim={(slot, playerId) => {
        const id = playerId ?? board.me ?? 'p-alpha'
        setBoard({
          ...board,
          claims: [
            ...board.claims,
            {
              tier: slot.tier,
              set: slot.set,
              playerId: id,
              playerName: name(id),
              assigned: playerId !== undefined
            }
          ]
        })
      }}
      onRelease={(playerId) => {
        const id = playerId ?? board.me
        setBoard({
          ...board,
          claims: board.claims.filter((c) => c.playerId !== id)
        })
      }}
      onRefresh={() => setBoard(initial)}
    />
  )
}

export const MemberHoldsOne: Story = {
  render: () => <Interactive initial={base} />
}

export const MemberNotPicked: Story = {
  render: () => (
    <Interactive
      initial={{
        ...base,
        claims: base.claims.filter((c) => c.playerId !== 'p-alpha')
      }}
    />
  )
}

export const OfficerView: Story = {
  render: () => <Interactive initial={{ ...base, canManage: true, roster }} />
}

export const LostRace: Story = {
  render: () => (
    <SeasonStartBoardView
      board={base}
      error="Someone else has already claimed that boss"
      onClaim={() => undefined}
      onRelease={() => undefined}
      onRefresh={() => undefined}
    />
  )
}

export const NoLineup: Story = {
  render: () => (
    <SeasonStartBoardView
      board={{ ...base, slots: [], claims: [] }}
      onClaim={() => undefined}
      onRelease={() => undefined}
    />
  )
}
