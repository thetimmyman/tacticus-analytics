import { useId, type MouseEventHandler } from 'react'
import { TileStars } from './TileStars'
import { LevelChip } from './AbilityBadges'
import {
  getRankColor,
  getRankIconUrl,
  getRankName,
  type UnitRarity
} from '../utils/roster-helpers'
import {
  getFrameUrl,
  getPortraitUrl,
  TILE_ASPECT_RATIO
} from '../utils/tile-art'

/** Shares of the 190x247 frame, whose 7px/8px bevel insets the portrait. */
const PORTRAIT_INSET_X = '3.7%'
const PORTRAIT_INSET_Y = '3.2%'
/** Headroom so star pips can overhang the frame top. */
const STAR_HEADROOM = '7%'

interface HeroTileProps {
  name: string
  unitId: string
  /** Round catalog icon; fallback when no portrait exists. */
  iconUrl: string | null
  rarity: UnitRarity
  rank: number
  xpLevel: number
  progressionIndex: number
  shards: number
  mythicShards?: number
  abilities: Array<{ id: string; level: number }>
  onSelect?: MouseEventHandler<HTMLButtonElement>
}

export function HeroTile({
  name,
  unitId,
  iconUrl,
  rarity,
  rank,
  xpLevel,
  progressionIndex,
  shards,
  mythicShards,
  abilities,
  onSelect
}: HeroTileProps) {
  const descriptionId = useId()
  const rankName = getRankName(rank)
  const rankIconUrl = getRankIconUrl(rank)
  const frameUrl = getFrameUrl(rarity)
  // LIVE-build art, else the round icon for units added since extraction.
  const portraitUrl = getPortraitUrl(unitId)
  const artUrl = portraitUrl ?? iconUrl

  const abilityLevels = abilities.map((a) => a.level).join('/')
  const tooltip = [
    `${name} — ${rankName} · Lv ${xpLevel} · ${rarity}`,
    `Shards: ${shards}${mythicShards ? ` (+${mythicShards} mythic)` : ''}`,
    abilityLevels ? `Abilities: ${abilityLevels}` : null
  ]
    .filter(Boolean)
    .join('\n')

  return (
    <div
      className="group relative min-w-0 self-start rounded-lg transition-colors hover:bg-(--hover-bg) focus-within:ring-2 focus-within:ring-(--primary)"
      title={tooltip}
    >
      <div aria-hidden="true">
        {/* Padding reserves the star overhang so it is never clipped. */}
        <div style={{ paddingTop: STAR_HEADROOM }}>
          <div
            className="relative w-full motion-safe:transition-transform motion-safe:duration-150 motion-safe:group-hover:-translate-y-0.5"
            style={{ aspectRatio: TILE_ASPECT_RATIO }}
          >
            {/* Portrait sits inside the frame bevel. */}
            <div
              className="absolute overflow-hidden bg-(--bg-secondary)"
              style={{ inset: `${PORTRAIT_INSET_Y} ${PORTRAIT_INSET_X}` }}
            >
              {artUrl ? (
                <img
                  src={artUrl}
                  alt={name}
                  className={`h-full w-full ${
                    portraitUrl ? 'object-cover' : 'object-contain p-[12%]'
                  }`}
                  loading="lazy"
                  decoding="async"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-radial from-(--hover-bg) to-(--bg-secondary) text-lg font-bold text-secondary-wh40k">
                  {name.slice(0, 2)}
                </div>
              )}
            </div>

            {/* Rarity frame overlays the portrait edge. */}
            <img
              src={frameUrl}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full select-none"
              loading="lazy"
              decoding="async"
            />

            {/* Rank badge, bottom-left, as in-game. */}
            {rankIconUrl ? (
              <img
                src={rankIconUrl}
                alt={rankName}
                title={rankName}
                className="pointer-events-none absolute bottom-[1%] left-[1%] w-[30%] select-none object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
                loading="lazy"
                decoding="async"
              />
            ) : (
              <span
                className={`absolute bottom-[3%] left-[4%] text-xs font-bold drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] ${getRankColor(rank)}`}
              >
                {rankName}
              </span>
            )}

            {/* Level chip, bottom-right — the game's own placement. */}
            <LevelChip
              level={xpLevel}
              className="absolute bottom-[3%] right-[4%] rounded-sm px-1 py-0 leading-4"
            />

            {/* Stars straddle the frame's top edge. */}
            <TileStars
              progressionIndex={progressionIndex}
              className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2"
            />
          </div>
        </div>

        {/* Active / passive ability levels ([active, passive], as in roster responses). */}
        {abilities.length > 0 ? (
          <div className="mt-1 flex w-full items-stretch justify-center gap-1">
            {abilities.slice(0, 2).map((ability, index) => (
              <span
                key={ability.id}
                className="min-w-0 flex-1 rounded-md border border-(--card-border) bg-(--bg-secondary) text-center text-xs font-semibold leading-5 tabular-nums text-primary-wh40k"
                title={`${index === 0 ? 'Active' : 'Passive'} ability level ${ability.level}`}
              >
                <span aria-hidden="true">
                  {index === 0 ? 'A' : 'P'} {ability.level}
                </span>
              </span>
            ))}
          </div>
        ) : (
          <span className="mt-1 block text-center text-xs leading-[22px] text-secondary-wh40k">
            Not recorded
          </span>
        )}
      </div>
      <span id={descriptionId} className="sr-only">
        {rankName}, {rarity}, Level {xpLevel}.{' '}
        {abilities.length === 0 && 'Ability levels not recorded.'}
        {abilities.slice(0, 2).map((ability, index) => (
          <span key={ability.id}>
            {index === 0 ? 'Active' : 'Passive'} ability level {ability.level}
            .{' '}
          </span>
        ))}
      </span>
      <button
        type="button"
        onClick={onSelect}
        aria-describedby={descriptionId}
        aria-label={`${name} details`}
        className="mt-1 block w-full pb-1 text-center text-xs font-semibold leading-snug wrap-anywhere text-primary-wh40k after:absolute after:inset-0 after:rounded-lg focus-visible:outline-hidden sm:text-sm"
      >
        {name}
      </button>
    </div>
  )
}
