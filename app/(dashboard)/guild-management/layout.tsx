import { requireAuth } from '@/app/lib/auth'

export default async function GuildManagementLayout({
  children
}: {
  children: React.ReactNode
}) {
  await requireAuth()
  return children
}
