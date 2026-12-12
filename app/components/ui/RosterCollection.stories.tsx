import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import RosterClient from '@/app/(dashboard)/roster/RosterClient'
import MemberRosterClient from '@/app/(dashboard)/roster/[playerId]/MemberRosterClient'
import type { RosterUnit } from '@/app/(dashboard)/roster/utils/roster-helpers'

// Existing unit artwork with invented player progress. No account or guild data.
const collection = [
  ['ultraCalgar', 'Calgar', 'Ultramarines', 'Imperial'],
  ['eldarJainZar', 'Jain Zar', 'Aeldari', 'Xenos'],
  ['adeptCelestine', 'Celestine', 'Sisterhood', 'Imperial'],
  ['blackAbaddon', 'Abaddon', 'BlackLegion', 'Chaos'],
  ['necroOverlord', 'Anuphet', 'Necrons', 'Xenos'],
  ['bloodDante', 'Dante', 'BloodAngels', 'Imperial'],
  ['ultraInceptorSgt', 'Bellator', 'Ultramarines', 'Imperial'],
  ['deathRotbone', 'Rotbone', 'DeathGuard', 'Chaos'],
  ['eldarMauganRa', 'Maugan Ra', 'Aeldari', 'Xenos'],
  ['ultraTitus', 'Titus', 'Ultramarines', 'Imperial'],
  ['adeptMorvenn', 'Morvenn Vahl', 'Sisterhood', 'Imperial'],
  ['eldarFarseer', 'Eldryon', 'Aeldari', 'Xenos'],
  ['astraYarrick', 'Commissar Yarrick', 'AstraMilitarum', 'Imperial'],
  ['deathTyphus', 'Typhus', 'DeathGuard', 'Chaos'],
  ['ultraTigurius', 'Varro Tigurius', 'Ultramarines', 'Imperial'],
  ['necroPlasmancer', 'Thutmose', 'Necrons', 'Xenos'],
  ['example-long', 'Example with a deliberately long name', 'Aeldari', 'Xenos']
] as const

const units: RosterUnit[] = collection.map(
  ([id, name, faction, grandAlliance], index) => ({
    id,
    name,
    faction,
    grandAlliance,
    rank: 19 - index,
    xpLevel: 55 - index * 2,
    xp: 0,
    progressionIndex: Math.max(1, 16 - index),
    shards: 112 - 6 * index,
    abilities:
      index === 1
        ? []
        : [
            { id: 'active', level: 47 - 2 * index },
            { id: 'passive', level: 38 - index }
          ]
  })
)

const manyUnits = Array.from({ length: 64 }, (_, index) => ({
  ...units[index % units.length]!,
  id: `example-${index + 1}`,
  name: `Example unit ${index + 1}`,
  rank: 12
}))

const meta: Meta = {
  title: 'UI/Roster collection',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/roster', query: { season: '112' } } }
  },
  beforeEach: ({ id }) => {
    const original = window.fetch
    window.fetch = async (input, init) => {
      const path = new URL(
        input instanceof Request ? input.url : String(input),
        location.origin
      ).pathname
      if (path === '/api/player/roster' || path === '/api/members/roster') {
        if (id.endsWith('--unavailable'))
          return Response.json(
            { error: 'Roster data is temporarily unavailable.' },
            { status: 503 }
          )
        return Response.json({
          playerName: 'Example Vanguard',
          powerLevel: 248000,
          guildCode: 'EXAMPLE',
          units: id.endsWith('--empty')
            ? []
            : id.endsWith('--multiple-pages')
              ? manyUnits
              : units
        })
      }
      if (path.startsWith('/api/'))
        return Response.json(
          { error: 'Unavailable in this example' },
          { status: 503 }
        )
      return original(input, init)
    }
    return () => {
      window.fetch = original
    }
  }
}
export default meta
type Story = StoryObj
const personalRoster = (hasKey = true) => (
  <ExampleShell role="member">
    <RosterClient
      hasApiKey={hasKey}
      playerName="Example Vanguard"
      guildCode="EXAMPLE"
    />
  </ExampleShell>
)
export const Personal: Story = { render: () => personalRoster() }
export const Member: Story = {
  render: () => (
    <ExampleShell role="officer">
      <MemberRosterClient playerId="example-roster-member" />
    </ExampleShell>
  )
}
export const Setup: Story = { render: () => personalRoster(false) }
export const Empty: Story = { render: () => personalRoster() }
export const Unavailable: Story = { render: () => personalRoster() }

export const MultiplePages: Story = { render: () => personalRoster() }
