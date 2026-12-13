import type { Database } from '@tacticus/app-core/types'
import { dbClient } from '@/app/lib/db/client'
import type { WarLineup } from '../_hooks/useWarLineups'
import { slotLimits, type LineupType } from './lineup-editor-model'

export type TeamOwner = { guildCode: string; userId: string }
export type TeamValues = Pick<
  WarLineup,
  'lineup_name' | 'heroes' | 'machine_of_war' | 'notes'
>
type Row = Database['public']['Tables']['war_player_lineups']['Row']
const columns =
  'id, user_id, guild_code, lineup_type, slot_number, lineup_name, heroes, machine_of_war, notes, created_at, updated_at'
export class LineupChanged extends Error {
  constructor() {
    super('The saved lineup changed.')
  }
}
function parse(row: Row): WarLineup {
  const side = row.lineup_type
  if (side !== 'defensive' && side !== 'offensive')
    throw new Error('Unknown lineup type')
  return { ...row, heroes: row.heroes ?? [], lineup_type: side }
}
export async function listTeams({ guildCode, userId }: TeamOwner) {
  const { data, error } = await dbClient()
    .from('war_player_lineups')
    .select(columns)
    .eq('guild_code', guildCode)
    .eq('user_id', userId)
    .order('slot_number')
  if (error || !data) throw new Error('Lineups unavailable')
  return data.map(parse)
}

function existing(owner: TeamOwner, row: WarLineup, values?: TeamValues) {
  if (owner.userId !== row.user_id || owner.guildCode !== row.guild_code)
    throw new LineupChanged()
  const table = dbClient().from('war_player_lineups')
  const write = values
    ? table.update({ ...values, updated_at: new Date().toISOString() })
    : table.delete()
  const target = write
    .eq('id', row.id)
    .eq('guild_code', owner.guildCode)
    .eq('user_id', owner.userId)
  return row.updated_at === null
    ? target.is('updated_at', null)
    : target.eq('updated_at', row.updated_at)
}

export async function saveTeam(
  owner: TeamOwner,
  side: LineupType,
  slot: number,
  values: TeamValues,
  base?: WarLineup
): Promise<WarLineup> {
  if (
    !Number.isInteger(slot) ||
    slot < 1 ||
    slot > slotLimits[side] ||
    values.heroes.length > 5 ||
    new Set(values.heroes).size !== values.heroes.length ||
    !values.lineup_name.trim()
  )
    throw new Error('Invalid lineup')
  if (base && (base.lineup_type !== side || base.slot_number !== slot))
    throw new LineupChanged()
  const write = base
    ? existing(owner, base, values)
    : dbClient()
        .from('war_player_lineups')
        .insert({
          ...values,
          user_id: owner.userId,
          guild_code: owner.guildCode,
          lineup_type: side,
          slot_number: slot
        })
  const { data, error } = await write.select(columns).maybeSingle()
  if (error?.code === '23505' || (!error && !data)) throw new LineupChanged()
  if (error || !data) throw new Error('Lineup save not confirmed')
  return parse(data)
}

export async function removeTeam(owner: TeamOwner, row: WarLineup) {
  const { data, error } = await existing(owner, row).select('id').maybeSingle()
  if (error) throw new Error('Lineup removal not confirmed')
  if (data?.id !== row.id) throw new LineupChanged()
}
