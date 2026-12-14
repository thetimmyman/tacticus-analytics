'use client'

// .tsx because ROLE_TABS holds JSX icons.

import { Beaker, Zap, Shield } from 'lucide-react'

export interface UserResult {
  id: number | null
  user_id: string | null
  player_id: string | null
  username: string | null
  display_name: string
  email: string | null
  guild_code: string | null
  cluster_code: string | null
  role: string | null
  is_app_admin: boolean
  is_alpha_tester: boolean
  is_beta_tester: boolean
  discord_user_id: string | null
  discord_username: string | null
  avatar_url: string | null
  source: string
}

export interface Guild {
  guild_code: string
  guild_name: string
  cluster_code: string | null
  member_count: number | null
  accounts_count: number | null
}

export interface UserGrant {
  user_id: string
  email: string
  display_name: string | null
  guild_code: string | null
  cluster_code: string | null
  role: string | null
  granted_at: string
  expires_at: string | null
  notes: string | null
}

export interface AdminUser {
  user_id: string
  email: string
  display_name: string | null
  guild_code: string | null
  cluster_code: string | null
  role: string | null
  player_id: string | null
  is_app_admin: boolean
  is_self: boolean
}

export type RoleType = 'alpha_tester' | 'beta_tester' | 'admin'
export type ViewTab =
  'search' | 'alpha' | 'beta' | 'admins' | 'bans' | 'invites'

export const ROLE_TABS = [
  {
    key: 'admins',
    label: 'App Admins',
    short: 'Admins',
    name: 'admin',
    icon: <Shield className="size-4" />,
    endpoint: '/api/admin/app-admins',
    description:
      'Manage users, settings and homepage content across all guilds.'
  },
  {
    key: 'alpha',
    label: 'Alpha Testers',
    short: 'Alpha',
    name: 'alpha',
    icon: <Beaker className="size-4" />,
    endpoint: '/api/admin/alpha-testers',
    description: 'See features during alpha testing.'
  },
  {
    key: 'beta',
    label: 'Beta Testers',
    short: 'Beta',
    name: 'beta',
    icon: <Zap className="size-4" />,
    endpoint: '/api/admin/beta-testers',
    description: 'See features during beta testing.'
  }
] as const
export type RoleTab = (typeof ROLE_TABS)[number]['key']

export const GAME_ROLES = ['leader', 'officer', 'member']
