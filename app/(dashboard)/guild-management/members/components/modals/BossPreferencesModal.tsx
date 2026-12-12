'use client'

import { useState, useEffect } from 'react'
import { BossPortrait } from '@/app/components/ui/BossPortrait'
import { MemberEditor } from './MemberEditor'
import type { AdminActionResult } from '@tacticus/app-core/types'
import { useToast } from '@/app/hooks/useToast'
import type { BossPreferencesModalProps } from './types'

const BOSS_PREFERENCE_OPTIONS: Array<{
  value: 'preferred' | 'neutral' | 'avoid'
  label: string
}> = [
  { value: 'preferred', label: 'Preferred' },
  { value: 'neutral', label: 'Neutral' },
  { value: 'avoid', label: 'Avoid' }
]

export function BossPreferencesModal({
  member,
  onClose,
  onMemberUpdate,
  supabase,
  bossDisplayNames
}: BossPreferencesModalProps) {
  const [draft, setDraft] = useState<Record<string, 'preferred' | 'avoid'>>({})
  const [saving, setSaving] = useState(false)
  const { toast } = useToast()
  const [failed, setFailed] = useState(false)
  const [query, setQuery] = useState('')

  useEffect(() => {
    const cleaned = member.boss_preferences
      ? Object.fromEntries(
          Object.entries(member.boss_preferences).filter(
            ([, value]) => value !== 'neutral'
          )
        )
      : {}
    setDraft(cleaned as Record<string, 'preferred' | 'avoid'>)
  }, [member])

  const handlePreferenceChange = (
    bossKey: string,
    preference: 'preferred' | 'neutral' | 'avoid'
  ) => {
    setDraft((prev) => {
      const next = { ...prev }
      if (preference === 'neutral') {
        delete next[bossKey]
      } else {
        next[bossKey] = preference
      }
      return next
    })
  }

  const handleSave = async () => {
    if (saving) return
    setFailed(false)
    setSaving(true)

    try {
      const { data: rpcResult, error: rpcError } = await supabase.rpc(
        'update_player_boss_preferences_admin',
        {
          p_player_id: member.player_id,
          p_boss_preferences: draft
        }
      )

      if (rpcError) throw new Error('Failed to update boss preferences via RPC')

      const result = rpcResult as AdminActionResult | null
      if (!result?.success) {
        throw new Error(result?.error || 'Failed to update boss preferences')
      }

      onMemberUpdate({
        player_id: member.player_id,
        boss_preferences: Object.keys(draft).length ? draft : null
      })
      toast.success('Boss preferences saved')
      onClose()
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  // Keep the stored key when editing a preference. Player-set main bosses
  // use a prefix, while existing assignments can also have bare keys.
  const source = member.boss_preferences ?? {}
  const entries = Object.entries(bossDisplayNames).flatMap(([key, label]) => {
    const main = 'main_' + key
    if (source[main] && source[key])
      return [
        { key: main, label: label + ' · Player' },
        { key, label: label + ' · Assignment' }
      ]
    return [{ key: source[key] ? key : main, label }]
  })
  const changed = entries.some(
    ({ key }) => (draft[key] || 'neutral') !== (source[key] || 'neutral')
  )
  const visible = entries.filter(({ label }) =>
    label.toLowerCase().includes(query.trim().toLowerCase())
  )
  return (
    <MemberEditor
      member={member}
      onClose={onClose}
      onSave={handleSave}
      busy={saving}
      failed={failed}
      title="Boss Preferences"
      saveLabel="Save preferences"
      wide
      disabled={!changed}
    >
      <label className="block text-sm font-semibold">
        Find a boss
        <input
          type="search"
          className="input-wh40k mt-1 block w-full font-normal"
          placeholder="Search by name"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      {!visible.length && (
        <p role="status">
          No matching bosses. Clear your search to see every boss.
        </p>
      )}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {visible.map(({ key, label }) => (
          <div
            key={key}
            role="group"
            aria-label={label}
            className="min-w-0 space-y-1 rounded-lg border border-(--card-border) p-2"
          >
            <div className="flex items-center gap-2 text-sm font-semibold wrap-anywhere">
              <div aria-hidden="true" className="shrink-0">
                <BossPortrait
                  bossName={key.replace(/^main_/, '')}
                  size="small"
                  variant="thumbnail"
                />
              </div>
              {label}
            </div>
            <div className="flex gap-1">
              {BOSS_PREFERENCE_OPTIONS.map(({ value, label: choice }) => (
                <button
                  type="button"
                  key={value}
                  aria-pressed={(draft[key] || 'neutral') === value}
                  onClick={() => handlePreferenceChange(key, value)}
                  className="no-transition min-w-0 flex-auto rounded-md border border-(--card-border) px-1 text-xs font-semibold text-secondary-wh40k hover:bg-(--hover-bg) aria-pressed:border-(--primary) aria-pressed:bg-[color-mix(in_srgb,var(--primary)_14%,transparent)] aria-pressed:text-primary-wh40k"
                >
                  {choice}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </MemberEditor>
  )
}
