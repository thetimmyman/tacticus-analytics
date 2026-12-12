'use client'

import Link from 'next/link'
import { useRef } from 'react'
import {
  ChevronDown,
  ScrollText,
  BookUser,
  KeyRound,
  Target,
  Heart,
  Shield,
  Users,
  AtSign,
  UserPlus,
  Unlink
} from 'lucide-react'
import {
  RadixDropdownMenu,
  RadixDropdownMenuTrigger,
  RadixDropdownMenuContent,
  RadixDropdownMenuItem,
  RadixDropdownMenuSeparator,
  RadixDropdownMenuLabel
} from '@tacticus/ui-kit/radix-dropdown'
import type { ExtendedMember, MemberActionType } from './types'
import { MemberName } from '@/app/components/ui/MemberName'

interface MemberActionsDropdownProps {
  member: ExtendedMember
  onAction: (action: MemberActionType) => void
  isAppAdmin?: boolean
}
const actions = [
  ['assignBosses', 'Assign bosses', Target],
  ['notes', 'Edit notes', ScrollText],
  ['bossPreferences', 'Boss preferences', Heart],
  ['metaTeams', 'Meta team preferences', Users],
  ['heraldRoles', 'Herald roles', Shield],
  ['discordHandle', 'Discord handle', AtSign],
  ['apiKey', 'Player API key', KeyRound]
] as const

export function MemberActionsDropdown({
  member,
  onAction,
  isAppAdmin = false
}: MemberActionsDropdownProps) {
  const next = useRef<MemberActionType | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const choose = (action: MemberActionType) => () => {
    next.current = action
  }
  return (
    <RadixDropdownMenu modal={false}>
      <RadixDropdownMenuTrigger asChild>
        <button
          type="button"
          ref={trigger}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-(--card-border) px-2.5 text-sm font-semibold text-primary-wh40k hover:bg-(--hover-bg) aria-expanded:bg-(--hover-bg)"
        >
          Manage
          <span className="sr-only">
            {' '}
            <MemberName value={member.display_name} fallback="member" />
          </span>
          <ChevronDown className="size-4" aria-hidden="true" />
        </button>
      </RadixDropdownMenuTrigger>
      <RadixDropdownMenuContent
        align="end"
        collisionPadding={10}
        className="w-64 max-w-[calc(100vw-1.25rem)] max-h-(--radix-dropdown-menu-content-available-height) overflow-y-auto! overscroll-contain [&_[role=menuitem]]:min-h-11 [&_[role=menuitem]]:gap-2 [&_svg]:size-4"
        onCloseAutoFocus={(event) => {
          // Give the editor a persistent return target after the menu unmounts.
          const action = next.current
          if (!action) return
          event.preventDefault()
          next.current = null
          trigger.current?.focus({ preventScroll: true })
          onAction(action)
        }}
      >
        <RadixDropdownMenuLabel className="wrap-anywhere">
          <MemberName value={member.display_name} fallback="Member" />
        </RadixDropdownMenuLabel>
        <RadixDropdownMenuSeparator />
        {!member.user_id && (
          <RadixDropdownMenuItem onSelect={choose('generateInviteCode')}>
            <UserPlus aria-hidden="true" />
            Generate invite code
          </RadixDropdownMenuItem>
        )}
        <RadixDropdownMenuItem asChild>
          <Link
            className="text-primary-wh40k! focus:bg-(--hover-bg)! focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--primary)"
            href={'/roster/' + encodeURIComponent(member.player_id)}
          >
            <BookUser aria-hidden="true" />
            View roster
          </Link>
        </RadixDropdownMenuItem>
        {actions.map(([action, label, Icon]) => (
          <RadixDropdownMenuItem key={action} onSelect={choose(action)}>
            <Icon aria-hidden="true" />
            {label}
          </RadixDropdownMenuItem>
        ))}
        {isAppAdmin && (
          <>
            <RadixDropdownMenuSeparator />
            <RadixDropdownMenuLabel>Admin</RadixDropdownMenuLabel>
            <RadixDropdownMenuItem
              onSelect={choose('adminUnlink')}
              disabled={!member.user_id}
            >
              <Unlink aria-hidden="true" />
              {member.user_id ? 'Unlink from user' : 'Already unclaimed'}
            </RadixDropdownMenuItem>
          </>
        )}
      </RadixDropdownMenuContent>
    </RadixDropdownMenu>
  )
}
