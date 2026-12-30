import { createHash } from 'node:crypto'
import { guildRosterQuery } from '@/app/lib/data/guild-roster'
import { createComponentLogger } from '@/app/lib/logging'
const logger = createComponentLogger('lib.achievements.persist')
import type { TypedSupabaseClient } from '@tacticus/app-core/types'
import {
  evaluateAchievements,
  type AchievementEvaluationOptions
} from './evaluate'

// What this process last evaluated: the inputs, so that an unchanged member is
// skipped, and the keys already written, so that a changed one inserts only new
// ones. The age limit catches a lost row or a change the inputs do not show.
// Strict (desktop) refreshes always evaluate and write.
const REMEMBER_MS = 24 * 60 * 60 * 1000
interface Evaluated {
  at: number
  keys: Set<string>
  inputs?: string | undefined
}
const written = new Map<string, Evaluated>()

function remembered(userId: string) {
  const entry = written.get(userId)
  if (entry && Date.now() - entry.at < REMEMBER_MS) return entry
  written.delete(userId)
  return undefined
}

/** A digest per member of all they are evaluated from; empty when unreadable. */
async function readInputs(
  supabase: TypedSupabaseClient,
  guildCode: string,
  members: readonly { id: number }[]
): Promise<Map<number, string>> {
  const { data, error } = await supabase.rpc('get_achievement_inputs', {
    p_mapping_ids: members.map((member) => member.id)
  })
  if (error) {
    logger.warn(
      { error: error.message, guildCode },
      'Achievement inputs unavailable; evaluating every member'
    )
    return new Map()
  }
  const stored = new Map(data.map((row) => [row.mapping_id, row.inputs]))
  return new Map(
    members.flatMap((member) => {
      const inputs = stored.get(member.id)
      if (inputs === undefined) return []
      const digest = createHash('sha256')
      digest.update(JSON.stringify([member, inputs]))
      return [[member.id, digest.digest('base64')] as const]
    })
  )
}

interface PersistenceOptions extends AchievementEvaluationOptions {
  subjectUserId?: string
  signal?: AbortSignal
}

export async function evaluateAndPersistAchievements(
  supabase: TypedSupabaseClient,
  guildCode: string,
  options: PersistenceOptions = {}
): Promise<void> {
  const query = guildRosterQuery(
    supabase,
    guildCode,
    'id,user_id,player_id,display_name,guild_code,cluster_code,player_power,player_level,tacticus_api_key_encrypted,tacticus_share_url,discord_user_id,timezone,primary_boss,secondary_boss,primary_team,secondary_team,tertiary_team,is_app_admin'
  )
  if (options.subjectUserId) query.eq('user_id', options.subjectUserId)
  const { data: members, error: rosterError } = await query
  if (options.strict && rosterError)
    throw new Error('Achievement member read failed')

  if (!members || members.length === 0) return

  const registered = members.filter((m) => m.player_id && m.user_id)
  const inputs =
    options.strict || registered.length === 0
      ? undefined
      : await readInputs(supabase, guildCode, registered)

  let persisted = 0
  for (const member of members) {
    options.signal?.throwIfAborted()
    if (!member.player_id || !member.user_id) continue

    const current = inputs?.get(member.id)
    const known = options.strict ? undefined : remembered(member.user_id)
    if (current && known?.inputs === current) continue

    try {
      const unlocked = await evaluateAchievements(
        supabase,
        member.player_id,
        {
          mappingId: member.id,
          userId: member.user_id,
          playerId: member.player_id,
          displayName: member.display_name,
          guildCode: member.guild_code,
          clusterCode: member.cluster_code,
          playerPower: member.player_power,
          playerLevel: member.player_level,
          tacticusApiKeyEncrypted: member.tacticus_api_key_encrypted,
          tacticusShareUrl: member.tacticus_share_url,
          discordUserId: member.discord_user_id,
          timezone: member.timezone,
          primaryBoss: member.primary_boss,
          secondaryBoss: member.secondary_boss,
          primaryTeam: member.primary_team,
          secondaryTeam: member.secondary_team,
          tertiaryTeam: member.tertiary_team,
          isAppAdmin: member.is_app_admin
        },
        {
          includeVotlwAwards: options.includeVotlwAwards ?? false,
          // A failed activity read must not count as evaluated.
          strict: options.strict || current !== undefined
        }
      )
      const entry: Evaluated = known ?? { at: Date.now(), keys: new Set() }
      const fresh = unlocked.filter((a) => !entry.keys.has(a.achievement_key))
      if (fresh.length === 0) {
        entry.inputs = current
        written.set(member.user_id, entry)
        continue
      }
      options.signal?.throwIfAborted()

      const rows = fresh.map((a) => ({
        user_id: member.user_id,
        achievement_key: a.achievement_key,
        value: a.value ?? null
      }))

      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- player_achievements not in generated types until migration applied
      const { error } = (await (supabase.from as any)(
        'player_achievements'
      ).upsert(rows, {
        onConflict: 'user_id,achievement_key',
        ignoreDuplicates: true
      })) as { error: { code: string; message: string } | null }

      if (error) {
        if (options.strict) throw new Error('Achievement persistence failed')
        // 42P01: table not migrated yet.
        if (error.code === '42P01') return
        logger.warn(
          { error: error.message, player_id: member.player_id },
          'Achievement persist failed for player'
        )
      } else {
        persisted += rows.length
        for (const row of rows) entry.keys.add(row.achievement_key)
        entry.inputs = current
        written.set(member.user_id, entry)
      }
    } catch (error) {
      if (options.strict || options.signal?.aborted) throw error
      // Non-fatal per player; the next sync tries again.
      logger.warn(
        { err: error, player_id: member.player_id },
        'Achievement evaluation failed for player'
      )
    }
  }

  if (persisted > 0) {
    logger.info(
      { guildCode, persisted, memberCount: members.length },
      'Persisted guild achievements'
    )
  }
}
