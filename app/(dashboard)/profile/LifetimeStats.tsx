'use client'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { getBossDisplayName } from '@/app/lib/resolvers/boss-identity'
import { Trophy } from 'lucide-react'
import { ProfileReport } from './ProfileReport'

interface LifetimeStatsData {
  linked?: boolean
  seasonsParticipated: number
  lordsFelled: number
  bestDamage: { damage: number; bossName: string | null } | null
  submissionCount: number
  guildWarsParticipated: number
}

const number = new Intl.NumberFormat('en-US')

export function LifetimeStats() {
  return (
    <ProfileReport<LifetimeStatsData>
      path="/api/player/lifetime-stats"
      label="lifetime activity"
    >
      {(data) => {
        if (data.linked === false)
          return (
            <p className="text-sm text-secondary-wh40k">
              No player is linked to this profile.
            </p>
          )
        const { bestDamage } = data
        if (
          !bestDamage &&
          !(
            data.submissionCount ||
            data.guildWarsParticipated ||
            data.seasonsParticipated ||
            data.lordsFelled
          )
        ) {
          return (
            <p className="text-sm text-secondary-wh40k">
              No raids or guild wars recorded for this player yet.
            </p>
          )
        }
        const totals = [
          { label: 'Raid seasons', count: data.seasonsParticipated },
          { label: 'Raid submissions', count: data.submissionCount },
          { label: 'Finishing hits', count: data.lordsFelled },
          { label: 'Guild wars', count: data.guildWarsParticipated }
        ]
        return (
          <div className="grid min-w-0 items-stretch gap-3 sm:grid-cols-[minmax(12rem,1fr)_minmax(0,1.25fr)]">
            <div className="flex min-w-0 flex-wrap items-center gap-3 rounded-xl border border-(--card-border) bg-(--surface-well) p-3">
              {bestDamage?.bossName && (
                <BossPortrait
                  bossName={bestDamage.bossName}
                  lazy={false}
                  size="medium"
                  className="size-14! shrink-0"
                />
              )}
              <div className="min-w-0 flex-1 basis-32">
                <h3 className="inline-flex items-center gap-1.5 font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
                  <Trophy className="size-3.5 text-accent-wh40k" aria-hidden />
                  Best raid hit
                </h3>
                <strong className="my-0.5 block font-mono text-2xl tabular-nums tracking-tight text-primary-wh40k wrap-anywhere">
                  {bestDamage ? number.format(bestDamage.damage) : '—'}
                </strong>
                <p className="text-sm text-secondary-wh40k wrap-anywhere">
                  {bestDamage
                    ? bestDamage.bossName
                      ? getBossDisplayName(bestDamage.bossName)
                      : 'Boss unavailable'
                    : 'No recorded damage'}
                </p>
              </div>
            </div>
            <dl className="grid min-w-0 grid-cols-2 content-evenly gap-x-3 gap-y-2">
              {totals.map((item) => (
                <div key={item.label}>
                  <dt className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-secondary-wh40k">
                    {item.label}
                  </dt>
                  <dd className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-primary-wh40k wrap-anywhere">
                    {number.format(item.count)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )
      }}
    </ProfileReport>
  )
}
