import { redirect } from 'next/navigation'
import { createPageMetadata } from '@/app/lib/metadata'

export const metadata = createPageMetadata({
  title: 'Community',
  description:
    'Connect with the Tacticus Analytics community and content creator resources.',
  path: '/community'
})

export default function Page() {
  redirect('/creators')
}
