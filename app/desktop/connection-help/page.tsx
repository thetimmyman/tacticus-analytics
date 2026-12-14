import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getRuntimeProfile } from '@tacticus/app-core/runtime-profile'
import { DesktopCredentialGuide } from '@/app/components/navigation/DesktopCredentialGuide'

export default function ConnectionHelpPage() {
  if (getRuntimeProfile() !== 'desktop') notFound()
  return (
    <main className="mx-auto max-w-4xl space-y-(--kit-gap) p-(--kit-pad)">
      <h1 className="text-xl font-bold text-primary-wh40k">Connection help</h1>
      <DesktopCredentialGuide />
      <Link
        className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-semibold hover:underline"
        href="/player-performance"
      >
        Return to analytics
      </Link>
    </main>
  )
}
