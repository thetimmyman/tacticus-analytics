import {
  Trophy,
  Shield,
  Target,
  UserPlus,
  Award,
  Swords,
  Calendar,
  Activity,
  Package
} from 'lucide-react'
import type { Destination } from '@/app/components/discord/WebhookDestinations'

function destination(
  type: string,
  name: string,
  icon: Destination['icon'],
  description: string,
  trigger: string,
  example: string,
  generatedExample?: string
): Destination {
  return {
    type,
    name,
    icon,
    description,
    thread:
      type.endsWith('_leaderboard') ||
      type === 'herald' ||
      type === 'season_summary',
    details: { trigger, example },
    ...(generatedExample
      ? { generatedExample }
      : { testMessage: () => '[Test] ' + name + ' · ' + description })
  }
}

export const clusterDestinations = [
  {
    name: 'Raid rankings',
    entries: [
      destination(
        'overall_leaderboard',
        'Overall leaderboard',
        Trophy,
        'Rank players across the cluster.',
        'The scheduled leaderboard update compares damage across guilds during a raid season.',
        'Season 83 · Cluster leaders\n1. Example player A · 8.5M\n2. Example player B · 8.2M'
      ),
      destination(
        'boss_leaderboard',
        'Boss leaderboards',
        Shield,
        'Compare damage against each boss.',
        'The scheduled update groups high scores by main boss.',
        'Mortarion · Best attacks\n1. Example player A · 820K\n2. Example player B · 750K'
      ),
      destination(
        'prime_leaderboard',
        'Prime leaderboards',
        Target,
        'Compare damage against primes.',
        'The scheduled update groups high scores by prime.',
        'Prime 1 · Best attacks\n1. Example player A · 610K\n2. Example player B · 580K'
      )
    ]
  },
  {
    name: 'Guild activity',
    entries: [
      destination(
        'new_member',
        'New members',
        UserPlus,
        'Welcome new guild members.',
        'A welcome notification can follow a member registration for a guild in the cluster.',
        'Welcome to Vanguard, Example player A!'
      ),
      destination(
        'herald',
        'Herald',
        Swords,
        'Announce raid boss defeats and arrivals.',
        'Raid sync checks Legendary and Mythic bosses. A guild’s own Herald destination takes priority.',
        'Mortarion defeated · Tier 5 · Set 2\nFinal attack by Example player A'
      ),
      destination(
        'daily_summary',
        'Daily summary',
        Calendar,
        'Recap the previous day’s battles.',
        'The daily report includes damage, participation and top performances.',
        'Daily summary · 342 battles\n45.7M damage · 89 players · 6 guilds',
        'Discord will receive a sample daily summary with a connection status and a short note about daily reports.'
      ),
      destination(
        'season_summary',
        'Season summary',
        Award,
        'Post guild standings and award winners when a season ends.',
        'The summary posts once every guild has synced its last battles. A guild can also post its own from its settings.',
        'The Vanguard cluster finished Season 83 with 3.4B damage. 142 players used 1,780 tokens.\n1. Example guild A, 910M\n   Veteran: Example player A\n2. Example guild B, 870M\n   Veteran: Example player B',
        'Discord will receive a short message that confirms the connection.'
      )
    ]
  },
  {
    name: 'Service updates',
    entries: [
      destination(
        'technical_summary',
        'Technical reports',
        Activity,
        'Receive sync and service reports.',
        'A service can report progress or errors after a task finishes.',
        'Sync complete · 42 updated · 5 new'
      ),
      destination(
        'version_update',
        'Version updates',
        Package,
        'Announce new releases.',
        'A release notification can include the new version and a summary of changes.',
        'Version 2.1 · Release notes\nImproved raid reports and navigation'
      )
    ]
  }
]
