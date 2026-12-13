import { useState } from 'react'
import Image from 'next/image'
import {
  resolveAvatarIconUrl,
  type AvatarFrameMap
} from '@/app/lib/utils/avatar'
import type { Member } from './zone-plan'

export type Label = (name: string) => string
export type MemberInfo = {
  label: Label
  byName: Map<string, Member>
  frames: AvatarFrameMap
  signedUp: Set<string>
}
export const points = new Intl.NumberFormat('en-US')
export function PlayerName({
  name,
  people,
  large = false
}: {
  name: string
  people: MemberInfo
  large?: boolean
}) {
  const member = people.byName.get(name)
  const label = people.label(name)
  const src = resolveAvatarIconUrl(member?.avatar_unit_id, people.frames)
  const [failed, fail] = useState<string>()
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-left">
      <span
        aria-hidden="true"
        className={
          (large ? 'inline-flex size-8' : 'hidden size-6 sm:inline-flex') +
          ' shrink-0 items-center justify-center overflow-hidden rounded-full bg-(--hover-bg) text-xs font-semibold'
        }
      >
        {src && src !== failed ? (
          <Image
            unoptimized
            width={32}
            height={32}
            src={src}
            onError={() => fail(src)}
            alt=""
            className="size-full object-cover"
          />
        ) : (
          label.slice(0, 1).toUpperCase()
        )}
      </span>
      <span className="min-w-0 flex-1 wrap-anywhere">{label}</span>
      {!!member?.player_level && (
        <span
          className={
            (large ? 'inline' : 'hidden xl:inline') +
            ' text-xs font-medium text-secondary-wh40k tabular-nums'
          }
        >
          <span className="sr-only">Level </span>
          {member.player_level}
        </span>
      )}
    </span>
  )
}
