import { requireRole } from '@/app/lib/auth'
import { redirect } from 'next/navigation'

// Preserve officer bookmarks while guild theme editing is unavailable.
export default async function GuildThemePage() {
  await requireRole('officer')
  redirect('/guild-settings?from=theme')
}
