import Image from 'next/image'
import { getPortraitUrl } from '@/app/(dashboard)/roster/utils/tile-art'

/** Decorative crop. The roster always prints the unit's name next to the portrait. */
export function TeamPortrait({
  unitId,
  name,
  icon,
  className = 'size-10'
}: {
  unitId: string
  name: string
  icon?: string | null
  className?: string
}) {
  const source = getPortraitUrl(unitId) ?? icon
  return (
    <span
      aria-hidden
      className={
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) text-xs font-semibold text-secondary-wh40k ' +
        className
      }
    >
      {source ? (
        <Image
          src={source}
          alt=""
          width={76}
          height={98}
          unoptimized
          className="size-full object-cover object-[center_22%]"
        />
      ) : (
        name.slice(0, 2).toUpperCase()
      )}
    </span>
  )
}
