import { withAdminGuards } from '@/app/api/admin/_lib/with-admin-guards'
import { NextRequest, NextResponse } from 'next/server'
import { serviceDb } from '@/app/lib/db'
import { createComponentLogger } from '@/app/lib/logging'
const logger = createComponentLogger('api.admin.users.search')
import { Errors } from '@/app/lib/errors/AppError'
import { extractDiscordIdentityClaims } from '@/app/lib/discord/identity-claims'
import { buildDiscordAvatarUrl } from '@/app/lib/discord/avatar'

const profileColumns = `
  id, user_id, player_id, username, display_name, guild_code, cluster_code, role,
  is_app_admin, is_current, discord_user_id, discord_username, avatar_url, created_at
`
const ranks = {
  leader: ['leader', 'Leader'],
  officer: ['officer', 'Officer'],
  member: ['member', 'Member'],
  demo: ['demo']
} as const

function pageNumber(
  value: string | null,
  fallback: number,
  min: number,
  max: number
) {
  const n = value ? Number(value) : NaN
  return Number.isSafeInteger(n) && n >= min ? Math.min(n, max) : fallback
}

function unavailable() {
  logger.error('Admin directory read failed')
  return Errors.internal('The user directory is unavailable')
}

export const GET = withAdminGuards(
  { guard: 'app-admin' },
  async (request: NextRequest, _context, { profile }) => {
    const searchParams = request.nextUrl.searchParams
    const query = searchParams.get('q')?.trim() || ''
    const guildCode = searchParams.get('guild_code')?.trim()
    const clusterCode = searchParams.get('cluster_code')?.trim()
    const role = searchParams.get('role')?.trim().toLowerCase()
    const hasAccount = searchParams.get('has_account')
    const isAdmin = searchParams.get('is_admin') === 'true'
    const limit = pageNumber(searchParams.get('limit'), 50, 1, 100)
    const offset = pageNumber(
      searchParams.get('offset'),
      0,
      0,
      Number.MAX_SAFE_INTEGER - limit
    )
    // Only literal search text can go into the PostgREST expression. Never
    // turn an unsupported or incomplete query into the entire directory.
    if (
      query &&
      (query.length < 2 ||
        query.length > 128 ||
        !/^[\p{L}\p{M}\p{N}_+@.' -]+$/u.test(query))
    ) {
      throw Errors.fromResponse(400, {
        error:
          'Enter at least two letters or numbers, a player ID or an email address.'
      })
    }
    const pattern = '%' + query.replaceAll('_', '\\_') + '%'
    const supabase = serviceDb()
    const profiles = () =>
      supabase
        .from('player_mapping')
        .select(profileColumns, { count: 'exact' })
        .eq('is_current', true)
    let queryBuilder = profiles()
    if (query) {
      queryBuilder = queryBuilder.or(
        `username.ilike.${pattern},display_name.ilike.${pattern},player_id.ilike.${pattern},guild_code.ilike.${pattern},discord_username.ilike.${pattern}`
      )
    }
    if (guildCode) queryBuilder = queryBuilder.eq('guild_code', guildCode)
    if (clusterCode) queryBuilder = queryBuilder.eq('cluster_code', clusterCode)
    if (role) {
      if (!Object.hasOwn(ranks, role))
        throw Errors.fromResponse(400, { error: 'Choose a guild role.' })
      queryBuilder = queryBuilder.in('role', ranks[role as keyof typeof ranks])
    }
    if (hasAccount === 'true')
      queryBuilder = queryBuilder.not('user_id', 'is', null)
    if (hasAccount === 'false') queryBuilder = queryBuilder.is('user_id', null)
    if (isAdmin) queryBuilder = queryBuilder.eq('is_app_admin', true)

    const { data, error, count } = await queryBuilder
      .order('display_name', { ascending: true })
      .order('id', { ascending: true })
      .range(offset, offset + limit - 1)
    if (error || !data || count == null) throw unavailable()

    let users = data
    let total = count
    let userIds = [
      ...new Set(users.flatMap((row) => (row.user_id ? [row.user_id] : [])))
    ]
    const emailMap = new Map<string, string>()
    // A miss inside a guild, rank or admin list must stay inside that list.
    // Only try email if there were no matching players on ANY page.
    const emailSearch = Boolean(
      query &&
      !total &&
      !guildCode &&
      !clusterCode &&
      !role &&
      !isAdmin &&
      hasAccount !== 'false'
    )
    if (emailSearch) {
      const addresses = await supabase
        .from('auth_user_emails')
        .select('user_id, email', { count: 'exact' })
        .not('user_id', 'is', null)
        .ilike('email', pattern)
        .order('email', { ascending: true })
        .order('user_id', { ascending: true })
        .range(offset, offset + limit - 1)
      if (addresses.error || !addresses.data || addresses.count == null)
        throw unavailable()
      total = addresses.count
      for (const row of addresses.data) {
        if (row.user_id && row.email) emailMap.set(row.user_id, row.email)
      }
      userIds = [...emailMap.keys()]
      if (userIds.length) {
        const linked = await profiles().in('user_id', userIds)
        if (linked.error || !linked.data) throw unavailable()
        users = linked.data
      }
    } else if (userIds.length) {
      const addresses = await supabase
        .from('auth_user_emails')
        .select('user_id, email')
        .in('user_id', userIds)
      if (addresses.error || !addresses.data) throw unavailable()
      for (const row of addresses.data)
        if (row.user_id && row.email) emailMap.set(row.user_id, row.email)
    }

    const alpha = new Set<string>()
    const beta = new Set<string>()
    const expired = new Map<string, string[]>()
    if (userIds.length) {
      const grants = await supabase
        .from('feature_access_grants')
        .select('user_id, access_level, expires_at')
        .in('user_id', userIds)
      if (grants.error || !grants.data) throw unavailable()
      for (const grant of grants.data) {
        if (grant.expires_at && Date.parse(grant.expires_at) <= Date.now()) {
          expired.set(grant.user_id, [
            ...(expired.get(grant.user_id) ?? []),
            grant.access_level
          ])
          continue
        }
        if (grant.access_level === 'alpha_tester') alpha.add(grant.user_id)
        if (grant.access_level === 'beta_tester') beta.add(grant.user_id)
      }
    }
    function access(id: string | null) {
      return {
        is_self: Boolean(id && id === profile.user_id),
        expired: id ? expired.get(id) : undefined,
        email: id ? (emailMap.get(id) ?? null) : null,
        is_alpha_tester: id ? alpha.has(id) : false,
        is_beta_tester: id ? beta.has(id) : false
      }
    }
    const results = users.map((row) => ({
      ...row,
      ...access(row.user_id),
      is_app_admin: row.is_app_admin === true,
      avatar_url: buildDiscordAvatarUrl(row.discord_user_id, row.avatar_url),
      source: 'player_mapping'
    }))
    const page = { total, hasMore: offset + limit < total }
    if (!emailSearch) return NextResponse.json({ users: results, ...page })

    // Retain the email page order and only resolve Discord claims for the
    // accounts without a current profile. An email hit can itself be an admin.
    const linked = new Map(results.map((row) => [row.user_id, row]))
    const matches = await Promise.all(
      userIds.map(async (id) => {
        const found = linked.get(id)
        if (found) return found
        const identity = await supabase.auth.admin.getUserById(id)
        if (identity.error) throw unavailable()
        const discord = identity.data.user
          ? extractDiscordIdentityClaims(identity.data.user)
          : null
        return {
          ...access(id),
          id: null,
          user_id: id,
          username: null,
          display_name: emailMap.get(id)?.split('@')[0] ?? 'Account',
          player_id: null,
          guild_code: null,
          cluster_code: null,
          role: null,
          is_app_admin: false,
          discord_user_id: discord?.discordUserId ?? null,
          discord_username: discord?.discordUsername ?? null,
          avatar_url: null,
          source: 'auth_only'
        }
      })
    )
    return NextResponse.json({ users: matches, matchedBy: 'email', ...page })
  }
)
