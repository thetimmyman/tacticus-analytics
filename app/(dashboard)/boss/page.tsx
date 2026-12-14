import dynamicImport from 'next/dynamic'
import { requireAuth } from '@/app/lib/auth'
import { db } from '@/app/lib/db'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import { getLatestSeason } from '@/app/lib/utils/season'
import { resolveEffectiveSeason } from '@/app/lib/season-date/precedence'
import { EmptyState, PageHeader } from '@tacticus/ui-kit'
import { createPageMetadata } from '@/app/lib/metadata'

export const metadata = createPageMetadata({
  title: 'Boss Performance',
  description:
    'Compare guild raid boss damage by season, rarity, level, and guild to find stronger raid strategies.',
  path: '/boss'
})

const BossPerformanceContainer = dynamicImport(
  () => import('@/app/components/boss-performance/BossPerformanceContainer'),
  {
    loading: () => (
      <>
        <PageHeader title="Boss performance" />
        <p role="status" className="text-sm text-secondary-wh40k">
          Loading boss performance…
        </p>
      </>
    )
  }
)

async function guildDetails(guild: string) {
  try {
    const client = await db()
    const { data, error } = await client
      .from('guild_config')
      .select('guild_code,guild_tag,display_name,cluster_code')
      .eq('guild_code', guild)
      .maybeSingle()
    return error ? null : data
  } catch {
    // A missing display label shouldn't keep a member from their own report.
    return null
  }
}

export default async function BossPerformancePage({
  searchParams
}: {
  searchParams: Promise<{ guild?: string; season?: string }>
}) {
  const { profile } = await requireAuth()
  const params = await searchParams
  const selectedGuild = params.guild || profile.guild_code || ''
  const [latestSeason, guild] = await Promise.all([
    getLatestSeason(),
    selectedGuild ? guildDetails(selectedGuild) : null
  ])
  const selectedSeason = resolveEffectiveSeason(params.season, latestSeason)
  if (!selectedGuild || !selectedSeason) {
    return (
      <>
        <PageHeader title="Boss performance" />
        {selectedGuild ? (
          <EmptyState title="Season data unavailable">
            We couldn’t load the latest season. Try again shortly.
          </EmptyState>
        ) : (
          <EmptyState title="Select a guild">
            Choose a guild to see its raid stages and damage.
          </EmptyState>
        )}
      </>
    )
  }

  const ownGuild = profile.guild_code === selectedGuild
  return (
    <BossPerformanceContainer
      selectedGuild={selectedGuild}
      selectedSeason={selectedSeason}
      guildLabel={
        guild || ownGuild
          ? formatGuildDisplayLabel(guild, selectedGuild)
          : 'Selected guild'
      }
      clusterCode={
        guild ? guild.cluster_code : ownGuild ? profile.cluster_code : null
      }
    />
  )
}
