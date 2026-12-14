'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { isRecord } from '@/app/lib/utils/coerce'
import { readAdminData, useAdminRead } from './useAdminRead'
import {
  codeState,
  createdInvite,
  memberState,
  readCodes,
  readMembers,
  type Invitation,
  type GuildMember,
  type InviteCode
} from './admin-invites'

const base = '/api/admin/invite-codes'

function useInviteClock(
  members: GuildMember[] | null,
  codes: InviteCode[] | null,
  review: Invitation | null
) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const sync = () => setNow(Date.now())
    const next = Math.min(
      ...[
        ...(members ?? []).flatMap((m) =>
          m.active_invite_code
            ? [Date.parse(m.active_invite_code.expires_at)]
            : []
        ),
        ...(codes ?? []).map((item) => Date.parse(item.expires_at)),
        review?.kind === 'view'
          ? Date.parse(review.invite.expires_at)
          : Infinity
      ].filter((deadline) => deadline > now)
    )
    document.addEventListener('visibilitychange', sync)
    const timer = Number.isFinite(next)
      ? window.setTimeout(
          sync,
          Math.min(2147483647, Math.max(1, next - Date.now() + 1))
        )
      : undefined
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [now, members, codes, review])
  return now
}

export function useAdminInvites(guild: string) {
  const suffix = '?guild_code=' + encodeURIComponent(guild)
  const rosterPath = base + '/guild-members' + suffix
  const historyPath = base + suffix
  const guildCodes = useCallback(
    (value: unknown) => readCodes(value, guild),
    [guild]
  )
  const members = useAdminRead(rosterPath, readMembers)
  const history = useAdminRead(historyPath, guildCodes)
  const [review, setReview] = useState<Invitation | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{
    message: string
    warning: boolean
  } | null>(null)
  const pending = useRef<AbortController | null>(null)
  const now = useInviteClock(members.data, history.data, review)

  useEffect(() => {
    setReview(null)
    setBusy(false)
    return () => {
      pending.current?.abort()
      pending.current = null
    }
  }, [])

  function refresh() {
    members.refresh()
    history.refresh()
  }
  function finish(message: string, warning = true) {
    setReview(null)
    setNotice({ message, warning })
  }
  function open(action: Invitation) {
    setNotice(null)
    setReview(action)
  }
  async function confirm() {
    if (!review || review.kind === 'view' || pending.current) return
    const controller = new AbortController()
    const { signal } = controller
    pending.current = controller
    setBusy(true)
    const timer = window.setTimeout(() => controller.abort(), 20000)
    let sent = false
    try {
      if (review.kind === 'create') {
        const { target } = review
        const roster = await readAdminData(rosterPath, readMembers, signal)
        signal.throwIfAborted()
        const player = roster.find(
          (item) => item.player_id === target.player_id
        )
        if (
          !player ||
          player.display_name !== target.display_name ||
          memberState(player, Date.now()) !== 'Ready'
        ) {
          members.replace(roster)
          history.refresh()
          finish(
            'The roster changed. Check this player’s account and invites before continuing.'
          )
          return
        }
        sent = true
        const response = await fetch(base, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            player_id: target.player_id,
            guild_code: guild,
            display_name: target.display_name,
            expires_hours: 168
          }),
          signal
        })
        if (!response.ok) throw new Error('Could not create invite')
        const invite = createdInvite(await response.json(), target)
        signal.throwIfAborted()
        refresh()
        setReview({ kind: 'view', invite, created: true })
        return
      }
      const { target } = review
      if (codeState(target, Date.now()) !== 'Active') {
        refresh()
        finish('This code expired. Review the updated invite history.')
        return
      }
      sent = true
      const response = await fetch(
        base + '?id=' + encodeURIComponent(target.id),
        { method: 'DELETE', signal }
      )
      if (!response.ok) throw new Error('Could not revoke invite')
      const data: unknown = await response.json()
      if (!isRecord(data) || data.success !== true)
        throw new Error('Invalid revoke response')
      const updated = await readAdminData(historyPath, guildCodes, signal)
      signal.throwIfAborted()
      history.replace(updated)
      members.refresh()
      const changed = updated.find(
        (item) => item.id === target.id && item.player_id === target.player_id
      )
      if (changed && codeState(changed, Date.now()) === 'Revoked')
        finish('Code revoked', false)
      else
        finish(
          'Could not confirm revocation. Refresh the invite history before trying again.'
        )
    } catch {
      if (pending.current !== controller) return
      refresh()
      finish(
        sent
          ? 'Could not confirm the change. Check the refreshed roster and recent invites before trying again.'
          : 'Could not verify the roster. No code was created.'
      )
    } finally {
      window.clearTimeout(timer)
      if (pending.current === controller) {
        pending.current = null
        setBusy(false)
      }
    }
  }
  return {
    members,
    history,
    review,
    busy,
    now,
    notice,
    open,
    close: () => {
      if (!pending.current) setReview(null)
    },
    dismiss: () => setNotice(null),
    refresh,
    confirm
  }
}
