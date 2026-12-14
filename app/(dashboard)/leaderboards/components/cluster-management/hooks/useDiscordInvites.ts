'use client'

import { useEffect, useState, useRef } from 'react'

interface Options {
  fetchDiscordLinks: () => Promise<void>
}
type InviteAction = { scope: 'guild'; guildCode: string } | { inviteId: number }
export function useDiscordInvites({ fetchDiscordLinks }: Options) {
  const [copiedInvite, setCopiedInvite] = useState<string | null>(null)
  const [copyFailure, setCopyFailure] = useState<string | null>(null)
  const [pending, setPending] = useState<InviteAction | null>(null)
  const [inviteSuccessMessage, setSuccess] = useState<string | null>(null)
  const [inviteError, setError] = useState<string | null>(null)
  const writing = useRef(false)
  const copied = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (copied.current) clearTimeout(copied.current)
    },
    []
  )

  function clearInviteFeedback() {
    setCopyFailure(null)
    setError(null)
    setSuccess(null)
    setCopiedInvite(null)
  }
  async function handleCopyInvite(code: string) {
    if (!code || writing.current) return
    clearInviteFeedback()
    if (copied.current) clearTimeout(copied.current)
    try {
      await navigator.clipboard.writeText(code)
      setCopiedInvite(code)
      copied.current = setTimeout(() => setCopiedInvite(null), 2400)
    } catch {
      setCopyFailure(code)
      setError(
        'Couldn’t copy the invite. Select the code and copy it manually.'
      )
    }
  }
  async function submit(action: InviteAction) {
    if (writing.current) return false
    const creating = 'guildCode' in action
    if (
      creating
        ? !action.guildCode.trim()
        : !Number.isInteger(action.inviteId) || action.inviteId < 1
    )
      return false
    writing.current = true
    setPending(action)
    clearInviteFeedback()
    let saved = false
    try {
      const response = await fetch('/api/cluster/discord-links', {
        method: creating ? 'POST' : 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action)
      })
      const result = await response.json()
      if (!response.ok || result?.success !== true)
        throw new Error('Request refused')
      saved = true
      setSuccess(
        creating
          ? 'Invite created. Copy it from the guild’s invite list.'
          : 'Invite disabled.'
      )
      await fetchDiscordLinks()
      return true
    } catch {
      setError(
        saved
          ? 'Change saved. Refresh to see the latest invites.'
          : creating
            ? 'Couldn’t create this invite. Refresh the list before trying again.'
            : 'Couldn’t disable this invite. Refresh to check its status.'
      )
      return saved
    } finally {
      setPending(null)
      writing.current = false
    }
  }
  return {
    copiedInvite,
    copyFailure,
    inviteSuccessMessage,
    inviteError,
    clearInviteFeedback,
    generatingInviteFor:
      pending && 'guildCode' in pending ? pending.guildCode : null,
    deletingInviteId:
      pending && 'inviteId' in pending ? pending.inviteId : null,
    handleCopyInvite,
    handleGenerateInvite: (guildCode: string) =>
      submit({ scope: 'guild', guildCode }),
    handleDeleteInvite: (inviteId: number) => submit({ inviteId })
  }
}
