import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import { BossEasterEgg } from './BossEasterEgg'
import { BossPerformanceHeading } from '../boss-performance/BossPerformanceHeader'
import { BossEasterEggProvider, BossEasterEggToggle } from '../seasonal'
import { PageHeader, Panel } from '@tacticus/ui-kit'
import { bossEasterEggConfigs } from '@/app/lib/config/boss-easter-eggs'
import { BossEasterEggInterventionMessage } from './BossEasterEggInterventionMessage'

const meta: Meta = {
  title: 'UI/Boss messages',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/boss', query: { season: '112' } } }
  }
}
export default meta
type Story = StoryObj<typeof meta>

function Example({ long = false }: { long?: boolean }) {
  const config = Object.values(bossEasterEggConfigs)
    .flatMap((c) => c.interventions.map((item) => ({ config: c, item })))
    .sort((a, b) => b.item.message.length - a.item.message.length)[0]
  return (
    <ExampleShell role="member">
      <BossEasterEggProvider>
        <div className="space-y-(--kit-gap)">
          <PageHeader title="Boss Performance" />
          <BossEasterEgg bossName="Belisarius Cawl">
            <BossPerformanceHeading
              bossName="Belisarius Cawl"
              level="L3"
              bossSlug="BelisariusRW"
              averageDamage={54210}
            />
            <Panel title="Guild damage">
              <p className="text-sm text-secondary-wh40k">
                Season 112 · 16 attacks
              </p>
            </Panel>
          </BossEasterEgg>
          <BossEasterEggToggle />
        </div>
        {long && config && (
          <BossEasterEggInterventionMessage
            config={config.config}
            currentIntervention={config.item}
            effect={config.config.visualEffects[0]}
          />
        )}
      </BossEasterEggProvider>
    </ExampleShell>
  )
}
export const Report: Story = { render: () => <Example /> }
export const LongMessage: Story = { render: () => <Example long /> }
