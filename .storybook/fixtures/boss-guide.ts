import type { MetaTeam } from '@/app/hooks/useMetaTeams'
import type { RequirementEntry } from '@/app/(dashboard)/boss-playbooks/components/min-requirements/requirements-shared'
import { library } from './boss-playbooks'
import { RANK_NAMES } from '@/app/lib/tacticus/ranks'

const units = ['Bellator', 'Calgar', 'Ragnar', 'Eldryon', 'Aethana', 'Abraxas']
export const guideTeams: MetaTeam[] = [
  'Melee',
  'Psychic',
  'Mechanically inclined with an unusually long name'
].map((name, index) => ({
  id: 'example-team-' + index,
  team_name: name,
  description: null,
  is_meta: true,
  sort_order: index,
  trigger_heroes: units.slice(index, index + 3),
  match_type: 'any'
}))
const levels = ['M2', 'M1', 'L5', 'L4', 'L3', 'L2', 'L1']
const maps = ['C1_15', 'C1_18', 'C1_23', 'C1_37', 'C1_45', 'C1_70']
function requirement(index: number, guild: boolean): RequirementEntry {
  const team = guideTeams[index]!
  return {
    id: 'example-' + index + '-' + String(guild),
    boss_id: 'magnus',
    difficulty: null,
    meta_team_id: team.id,
    team_name: team.team_name,
    overall_notes: guild
      ? 'Open with the marked squad and wait for the first movement.'
      : 'Try the same formation across both stages. Keep support units together.',
    is_verified: index === 0,
    updated_at: '2026-07-02T00:00:00Z',
    guild_code: guild ? 'EXAMPLE' : null,
    cluster_code: 'EXAMPLE',
    hero_requirements: units
      .slice(0, index === 0 ? 5 : 2)
      .map((hero_name, i) => {
        const rank = (guild ? 17 : 15) - i
        return {
          hero_name,
          min_rank: RANK_NAMES[rank]!,
          min_rank_index: rank,
          min_rarity: i < 3 ? 'Legendary' : 'Epic',
          min_stars: i < 3 ? 8 : 6,
          min_ability_active: 45 - i,
          min_ability_passive: i === 0 ? null : 42 - i,
          min_ability_mythic: null,
          notes:
            i === 0
              ? 'Prioritize the active ability before the next rank.'
              : null
        }
      })
  }
}
export function guideApi(mode: string) {
  const empty = mode === 'empty'
  const failed = new Set<string>()
  const shared = empty ? [] : [requirement(0, false), requirement(1, false)]
  const guild = empty ? [] : [requirement(0, true)]
  return async (url: URL, init?: RequestInit) => {
    const endpoint = url.pathname.split('/').at(-1) ?? ''
    const method = init?.method ?? 'GET'
    const key = endpoint + method
    if (url.pathname === '/api/features/stages')
      return Response.json({ boss_playbooks: 'beta' })
    if (url.pathname === '/api/playbooks/magnus') {
      if (mode === 'restricted')
        return Response.json({ error: 'Access required' }, { status: 403 })
      if (mode === 'report-retry' && !failed.has(key)) {
        failed.add(key)
        return Response.json({ error: 'Unavailable' }, { status: 503 })
      }
      return Response.json({
        success: true,
        data: {
          boss: library.bosses.find((boss) => boss.id === 'magnus'),
          lastUpdated: library.generatedAt
        }
      })
    }
    if (!url.pathname.startsWith('/api/playbooks/magnus/'))
      return Response.json({ error: 'Unknown example' }, { status: 404 })
    if (
      ((mode === 'retry' && method === 'GET') ||
        (mode === 'failed-save' && method === 'POST')) &&
      !failed.has(key)
    ) {
      failed.add(key)
      return Response.json({ error: 'Example request failed' }, { status: 503 })
    }
    if (method === 'POST' && endpoint === 'requirements' && mode !== 'member') {
      const input = JSON.parse(String(init?.body))
      const dest: RequirementEntry[] = input.guild_specific ? guild : shared
      const index = dest.findIndex(
        (entry) => entry.meta_team_id === input.meta_team_id
      )
      const next = {
        ...requirement(0, Boolean(input.guild_specific)),
        ...input,
        boss_id: 'magnus',
        id: index === -1 ? 'example-' + input.meta_team_id : dest[index]!.id
      }
      if (index === -1) dest.push(next)
      else dest[index] = next
      return Response.json({ success: true, requirement: next })
    }
    if (method !== 'GET')
      return Response.json({ error: 'Read only' }, { status: 405 })
    if (endpoint === 'requirements')
      return Response.json({
        requirements: shared,
        guild_requirements: guild,
        user_guild_code: 'EXAMPLE',
        shared_scope: 'cluster'
      })
    if (endpoint === 'maps')
      return Response.json({
        sections: empty
          ? []
          : ['Main Boards', 'Support Boards'].map((title, index) => ({
              key: 'group-' + index,
              title,
              subtitle: index === 0 ? 'Magnus the Red' : 'Abraxas · Thaumachus',
              boards: maps
                .slice(index === 0 ? 0 : 4, index === 0 ? 4 : 6)
                .map((name, i) => ({
                  board: 'GB_Example_' + index + '_0' + (i + 1),
                  path: null,
                  image_url:
                    index === 1 && i === 1
                      ? null
                      : '/images/game-assets/guild-war/boards/' + name + '.webp'
                }))
            }))
      })
    if (endpoint === 'teams') {
      const selected =
        url.searchParams.get('rarity_sets')?.split(',') ?? levels.slice(0, 2)
      return Response.json({
        available_rarity_sets: empty ? [] : levels,
        default_rarity_sets: empty ? [] : levels.slice(0, 2),
        rarity_teams: empty
          ? []
          : levels
              .filter((set) => selected.includes(set))
              .map((rarity_set) => ({
                rarity_set,
                teams: guideTeams.map((team, index) => {
                  const damage =
                    2034000 -
                    (index * 198000 + levels.indexOf(rarity_set) * 48000)
                  return {
                    team_hash: 'lineup-' + rarity_set + '-' + team.id,
                    team_composition: units
                      .slice(index % 2, 5 + (index % 2))
                      .join(', '),
                    meta_team: team.team_name,
                    meta_team_id: team.id,
                    rarity_set,
                    damage,
                    low: damage - 95000,
                    high: damage + 95000,
                    players: 136 - index * 58,
                    runs: 900 - index * 210,
                    standing: index === 0 ? 'best' : 'behind',
                    seasons: ['112']
                  }
                })
              }))
      })
    }
    return Response.json({ error: 'No example' }, { status: 404 })
  }
}
