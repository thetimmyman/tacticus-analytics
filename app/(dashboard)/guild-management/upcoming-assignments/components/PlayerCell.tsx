import { useState } from 'react'
import { resolveAvatarIconUrl } from '@/app/lib/utils/avatar'
import { useMemberLabels } from '@/app/hooks/useMemberLabels'

export function PlayerCell({
  playerId,
  displayName,
  avatarMap
}: {
  playerId: string
  displayName: string
  avatarMap: Map<string, string | null>
}) {
  const { labelFor } = useMemberLabels()
  const name = labelFor(displayName)
  const [failed, setFailed] = useState<string | null>(null)
  const url = resolveAvatarIconUrl(avatarMap.get(playerId))
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join('')
    .toUpperCase()
  return (
    <span className="flex min-w-0 items-center gap-2">
      {url && url !== failed ? (
        <img
          src={url}
          alt=""
          className="size-8 shrink-0 rounded-full object-cover"
          onError={() => setFailed(url)}
        />
      ) : (
        <span
          aria-hidden
          className="grid size-8 shrink-0 place-items-center rounded-full border border-(--card-border) bg-[color-mix(in_srgb,var(--accent)_11%,var(--card-bg))] text-xs font-semibold text-primary-wh40k"
        >
          {initials || '?'}
        </span>
      )}
      <span className="min-w-0 font-semibold wrap-anywhere">{name}</span>
    </span>
  )
}
