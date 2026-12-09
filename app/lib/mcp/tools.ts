import 'server-only'

import { z } from 'zod'
import type { TypedSupabaseClient } from '@tacticus/app-core/types'
import { CURRENT_USER_PLAYER_MAPPING } from '@/app/lib/player-mapping-relations'
import { formatGuildDisplayLabel } from '@/app/lib/format/guild'
import {
  guildWarResults,
  latestGuildSeason,
  listGuilds,
  memberPerformance,
  memberTrends,
  metaTeams,
  McpQueryError,
  raidSummary
} from './queries'

/**
 * Tool catalogue. Every tool is read-only. `player` tools run on the caller's
 * token client and always use the caller's own guild; `admin` tools run on
 * the service client and are only reachable after a fresh app-admin check.
 */

export type McpToolTier = 'player' | 'admin'

export interface McpToolContext {
  userId: string
  /** RLS-scoped to the caller's token. */
  userClient: TypedSupabaseClient
  /** Service client; handed to admin tools only. */
  adminClient: () => TypedSupabaseClient
}

/** A user-facing tool failure (bad input, missing data), returned as `isError`. */
export class McpToolError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'McpToolError'
  }
}

interface McpToolDefinition<S extends z.ZodObject> {
  name: string
  title: string
  description: string
  tier: McpToolTier
  input: S
  run: (
    ctx: McpToolContext,
    args: z.infer<S>
  ) => Promise<Record<string, unknown>>
}

const season = z
  .number()
  .int()
  .min(1)
  .max(10_000)
  .describe(
    'Guild raid season number. Defaults to the latest season with data.'
  )
const guildCode = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/u)
  .describe('Guild code, as returned by admin_list_guilds.')
const memberFilter = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .describe('Case-insensitive member name filter; adds per-boss detail.')

async function callerGuild(ctx: McpToolContext) {
  const { data, error } = await ctx.userClient
    .from(CURRENT_USER_PLAYER_MAPPING)
    .select('guild_code')
    .eq('user_id', ctx.userId)
    .eq('is_current', true)
    .maybeSingle()
  if (error)
    throw new McpQueryError('Failed to load membership', { cause: error })
  if (!data?.guild_code) {
    throw new McpToolError('Your account is not linked to a guild yet.')
  }
  const { data: config } = await ctx.userClient
    .from('guild_config')
    .select('display_name, guild_tag, guild_code')
    .eq('guild_code', data.guild_code)
    .maybeSingle()
  return {
    guildCode: data.guild_code,
    guildLabel: formatGuildDisplayLabel(config ?? null, data.guild_code)
  }
}

async function resolveSeason(
  client: TypedSupabaseClient,
  code: string,
  requested: number | undefined
): Promise<number> {
  if (requested !== undefined) return requested
  const latest = await latestGuildSeason(client, code)
  if (latest === null)
    throw new McpToolError('No raid data found for this guild.')
  return latest
}

function define<S extends z.ZodObject>(tool: McpToolDefinition<S>) {
  return tool as unknown as McpToolDefinition<z.ZodObject>
}

export const MCP_TOOLS = [
  define({
    name: 'get_guild_raid_summary',
    title: 'Guild raid summary',
    description:
      'Your guild’s raid totals for one season: battles, total damage, active members and per-boss damage.',
    tier: 'player',
    input: z.strictObject({ season: season.optional() }),
    async run(ctx, args) {
      const guild = await callerGuild(ctx)
      const s = await resolveSeason(
        ctx.userClient,
        guild.guildCode,
        args.season
      )
      return {
        guild: guild.guildLabel,
        ...(await raidSummary(ctx.userClient, guild.guildCode, s))
      }
    }
  }),
  define({
    name: 'get_member_performance',
    title: 'Member performance',
    description:
      'Per-member raid performance in your guild for one season: battles, estimated damage, biggest hit and average versus the guild.',
    tier: 'player',
    input: z.strictObject({
      season: season.optional(),
      member: memberFilter.optional(),
      limit: z.number().int().min(1).max(60).default(30)
    }),
    async run(ctx, args) {
      const guild = await callerGuild(ctx)
      const s = await resolveSeason(
        ctx.userClient,
        guild.guildCode,
        args.season
      )
      return {
        guild: guild.guildLabel,
        ...(await memberPerformance(ctx.userClient, guild.guildCode, s, args))
      }
    }
  }),
  define({
    name: 'get_member_trends',
    title: 'Member damage trends',
    description:
      'Season-over-season raid damage per member in your guild, ending at the given or latest season.',
    tier: 'player',
    input: z.strictObject({
      season: season.optional(),
      seasons: z.number().int().min(2).max(6).default(3),
      limit: z.number().int().min(1).max(60).default(30)
    }),
    async run(ctx, args) {
      const guild = await callerGuild(ctx)
      const s = await resolveSeason(
        ctx.userClient,
        guild.guildCode,
        args.season
      )
      return {
        guild: guild.guildLabel,
        ...(await memberTrends(
          ctx.userClient,
          guild.guildCode,
          s,
          args.seasons,
          args.limit
        ))
      }
    }
  }),
  define({
    name: 'get_meta_teams',
    title: 'Meta teams',
    description: 'The curated meta team list with descriptions and key heroes.',
    tier: 'player',
    input: z.strictObject({}),
    async run(ctx) {
      return metaTeams(ctx.userClient)
    }
  }),
  define({
    name: 'get_guild_war_results',
    title: 'Guild war results',
    description:
      'Your guild’s recent guild war results with scores, opponent and a win/loss/draw tally.',
    tier: 'player',
    input: z.strictObject({
      season: season.optional(),
      limit: z.number().int().min(1).max(50).default(20)
    }),
    async run(ctx, args) {
      const guild = await callerGuild(ctx)
      return {
        guild: guild.guildLabel,
        ...(await guildWarResults(ctx.userClient, guild.guildCode, args))
      }
    }
  }),
  define({
    name: 'admin_list_guilds',
    title: 'Admin: list guilds',
    description: 'App admins only. Lists configured guilds with their codes.',
    tier: 'admin',
    input: z.strictObject({
      limit: z.number().int().min(1).max(500).default(200)
    }),
    async run(ctx, args) {
      return listGuilds(ctx.adminClient(), args.limit)
    }
  }),
  define({
    name: 'admin_get_guild_raid_summary',
    title: 'Admin: guild raid summary',
    description: 'App admins only. Raid summary for any guild and season.',
    tier: 'admin',
    input: z.strictObject({ guild_code: guildCode, season: season.optional() }),
    async run(ctx, args) {
      const client = ctx.adminClient()
      const s = await resolveSeason(client, args.guild_code, args.season)
      return raidSummary(client, args.guild_code, s)
    }
  }),
  define({
    name: 'admin_get_member_performance',
    title: 'Admin: member performance',
    description:
      'App admins only. Member performance for any guild and season.',
    tier: 'admin',
    input: z.strictObject({
      guild_code: guildCode,
      season: season.optional(),
      member: memberFilter.optional(),
      limit: z.number().int().min(1).max(60).default(30)
    }),
    async run(ctx, args) {
      const client = ctx.adminClient()
      const s = await resolveSeason(client, args.guild_code, args.season)
      return memberPerformance(client, args.guild_code, s, args)
    }
  }),
  define({
    name: 'admin_get_guild_war_results',
    title: 'Admin: guild war results',
    description: 'App admins only. Guild war results for any guild.',
    tier: 'admin',
    input: z.strictObject({
      guild_code: guildCode,
      season: season.optional(),
      limit: z.number().int().min(1).max(50).default(20)
    }),
    async run(ctx, args) {
      return guildWarResults(ctx.adminClient(), args.guild_code, args)
    }
  })
] as const

export type McpTool = (typeof MCP_TOOLS)[number]

export function findTool(name: unknown): McpTool | undefined {
  return typeof name === 'string'
    ? MCP_TOOLS.find((tool) => tool.name === name)
    : undefined
}

/** MCP `tools/list` entry. Every tool is annotated read-only and non-destructive. */
export function describeTool(tool: McpTool) {
  const { $schema: _schema, ...inputSchema } = z.toJSONSchema(tool.input, {
    io: 'input'
  }) as Record<string, unknown>
  return {
    name: tool.name,
    title: tool.title,
    description: tool.description,
    inputSchema,
    annotations: {
      title: tool.title,
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false
    }
  }
}
