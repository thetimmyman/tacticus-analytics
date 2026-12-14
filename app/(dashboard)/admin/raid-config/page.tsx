import { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { requireAuth } from '@/app/lib/auth'
import { getLatestSeason } from '@/app/lib/utils/season'
import {
  getSeasonProgressionConfig,
  getSeasonLoopPolicy
} from '@/app/lib/loki/season-configs'
import { resolveEffectiveSeason } from '@/app/lib/season-date/precedence'
import { RaidConfigPanel } from './RaidConfigPanel'

export const metadata: Metadata = {
  title: 'Guild Raid Progression Overrides | Admin',
  description: 'Manage guild-specific raid boss progression sequence overrides'
}

export default async function RaidConfigPage({
  searchParams
}: {
  searchParams: Promise<{ season?: string | string[] }>
}) {
  const { profile } = await requireAuth()

  if (!profile?.is_app_admin) {
    redirect('/home')
  }

  const raw = (await searchParams).season
  const requested = Array.isArray(raw) ? raw[0] : raw
  const season = resolveEffectiveSeason(
    requested,
    requested ? null : await getLatestSeason()
  )
  if (!season || !/^\d{1,6}$/.test(season) || Number(season) < 1) {
    return <RaidConfigPanel />
  }
  const number = Number(season)
  return <RaidConfigPanel season={number} {...seasonRule(number)} />
}

function seasonRule(number: number) {
  try {
    const baseline = getSeasonProgressionConfig(number)
    const assumed = baseline ? getSeasonLoopPolicy(number).defaulted : false
    return { baseline, assumed }
  } catch {
    return { invalidSeasonRule: true }
  }
}
