'use client'

import { foundingGuildIssue } from './creation-draft'
import { useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'

import type {
  ClusterData,
  FoundingGuild,
  FoundingGuildDraft
} from './cluster-types'

const createEmptyGuild = (): FoundingGuildDraft => ({
  guildCode: '',
  displayName: '',
  leaderEmail: '',
  apiKey: ''
})

export function useFoundingGuildDraft(
  data: ClusterData,
  setData: Dispatch<SetStateAction<ClusterData>>
) {
  const [newGuild, setNewGuild] = useState<FoundingGuildDraft>(() =>
    createEmptyGuild()
  )

  const [error, report] = useState<string | null>(null)
  const clear = () => {
    setNewGuild(createEmptyGuild())
    report(null)
  }
  const pending = Object.values(newGuild).some(
    (value) => value.trim().length > 0
  )
  const add = () => {
    const issue = foundingGuildIssue(data, newGuild)
    report(issue)
    if (issue) return
    const sanitized: FoundingGuild = {
      guildCode: newGuild.guildCode.trim().toUpperCase(),
      displayName: newGuild.displayName.trim(),
      leaderEmail: newGuild.leaderEmail.trim(),
      ...(newGuild.apiKey.trim() ? { apiKey: newGuild.apiKey.trim() } : {})
    }
    if (sanitized.guildCode && sanitized.displayName) {
      setData({
        ...data,
        foundingGuilds: [...data.foundingGuilds, sanitized]
      })
      clear()
    }
  }

  const removeAt = (index: number) => {
    report(null)
    setData({
      ...data,
      foundingGuilds: data.foundingGuilds.filter((_, i) => i !== index)
    })
  }

  return {
    newGuild,
    setNewGuild: (value: FoundingGuildDraft) => {
      report(null)
      setNewGuild(value)
    },
    add,
    removeAt,
    clear,
    pending,
    error
  }
}
