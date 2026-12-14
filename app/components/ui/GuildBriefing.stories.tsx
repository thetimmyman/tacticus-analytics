import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { officerExample } from '../../../.storybook/fixtures/officer-review'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'
import type { SeasonForecastEnvelope } from '@/app/lib/season-forecast/forecast-service'
import type { SeasonOutlookProjection } from '@/app/lib/season-forecast/season-outlook-reduce'
import { RadixTooltipProvider } from '@tacticus/ui-kit/radix-tooltip'
import type { NewsItem } from '@/app/lib/briefing/announcement'
import { mergeLapProjection } from '@/app/lib/season-forecast/lap-projection-display'
import SeasonOutlookCard from '@/app/components/briefing/SeasonOutlookCard'
import SeasonFeasibilityCard from '@/app/components/token-usage/SeasonFeasibilityCard'
import { LapProjectionOverlay } from '@/app/components/ui/LapProjectionOverlay'
import { ToastProvider } from '@/app/providers/ToastProvider'
import {
  CornerDockProvider,
  HostedStatusScope
} from '@/app/providers/CornerDockContext'
import MonitorTelemetryStrip from '@/app/(dashboard)/_components/MonitorTelemetryStrip'
import { SyncStatusPanel } from './SyncStatusPanel'
import BriefingPage from '@/app/components/briefing/BriefingPage'

const meta: Meta = {
  title: 'UI/Guild briefing',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/home', query: { season: '112' } } }
  },
  beforeEach: ({ id }) => {
    const original = window.fetch
    const bulletin = id.endsWith('--bulletins')
    const waiting = id.endsWith('--save-a-token')
    const closing = id.endsWith('--last-hit-point')
    const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
    if (bulletin)
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (value: string) => {
            if (value !== 'EXAMPLE-REWARD')
              throw new Error('Clipboard unavailable')
            performance.mark('briefing-example:copied')
          }
        }
      })
    window.fetch = async (input, init) => {
      const url = new URL(
        input instanceof Request ? input.url : String(input),
        window.location.origin
      )
      const path = url.pathname
      if (path.startsWith('/api/officer/'))
        return officerExample(
          url,
          init?.method ?? (input instanceof Request ? input.method : 'GET'),
          id
        )
      if (path === '/api/user/token-alerts')
        return Response.json(
          bulletin
            ? {
                available: true,
                linked: true,
                dmBlocked: false,
                prefs: {
                  alert_on_full: false,
                  alert_before_full: false,
                  alert_before_full_minutes: 120,
                  alert_on_token_gained: false
                }
              }
            : { available: false }
        )
      if (path === '/api/health/status')
        return Response.json({ state: 'green', summary: 'Last sync 2m ago' })
      if (path === '/api/health/telemetry')
        return Response.json({
          api_calls_24h: 220,
          errors_24h: 0,
          last_poll_at: '2026-10-16T13:28:06Z'
        })
      if (path === '/api/sync/freshness')
        return Response.json({
          guildCode: 'EXAMPLE',
          feeds: [{ key: 'raid', cadenceSeconds: 3600, ageSeconds: 120 }]
        })
      if (path === '/api/player-api-key/sync')
        return Response.json({
          tokenInfo: {
            tokensAvailable: waiting ? 1 : 2,
            nextTokenSeconds: 7320,
            arenaTokens: 12,
            nextArenaTokenSeconds: 1380,
            onslaughtTokens: 3,
            salvageTokens: 1,
            nextSalvageTokenSeconds: 3600,
            bombsAvailable: closing ? 1 : 0,
            nextBombSeconds: closing ? 0 : 16200
          }
        })
      if (path === '/api/briefing/seen') return Response.json({ ok: true })
      if (path.startsWith('/api/'))
        return Response.json(
          { error: 'Unavailable in this example' },
          { status: 503 }
        )
      return original(input, init)
    }
    return () => {
      window.fetch = original
      if (bulletin) {
        if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard)
        else Reflect.deleteProperty(navigator, 'clipboard')
        performance.clearMarks('briefing-example:copied')
      }
    }
  },
  decorators: [
    (Story) => (
      <RadixTooltipProvider>
        <Story />
      </RadixTooltipProvider>
    )
  ]
}

export default meta
type Story = StoryObj

const forecast: SeasonForecastEnvelope = {
  season: {
    number: 112,
    starts_at: '2026-01-01T00:00:00Z',
    ends_at: '2026-01-15T00:00:00Z',
    seconds_remaining: 224400
  },
  tokens: {
    available_now: 20,
    yet_to_regen: 60,
    capacity: 80,
    cap_bound_players: 1,
    estimated_cap_waste: 2
  },
  bombs: { available_now: 5, yet_to_regen: 10, capacity: 15 },
  lap_projection: {
    current_lap: 3,
    tokens_into_current_lap: 15,
    projected_lap_cost: 40,
    projected_finish_lap: 4,
    projected_finish_pct: 0.5,
    basis: 'last_n_laps',
    confidence: 'medium',
    n: 3
  },
  per_player: []
}

const outlook: SeasonOutlookProjection = {
  guildCode: 'EXAMPLE',
  season: 112,
  generatedAt: '2026-01-12T09:40:00Z',
  memberCount: 20,
  seasonMaxTokensPerPlayer: 20,
  projectedForwardSpend: 78,
  confidence: 'medium',
  secondsRemaining: 224400,
  tokensUsed: 320,
  tokensRemaining: 80,
  seasonBudget: 400,
  projectedWaste: 2,
  playersAtCapRisk: 1,
  finish: {
    stageCode: 'L5',
    loopIndex: 4,
    bossName: 'Mortarion',
    pctIntoFinalStage: 0.4,
    bossesDefeatedForward: 5
  }
}

type DailyScene =
  'daily' | 'hosted' | 'wait' | 'last' | 'primes' | 'history' | 'both'
function DailyExample({ scene }: { scene: DailyScene }) {
  const hosted = scene !== 'daily'
  const waiting = scene === 'wait'
  const better = waiting || scene === 'both'
  const closing = scene === 'last'
  const primes = scene === 'primes'
  const hp = closing ? 1 : 6100000
  const raidTokens = waiting ? 1 : 2
  return (
    <ToastProvider>
      <CornerDockProvider>
        <ExampleShell
          role="officer"
          afterMain={hosted ? <MonitorTelemetryStrip /> : null}
        >
          <BriefingPage
            profile={{
              role: 'officer',
              guild_code: 'EXAMPLE',
              display_name: 'Example Vanguard',
              player_id: 'example-member'
            }}
            guildName="Example Alliance"
            seasonNumber="112"
            canSeeOfficerView
            hasPlayerApiKey
            currentBoss={{
              name: 'Magnus',
              displayName: hosted ? 'L4 Magnus' : 'Magnus',
              rarity: 'Legendary',
              levelCode: 'L4',
              loop: 4,
              maxHp: 10000000,
              remainingHp: hp,
              hpPercentage: hp / 100000,
              formattedMaxHp: '10M',
              formattedRemainingHp: closing ? '1' : '6.1M',
              encounterId: 0
            }}
            standing={{ guildRank: 28, playerRank: 4 }}
            forecast={forecast}
            seasonOutlook={outlook}
            nextMoveSignals={{
              mainWarded: primes,
              bombRangeEncounterIds: closing ? [0] : []
            }}
            nextMoveEconomy={{
              currentBossValue: scene === 'history' ? null : 428000,
              alternatives: [
                {
                  name: 'Mortarion',
                  displayName: 'Mortarion',
                  levelCode: 'L5',
                  encounterId: 0,
                  value: better ? 642000 : 350000,
                  etaSeconds: better ? 4100 : 14000,
                  etaSource: waiting ? 'estimate' : 'history'
                }
              ]
            }}
            sinceLastVisit={{
              isFirstVisit: false,
              snapshotAtIso: '2026-01-12T09:40:00Z',
              deltas: [
                {
                  kind: 'raid_advanced',
                  label: 'Your guild reached Magnus',
                  href: '/boss?season=112'
                }
              ]
            }}
            primeTargets={
              primes
                ? [
                    {
                      name: 'Actus',
                      displayName: 'L4 Actus',
                      levelCode: 'L4',
                      encounterId: 1,
                      hpPercentage: 25.01,
                      remainingHp: 2501,
                      behaviour: 'threshold',
                      thresholdHpPct: 25
                    }
                  ]
                : []
            }
            tokenData={{
              guildRaid: { current: raidTokens, max: 3, nextInSeconds: 7320 },
              bombs: {
                current: closing ? 1 : 0,
                max: 1,
                nextInSeconds: closing ? 0 : 16200
              }
            }}
            bossPerformance={
              better || scene === 'history' || primes || closing
                ? undefined
                : {
                    overallVsGuildPct: 8,
                    strongestAlternate: 'Mortarion',
                    rows: [
                      {
                        bossName: 'Magnus',
                        encounterId: 0,
                        guildAvg: 358000,
                        yourTarget: 400000,
                        targetSource: 'playbook',
                        yourAvg: 428000,
                        vsTargetPct: 7,
                        vsGuildPct: 19.55,
                        battleCount: 11,
                        isCurrentTarget: true
                      },
                      {
                        bossName: 'Mortarion',
                        encounterId: 0,
                        guildAvg: 337000,
                        yourTarget: 337000,
                        targetSource: 'guild',
                        yourAvg: 350000,
                        vsTargetPct: 3.86,
                        vsGuildPct: 3.86,
                        battleCount: 9,
                        isCurrentTarget: false
                      },
                      {
                        bossName: 'Ghazghkull',
                        encounterId: 0,
                        guildAvg: 410000,
                        yourTarget: 420000,
                        targetSource: 'coaching',
                        yourAvg: 398000,
                        vsTargetPct: -5.24,
                        vsGuildPct: -2.93,
                        battleCount: 6,
                        isCurrentTarget: false
                      }
                    ]
                  }
            }
          />
        </ExampleShell>
        {hosted && (
          <>
            <HostedStatusScope />
            <SyncStatusPanel />
          </>
        )}
      </CornerDockProvider>
    </ToastProvider>
  )
}
export const Daily: Story = { render: () => <DailyExample scene="daily" /> }
export const Hosted: Story = { render: () => <DailyExample scene="hosted" /> }
export const SaveAToken: Story = { render: () => <DailyExample scene="wait" /> }
export const SpendAndRefill: Story = {
  render: () => <DailyExample scene="both" />
}
export const LastHitPoint: Story = {
  render: () => <DailyExample scene="last" />
}
export const PrimeStop: Story = {
  render: () => <DailyExample scene="primes" />
}
export const MissingHistory: Story = {
  render: () => <DailyExample scene="history" />
}
export const FirstVisit: Story = {
  render: () => (
    <ExampleShell role="member">
      <BriefingPage
        profile={{
          role: 'member',
          guild_code: 'EXAMPLE',
          display_name: 'Example member with a very long name'
        }}
        guildName="Example guild with a long display name"
        seasonNumber="112"
        forecast={null}
      />
    </ExampleShell>
  )
}

export const Officer: Story = {
  ...Daily,
  parameters: {
    nextjs: {
      navigation: {
        pathname: '/home',
        query: { season: '112', view: 'officer' }
      }
    }
  }
}
export const OfficerForbidden: Story = { ...Officer }
export const OfficerUnavailable: Story = { ...Officer }

const notices: NewsItem[] = [
  {
    id: 'preview-event',
    type: 'event',
    title: 'Guild raid weekend',
    description: 'Review your team before the next reset.',
    href: '/boss-playbooks'
  },
  {
    id: 'preview-code',
    type: 'promo',
    title: 'Season reward',
    description: 'Use this code in the game store.',
    href: 'https://example.com/reward',
    external: true,
    promoCode: 'EXAMPLE-REWARD'
  },
  {
    id: 'preview-manual',
    type: 'promo',
    title: 'Member reward',
    description: 'Copy this code before it expires.',
    promoCode: 'A-LONG-SAMPLE-FOR-A-SMALL-SCREEN'
  },
  {
    id: 'preview-news',
    type: 'news',
    title: 'New season reports',
    description:
      'Compare scores from your last two seasons by guild, stage and encounter. Check individual attacks, track which teams took part and open a member’s report to compare their latest attempts. Select a different season to return to an earlier result. If you are checking a specific encounter, choose its stage before comparing teams. You can also open a single player’s report to check their participation.'
  },
  ...Array.from({ length: 6 }, (_, i) => ({
    id: 'update-' + i,
    type: 'announcement' as const,
    title: 'Weekly update ' + (i + 1),
    description: 'Check the schedule before raid day.'
  }))
]
function BulletinExample({ items }: { items: NewsItem[] }) {
  return (
    <ExampleShell role="member">
      <BriefingPage
        profile={{
          role: 'member',
          guild_code: 'EXAMPLE',
          display_name: 'Example member'
        }}
        guildName="Example Alliance"
        seasonNumber="112"
        forecast={null}
        newsItems={items}
      />
    </ExampleShell>
  )
}
export const Bulletins: Story = {
  render: () => <BulletinExample items={notices} />
}
export const OneBulletin: Story = {
  render: () => <BulletinExample items={notices.slice(0, 1)} />
}

function ProjectionExample({
  envelope = forecast,
  sim = outlook,
  officer = true
}: {
  envelope?: SeasonForecastEnvelope | null
  sim?: SeasonOutlookProjection | null
  officer?: boolean
}) {
  const lap = mergeLapProjection(envelope?.lap_projection ?? null, sim)
  return (
    <ExampleShell role={officer ? 'officer' : 'member'}>
      <div className="space-y-(--kit-gap)">
        <h1 className="text-xl font-semibold text-primary-wh40k">
          Season forecast views
        </h1>
        <div className="max-w-lg">
          <SeasonOutlookCard
            forecast={envelope}
            outlook={sim}
            isOfficer={officer}
            guildCode="EXAMPLE"
          />
        </div>
        {envelope && officer && (
          <>
            <SeasonFeasibilityCard
              forecast={{ ...envelope, lap_projection: lap ?? undefined }}
              outlook={sim}
            />
            {lap && envelope.season.seconds_remaining > 0 && (
              <LapProjectionOverlay
                lapProjection={lap}
                tokens={envelope.tokens}
              />
            )}
          </>
        )}
      </div>
    </ExampleShell>
  )
}
export const SameLap: Story = {
  render: () => (
    <ProjectionExample
      sim={{
        ...outlook,
        finish: { ...outlook.finish!, loopIndex: 3, pctIntoFinalStage: 0.999 },
        budget: {
          projectedSpendTokens: 78,
          targetBudgetTokens: 72,
          projectedSpendVsBudgetTokens: 6,
          stagesWithTargets: 2
        }
      }}
    />
  )
}
export const DistantLap: Story = {
  render: () => (
    <ProjectionExample
      sim={{
        ...outlook,
        finish: {
          ...outlook.finish!,
          bossName: 'Ghazghkull Thraka',
          loopIndex: 12,
          pctIntoFinalStage: 0.003
        }
      }}
    />
  )
}
export const Overtaken: Story = {
  render: () => (
    <ProjectionExample
      envelope={{
        ...forecast,
        lap_projection: { ...forecast.lap_projection!, current_lap: 5 }
      }}
    />
  )
}
export const NoSimulation: Story = {
  render: () => (
    <ProjectionExample
      sim={null}
      envelope={{
        ...forecast,
        lap_projection: { ...forecast.lap_projection!, projected_finish_lap: 2 }
      }}
    />
  )
}
export const FirstLap: Story = {
  render: () => (
    <ProjectionExample
      sim={{ ...outlook, finish: null, playersAtCapRisk: 0 }}
      envelope={{ ...forecast, lap_projection: undefined }}
      officer={false}
    />
  )
}
export const NoEnvelope: Story = {
  render: () => <ProjectionExample envelope={null} officer={false} />
}
export const ForecastClosed: Story = {
  render: () => (
    <ProjectionExample
      envelope={{
        ...forecast,
        season: { ...forecast.season, seconds_remaining: 0 }
      }}
    />
  )
}
export const ForecastUnavailable: Story = {
  render: () => <ProjectionExample envelope={null} sim={null} />
}
