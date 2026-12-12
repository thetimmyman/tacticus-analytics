import { NextRequest, NextResponse } from 'next/server'
import { parseJsonBody } from '@/app/lib/api/parse-json-body'
import { getLatestSeason } from '@/app/lib/data/get-latest-season'
import { Errors } from '@/app/lib/errors/AppError'
import { getSeasonLineup } from '@/app/lib/loki/season-configs'
import { createComponentLogger } from '@/app/lib/logging'
import { withErrorHandler } from '@/app/lib/middleware/errorHandler'
import {
  CLAIM_COLUMNS,
  claimSlotsFromLineup,
  parseClaimBody,
  parseSeasonNumber,
  toClaims,
  type ClaimRow,
  type SeasonStartBoard
} from '@/app/lib/season-start/claims'
import { authorizeClaims } from '@/app/lib/season-start/claims-server'

const logger = createComponentLogger('api.guild-raid.season-start')

export const dynamic = 'force-dynamic'

const PRIVATE = { 'Cache-Control': 'private, no-store' }

async function resolveSeason(raw: string | null): Promise<number> {
  if (raw !== null) return parseSeasonNumber(raw)
  const latest = await getLatestSeason()
  if (!latest) throw Errors.unprocessable('The current season is not known')
  return parseSeasonNumber(latest)
}

function requireSlot(season: number, tier: number, set: number): void {
  const slots = claimSlotsFromLineup(getSeasonLineup(season))
  if (!slots.some((slot) => slot.tier === tier && slot.set === set)) {
    throw Errors.validation('That boss is not part of this season', {
      field: 'set'
    })
  }
}

/** The signed-in member's guild board for one season (default: the current one). */
export const GET = withErrorHandler(async (request: NextRequest) => {
  const gate = await authorizeClaims(request)
  if (gate.limited) return gate.limited
  const { actor } = gate

  const season = await resolveSeason(request.nextUrl.searchParams.get('season'))

  const [claimsResult, rosterResult] = await Promise.all([
    actor.supabase
      .from('season_start_claims')
      .select(CLAIM_COLUMNS)
      .eq('guild_code', actor.guildCode)
      .eq('season', season),
    actor.supabase
      .from('player_mapping')
      .select('player_id, display_name, user_id')
      .eq('guild_code', actor.guildCode)
      .eq('is_current', true)
      .order('display_name', { ascending: true })
  ])
  if (claimsResult.error || rosterResult.error) {
    logger.error(
      { error: claimsResult.error ?? rosterResult.error },
      'Season start board read failed'
    )
    throw Errors.internal('Failed to load the season start board')
  }

  const roster = rosterResult.data ?? []
  const names = new Map(roster.map((m) => [m.player_id, m.display_name]))
  const users = new Map(
    roster.flatMap((m) => (m.user_id ? [[m.player_id, m.user_id]] : []))
  )

  const board: SeasonStartBoard = {
    season,
    slots: claimSlotsFromLineup(getSeasonLineup(season)),
    claims: toClaims((claimsResult.data ?? []) as ClaimRow[], names, users),
    me: actor.playerId,
    canManage: actor.canManage,
    roster: actor.canManage
      ? roster.map((m) => ({ playerId: m.player_id, name: m.display_name }))
      : []
  }
  return NextResponse.json({ board }, { headers: PRIVATE })
})

/** Claims a boss for the signed-in member, or for another member (officers). */
export const POST = withErrorHandler(async (request: NextRequest) => {
  const gate = await authorizeClaims(request)
  if (gate.limited) return gate.limited
  const { actor } = gate

  const body = parseClaimBody(
    await parseJsonBody<unknown>(request, () =>
      Errors.validation('Invalid JSON body')
    )
  )
  const target = body.playerId ?? actor.playerId
  if (!target) {
    throw Errors.forbidden('Only guild members can claim a boss')
  }
  if (target !== actor.playerId) {
    if (!actor.canManage) {
      throw Errors.forbidden('Only officers can claim a boss for someone else')
    }
    const { data, error } = await actor.supabase
      .from('player_mapping')
      .select('player_id')
      .eq('guild_code', actor.guildCode)
      .eq('player_id', target)
      .eq('is_current', true)
      .limit(1)
      .maybeSingle()
    if (error) {
      logger.error({ error }, 'Claim target lookup failed')
      throw Errors.internal('Failed to claim the boss')
    }
    if (!data) throw Errors.notFound('Member')
  }
  requireSlot(body.season, body.tier, body.set)

  const { error } = await actor.supabase.from('season_start_claims').insert({
    guild_code: actor.guildCode,
    season: body.season,
    tier: body.tier,
    set_index: body.set,
    encounter_index: 0,
    player_id: target,
    claimed_by: actor.userId
  })
  if (error) {
    if (error.code === '23505') {
      const memberHasOne = `${error.message} ${error.details ?? ''}`.includes(
        'season_start_claims_player_key'
      )
      throw Errors.conflict(
        memberHasOne
          ? 'That member already holds a boss this season; release it first'
          : 'Someone else has already claimed that boss'
      )
    }
    if (error.code === '42501') {
      throw Errors.forbidden('You cannot claim that boss')
    }
    logger.error({ error }, 'Season start claim failed')
    throw Errors.internal('Failed to claim the boss')
  }

  return NextResponse.json({ ok: true }, { status: 201, headers: PRIVATE })
})

/** Releases the signed-in member's claim, or another member's (officers). */
export const DELETE = withErrorHandler(async (request: NextRequest) => {
  const gate = await authorizeClaims(request)
  if (gate.limited) return gate.limited
  const { actor } = gate

  const season = parseSeasonNumber(request.nextUrl.searchParams.get('season'))
  const target =
    request.nextUrl.searchParams.get('playerId')?.trim() || actor.playerId
  if (!target) throw Errors.forbidden('Only guild members hold a boss')
  if (target !== actor.playerId && !actor.canManage) {
    throw Errors.forbidden('Only officers can release a boss for someone else')
  }

  // A member can move to another boss while an officer reviews a release.
  // Older clients send neither field. A partial match must never be used.
  const tier = request.nextUrl.searchParams.get('tier')
  const set = request.nextUrl.searchParams.get('set')
  const scoped = tier !== null || set !== null
  if (scoped && (!/^[1-3]$/.test(tier ?? '') || !/^[0-4]$/.test(set ?? ''))) {
    throw Errors.validation('Choose an opening boss to release')
  }

  let removal = actor.supabase
    .from('season_start_claims')
    .delete()
    .eq('guild_code', actor.guildCode)
    .eq('season', season)
    .eq('player_id', target)
  if (scoped)
    removal = removal.eq('tier', Number(tier)).eq('set_index', Number(set))
  const { data, error } = await removal.select('tier').maybeSingle()
  if (error) {
    logger.error({ error }, 'Season start release failed')
    throw Errors.internal('Failed to release the boss')
  }
  if (!data && scoped)
    throw Errors.conflict('That claim has changed. Check the updated board.')
  if (!data) throw Errors.notFound('Claim')

  return NextResponse.json({ ok: true }, { headers: PRIVATE })
})
