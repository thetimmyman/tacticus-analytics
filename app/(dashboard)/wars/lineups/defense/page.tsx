import { Suspense } from 'react'
import { createPageMetadata } from '@/app/lib/metadata'
import WarCombinations from '@/app/(dashboard)/wars/_components/WarCombinations'

export const metadata = createPageMetadata({
  title: 'Defense Lineups',
  description:
    'Compare top guild war defense lineups by usage, holds and hold rate.',
  path: '/wars/lineups/defense'
})

export default function Page() {
  return (
    <Suspense fallback={<p role="status">Loading lineups…</p>}>
      <WarCombinations size={5} side="defense" />
    </Suspense>
  )
}
