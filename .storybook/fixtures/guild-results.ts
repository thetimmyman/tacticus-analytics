import { exampleTeam } from './officer-review'

const fights = [
  ['Magnus', 0, 8],
  ['Abraxas', 1, 4],
  ['Thaumachus', 2, 3],
  ['Ghazghkull', 0, 3],
  ['Mortarion', 0, 2],
  ['Rotbone', 2, 1]
] as const
const archive = [
  ['AvatarOfKhaine', 0, 2],
  ['Jain Zar', 1, 3]
] as const

export async function guildResultsExample(
  scene: string,
  args: Record<string, unknown>
) {
  const season = args.p_season
  const mark = 'atlas-example:guild-results'
  const first = !performance.getEntriesByName(mark).length
  performance.mark(mark)
  if (
    args.p_guild_code !== 'EXAMPLE' ||
    args.p_boss_name != null ||
    (scene === 'restricted-guild' && first)
  )
    return { data: null, error: { message: 'Access denied' } }
  if (scene === 'retry-guild' && first)
    return { data: null, error: { message: 'Temporarily unavailable' } }
  if (scene === 'slow-guild' && first)
    await new Promise((resolve) => setTimeout(resolve, 2100))
  if (scene === 'empty-guild' || season === '109')
    return { data: [], error: null }
  const list = season === '111' ? archive : fights
  const data = list.flatMap(([bossname, encounterindex, count], fight) =>
    Array.from({ length: count }, (_, i) => {
      const avgdamage = 489365 - fight * 23116 - (i > 1 ? i - 1 : i) * 17143
      const battlecount = i === 1 ? 16 : 7 + i
      const missing = scene === 'partial-guild' && fight === 0 && i === 0
      return {
        bossname,
        encounterindex,
        avgdamage,
        maxdamage: avgdamage + 35000 + i * 16750,
        battlecount,
        winrate: i === 0 ? 0 : Math.round(1000 / battlecount) / 10,
        consistency: missing
          ? null
          : i === 3
            ? 103.1
            : i === 2
              ? 0
              : 26 - i * 1.7,
        categories: [],
        teamcomposition: missing
          ? null
          : {
              heroDetails: JSON.stringify(
                exampleTeam
                  .map((_, index) => ({ unitId: 'unit-' + index }))
                  .filter((_, index) => index !== i % exampleTeam.length)
              ),
              machineOfWarDetails: JSON.stringify({
                unitId: i >= 3 ? 'blackForgefiend' : 'tyranBiovore'
              })
            }
      }
    })
  )
  return { data, error: null }
}
