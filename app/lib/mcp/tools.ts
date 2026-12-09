import { z } from 'zod'
import type { TypedSupabaseClient } from '@tacticus/app-core/types'
import { serviceDb } from '@/app/lib/db'
import { getLatestSeason } from '@/app/lib/data/get-latest-season'
import { CURRENT_USER_PLAYER_MAPPING } from '@/app/lib/player-mapping-relations'
import { isCurrentAppAdmin, type McpCaller } from './auth'
import { recordAdminRead } from './audit'

/** A tool failure the model should see (MCP `isError` result), not a protocol error. */
export class McpToolError extends Error {}

type Membership = {
  display_name: string
  guild_code: string | null
  role: string | null
}

export type ToolContext = {
  caller: McpCaller
  userAgent: string | null
}

type Scope = {
  /** Client that applies RLS as the caller, or service role for audited admin reads. */
  db: TypedSupabaseClient
  guild: string
  crossGuild: boolean
}

const seasonInput = z
  .string()
  .regex(/^\d{1,4}$/, 'Season is a number, e.g. "71"')
  .optional()
  .describe('Season number. Defaults to the latest season.')

const guildInput = z
  .string()
  .min(1)
  .max(64)
  .optional()
  .describe(
    'Guild code. Defaults to your own guild. Other guilds need app-admin access.'
  )

async function membership(caller: McpCaller): Promise<Membership | null> {
  const { data } = await caller.db
    .from(CURRENT_USER_PLAYER_MAPPING)
    .select('display_name, guild_code, role')
    .eq('user_id', caller.user.id)
    .eq('is_current', true)
    .maybeSingle()
  return (data as Membership | null) ?? null
}

/**
 * Own guild: the caller's RLS client. Any other guild: a fresh admin check
 * (fail closed), an audit row (fail closed), then service-role reads.
 */
async function resolveScope(
  ctx: ToolContext,
  tool: string,
  requestedGuild: string | undefined
): Promise<Scope> {
  const own = await membership(ctx.caller)
  const ownGuild = own?.guild_code ?? null
  const guild = requestedGuild ?? ownGuild
  if (!guild) {
    throw new McpToolError(
      'Your account is not linked to a guild yet. Finish onboarding on the website first.'
    )
  }
  if (guild === ownGuild) {
    return { db: ctx.caller.db, guild, crossGuild: false }
  }
  if (!(await isCurrentAppAdmin(ctx.caller.user.id))) {
    throw new McpToolError('You can only read your own guild.')
  }
  const logged = await recordAdminRead({
    userId: ctx.caller.user.id,
    clientId: ctx.caller.clientId,
    tool,
    guild,
    userAgent: ctx.userAgent
  })
  if (!logged) {
    throw new McpToolError('Admin read refused: the audit log is unavailable.')
  }
  return { db: serviceDb(), guild, crossGuild: true }
}

async function resolveSeason(season: string | undefined): Promise<string> {
  if (season) return season
  const latest = await getLatestSeason()
  if (!latest)
    throw new McpToolError('The latest season could not be determined.')
  return latest
}

function fail(message: string, error: unknown): never {
  void error
  throw new McpToolError(message)
}

type ToolDef<S extends z.ZodType> = {
  name: string
  title: string
  description: string
  input: S
  run: (args: z.infer<S>, ctx: ToolContext) => Promise<unknown>
}

function tool<S extends z.ZodType>(def: ToolDef<S>): ToolDef<z.ZodType> {
  return def as unknown as ToolDef<z.ZodType>
}

export const TOOLS: ReadonlyArray<ToolDef<z.ZodType>> = [
  tool({
    name: 'get_my_profile',
    title: 'My profile',
    description:
      'Your player name, guild and role, and whether you can read other guilds.',
    input: z.object({}).strict(),
    async run(_args, ctx) {
      const own = await membership(ctx.caller)
      return {
        display_name: own?.display_name ?? null,
        guild: own?.guild_code ?? null,
        role: own?.role ?? null,
        can_read_other_guilds: await isCurrentAppAdmin(ctx.caller.user.id)
      }
    }
  }),
  tool({
    name: 'list_guilds',
    title: 'List guilds',
    description: 'App admins only: every guild with its code and cluster.',
    input: z.object({}).strict(),
    async run(_args, ctx) {
      if (!(await isCurrentAppAdmin(ctx.caller.user.id))) {
        throw new McpToolError('Only app admins can list guilds.')
      }
      const logged = await recordAdminRead({
        userId: ctx.caller.user.id,
        clientId: ctx.caller.clientId,
        tool: 'list_guilds',
        guild: null,
        userAgent: ctx.userAgent
      })
      if (!logged) {
        throw new McpToolError(
          'Admin read refused: the audit log is unavailable.'
        )
      }
      const { data, error } = await serviceDb()
        .from('guild_config')
        .select('guild_code, display_name, cluster_code, enabled')
        .order('display_name', { ascending: true })
      if (error) fail('Could not load guilds.', error)
      return { guilds: data ?? [] }
    }
  }),
  tool({
    name: 'get_guild_raid_summary',
    title: 'Guild raid summary',
    description:
      'Guild raid totals for a season: damage, battles, biggest hit, boss kills, damage per hour.',
    input: z.object({ season: seasonInput, guild: guildInput }).strict(),
    async run(args, ctx) {
      const scope = await resolveScope(
        ctx,
        'get_guild_raid_summary',
        args.guild
      )
      const season = await resolveSeason(args.season)
      const { data, error } = await scope.db.rpc('get_guild_season_summary', {
        p_guild_code: scope.guild,
        p_season: season
      })
      if (error) fail('Could not load the raid summary.', error)
      const row = Array.isArray(data) && data[0] ? data[0] : null
      return { guild: scope.guild, season, summary: row }
    }
  }),
  tool({
    name: 'get_member_boss_performance',
    title: 'Member boss performance',
    description:
      'Per-member damage on each Legendary and Mythic boss for a season, compared with the guild and cluster averages. Optionally filter to one player name.',
    input: z
      .object({
        season: seasonInput,
        guild: guildInput,
        player: z
          .string()
          .min(1)
          .max(64)
          .optional()
          .describe('Player display name')
      })
      .strict(),
    async run(args, ctx) {
      const scope = await resolveScope(
        ctx,
        'get_member_boss_performance',
        args.guild
      )
      const season = await resolveSeason(args.season)
      const { data, error } = await scope.db.rpc(
        'get_player_boss_performance',
        {
          guild_code_param: scope.guild,
          season_param: season
        }
      )
      if (error) fail('Could not load boss performance.', error)
      const rows = (data ?? [])
        .filter((row) => !args.player || row.display_name === args.player)
        .map((row) => ({
          player: row.display_name,
          boss: row.boss_name,
          rarity: row.rarity,
          tier: row.tier,
          set: row.set_num,
          battles: row.battle_count,
          average_damage: row.player_avg,
          biggest_hit: row.biggest_hit,
          vs_guild_average: row.player_vs_guild_avg,
          vs_cluster_average: row.player_vs_cluster_avg,
          preference: row.boss_preference
        }))
      return { guild: scope.guild, season, rows: rows.slice(0, 500) }
    }
  }),
  tool({
    name: 'list_guild_war_results',
    title: 'Guild war results',
    description: 'Recent finished guild wars: opponent, result and score.',
    input: z
      .object({
        guild: guildInput,
        limit: z.number().int().min(1).max(50).optional().describe('Default 10')
      })
      .strict(),
    async run(args, ctx) {
      const scope = await resolveScope(
        ctx,
        'list_guild_war_results',
        args.guild
      )
      const { data, error } = await scope.db
        .from('guild_war_matches')
        .select(
          'opponent_guild_name, war_result, guild_score, opponent_score, war_start_date, war_end_date, war_season, battlefield_level'
        )
        .eq('guild_code', scope.guild)
        .not('war_result', 'is', null)
        .order('war_start_date', { ascending: false })
        .limit(args.limit ?? 10)
      if (error) fail('Could not load guild war results.', error)
      return { guild: scope.guild, wars: data ?? [] }
    }
  }),
  tool({
    name: 'list_meta_teams',
    title: 'Meta teams',
    description: 'The meta team definitions the site uses to classify rosters.',
    input: z.object({}).strict(),
    async run(_args, ctx) {
      const { data, error } = await ctx.caller.db
        .from('meta_teams')
        .select('team_name, description, is_meta, trigger_heroes, match_type')
        .order('sort_order', { ascending: true })
      if (error) fail('Could not load meta teams.', error)
      return { teams: data ?? [] }
    }
  })
]

export function findTool(name: string) {
  return TOOLS.find((t) => t.name === name)
}

export function listToolDescriptors() {
  return TOOLS.map((t) => ({
    name: t.name,
    title: t.title,
    description: t.description,
    inputSchema: z.toJSONSchema(t.input, { target: 'draft-2020-12' }),
    annotations: { readOnlyHint: true, openWorldHint: false }
  }))
}
