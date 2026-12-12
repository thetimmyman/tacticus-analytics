import type { ClusterInvite } from './types'

export function inviteStatus(invite: ClusterInvite, now: number) {
  if (!invite.isActive) return 'Disabled'
  if (!invite.inviteCode) return 'Unknown'
  if (invite.expiresAt) {
    const expiry = Date.parse(invite.expiresAt)
    if (!Number.isFinite(expiry)) return 'Unknown'
    if (now >= expiry) return 'Expired'
  }
  if (invite.currentUses >= invite.maxUses) return 'Used up'
  return 'Active'
}
