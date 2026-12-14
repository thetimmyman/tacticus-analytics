import { getCurrentUser } from '@/app/lib/auth'
import { createPageMetadata } from '@/app/lib/metadata'
import { SetupEntry } from '../SetupEntry'

export const metadata = createPageMetadata({
  title: 'Guild Onboarding',
  description: 'Register or connect a guild to Tacticus Analytics onboarding.',
  path: '/onboarding/guild'
})

export default async function Page() {
  const account = await getCurrentUser()
  return <SetupEntry kind="guild" signedIn={!!account} />
}
