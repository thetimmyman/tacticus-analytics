import { Suspense } from 'react'
import { createPageMetadata } from '@/app/lib/metadata'
import WarCombinations from '@/app/(dashboard)/wars/_components/WarCombinations'

export const metadata = createPageMetadata({
  title: 'Defense Cores',
  description:
    'Review high-performing guild war defense cores and flex picks by usage and win rate.',
  path: '/wars/cores/defense'
})

export default function Page() {
  return (
    <Suspense fallback={<p role="status">Loading cores…</p>}>
      <WarCombinations size={3} side="defense" />
    </Suspense>
  )
}
