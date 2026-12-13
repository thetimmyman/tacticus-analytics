import Image from 'next/image'
import { LandPlot } from 'lucide-react'
import { zoneVisualId } from '@/app/lib/war/war-naming'
import { zoneIconUrl } from '../maps/_data/guild-war-map'

export function WarZoneIcon({ zoneType }: { zoneType: string }) {
  const src = zoneIconUrl(zoneVisualId(zoneType))
  return src ? (
    <Image
      src={src}
      alt=""
      width={44}
      height={44}
      className="size-9 shrink-0 object-contain sm:size-11"
    />
  ) : (
    <LandPlot className="size-8 shrink-0" aria-hidden="true" />
  )
}
