import { DISCORD_INVITE_URL } from '@/app/components/navigation/config'
import { TACTICUS_API } from '@tacticus/app-core/app-config'

export type HelpLink = {
  label: string
  href: string
  access?: 'external' | 'member'
}
export type Question = {
  id: string
  question: string
  answer: string
  paragraphs?: string[]
  steps?: string[]
  bullets?: string[]
  keywords?: string
  links?: HelpLink[]
  featured?: boolean
}
export type Topic = { id: string; title: string; items: Question[] }

const site = TACTICUS_API.ORIGIN + '/'
const game: HelpLink = { label: 'Tacticus API', href: site, access: 'external' }
const playerKey: HelpLink = {
  label: 'My API key',
  href: '/profile#api-key',
  access: 'member'
}
const community: HelpLink = {
  label: 'Community Discord',
  href: DISCORD_INVITE_URL,
  access: 'external'
}
const standings: HelpLink = {
  label: 'Leaderboards',
  href: '/leaderboards',
  access: 'member'
}
const scoring: HelpLink = {
  label: 'Award scoring',
  href: '/votlw#scoring',
  access: 'member'
}
const statusPage: HelpLink = { label: 'Service status', href: '/status' }
const profile: HelpLink = {
  label: 'Profile',
  href: '/profile',
  access: 'member'
}

export const topics: Topic[] = [
  {
    id: 'general-questions',
    title: 'Getting started',
    items: [
      {
        id: 'about-tacticus-analytics',
        question: 'What is Tacticus Analytics?',
        featured: true,
        answer:
          'Tacticus Analytics helps Warhammer 40,000: Tacticus players review raid results, compare teams and plan guild battles. Independent guilds and clusters can track damage, token use and standings across seasons.',
        links: [{ label: 'Explore public guilds', href: '/explore' }]
      },
      {
        id: 'join-a-guild',
        question: 'How do I get access?',
        featured: true,
        answer:
          'Create an account and follow the invitation from your guild. If you need an invitation, ask a guild officer or leader. Link your dashboard account to your in-game player so your results appear under your name.',
        keywords: 'join sign up register activate membership',
        links: [
          { label: 'Join', href: '/auth/signup' },
          { label: 'Log in', href: '/auth/login' }
        ]
      },
      {
        id: 'native-apps',
        question: 'Is there a desktop or mobile app?',
        answer:
          'Use Tacticus Analytics in your browser on a computer, tablet or phone. Native desktop and mobile apps are on hold. No installer has been published.',
        keywords:
          'download downloads install Android iOS iPhone Windows macOS Linux',
        links: [
          { label: 'Open web app', href: '/' },
          { label: 'Getting access', href: '#join-a-guild' }
        ]
      },
      {
        id: 'access-levels',
        question: 'What are the different access levels?',
        featured: true,
        answer:
          'Members can review their own statistics and shared guild reports. Officers manage guild operations and assignments. Leaders also manage the guild and its settings.',
        paragraphs: [
          'Available pages depend on your membership, role and which features your guild can use. If you expected a different role, ask your guild leader to check it.'
        ],
        keywords: 'permissions admin management'
      },
      {
        id: 'compare-guilds',
        question: 'How can I compare public guilds?',
        answer:
          'Open Explore, then use Compare on two or three guilds. The selection stays in place while you search, change pages or sort the list. You can also compare the first results on the page.',
        paragraphs: [
          'A tilde (~) marks approximate damage. Comparison bars appear only for snapshots from the same known season. Open an individual guild to see the encounters and tiers it shares.'
        ],
        links: [{ label: 'Explore guilds', href: '/explore' }]
      }
    ]
  },
  {
    id: 'two-factor',
    title: 'Account security',
    items: [
      {
        id: 'enable-two-factor',
        question: 'Can I add two-factor authentication?',
        answer:
          'Yes, it is optional. Open your profile, find Two-factor authentication, scan the QR code with an authenticator app that supports time-based one-time codes, and enter the 6-digit code it shows.',
        paragraphs: [
          'After that, the website asks for a code when you sign in with a password, Discord or Google. Turning it on signs out your other devices. Keep a strong, unique password too.'
        ],
        keywords: 'MFA 2FA TOTP sign in login account',
        links: [
          {
            label: 'Two-factor settings',
            href: '/profile#two-factor',
            access: 'member'
          }
        ]
      },
      {
        id: 'lost-authenticator',
        question: 'What if I lose my authenticator app or phone?',
        answer:
          'Tacticus Analytics does not issue backup codes. Use your authenticator app’s backup or transfer feature if available. If you can still sign in and generate a code, remove the old authenticator in your profile and set it up on your new phone.',
        paragraphs: [
          'If you cannot sign in anywhere, contact your guild leaders or the project maintainer in your guild’s Discord channels. An administrator can remove the authenticator once they confirm that the account is yours. Resetting your password does not remove two-factor authentication.'
        ],
        keywords: 'MFA 2FA TOTP recovery lost device access sign in login',
        links: [{ label: 'Support options', href: '#support-contact' }]
      },
      {
        id: 'two-factor-scope',
        question: 'Does two-factor authentication affect my API keys?',
        answer:
          'Two-factor authentication adds a step when you sign in to the website. It leaves your game API keys unchanged.',
        keywords: 'MFA 2FA'
      }
    ]
  },
  {
    id: 'api-keys-data-sync',
    title: 'API keys and data sync',
    items: [
      {
        id: 'why-a-key',
        question: 'What are API Keys and why do I need one?',
        featured: true,
        answer:
          'A personal API key lets Tacticus Analytics read your player data from the game. Get your key from ' +
          site +
          ' to sync your player information and improve token and bomb availability estimates.',
        paragraphs: [
          'Your profile shows whether a key is connected. A personal key and a guild key have different purposes. Use the player key in your own profile.'
        ],
        keywords: 'account connection synchronization snowprint',
        links: [game, playerKey]
      },
      {
        id: 'add-player-key',
        question: 'How do I add my Player API key?',
        answer:
          'Use the Tacticus API site to create a key with Player read access.',
        steps: [
          'Choose Create New API Key on the Tacticus API site and grant read access to Player.',
          'Open My API key in your Tacticus Analytics profile.',
          'Paste the key, save it and check the connection status.'
        ],
        links: [game, playerKey]
      },
      {
        id: 'raid-privacy',
        question: 'Do you share my raid information?',
        answer:
          'We do not sell your raid information. Public Explore and leaderboard pages may show obscured guild values. Members of guilds in the same cluster can view this guild’s per-battle data.',
        keywords: 'privacy obfuscated public hidden',
        links: [
          { label: 'Privacy policy', href: '/privacy' },
          { label: 'Privacy rights', href: '/privacy-rights' }
        ]
      },
      {
        id: 'view-raids',
        question: 'Are you able to view our raid information?',
        answer:
          'Yes. Sharing API credentials with the service gives it access to your raid information. We use this data at the aggregate level in the meta analysis pages.',
        links: [{ label: 'Privacy policy', href: '/privacy' }]
      }
    ]
  },
  {
    id: 'token-system',
    title: 'Token system',
    items: [
      {
        id: 'how-tokens-work',
        question: 'How does Token Tracking work?',
        featured: true,
        answer:
          'The dashboard tracks available tokens and total season usage. One token recharges every 12 hours, up to three held at once. Bombs have an 18-hour cooldown.',
        bullets: [
          'At the cap of three tokens, regeneration pauses until you spend one.',
          'The season calculation allows up to 28 spendable tokens. A calculated balance can differ from a recent game sync.',
          'A connected player API key helps the dashboard track availability.'
        ],
        keywords: 'refill refresh full capped wasting burn bombs countdown',
        links: [
          { label: 'Daily briefing', href: '/home', access: 'member' },
          playerKey
        ]
      },
      {
        id: 'assignment-tokens',
        question: 'How do Boss Assignment Tokens work?',
        answer:
          'Guild officers can assign primary and secondary targets and set the token budget for each. Check your guild’s assignment before deciding how many attacks to reserve.',
        paragraphs: [
          'For example, a plan might reserve two tokens for your primary boss and one for your secondary boss. Your in-game balance still depends on the attacks you make and the recharge timer.'
        ],
        keywords: 'planning slots targets allocation'
      }
    ]
  },
  {
    id: 'boss-leaderboards',
    title: 'Boss leaderboards',
    items: [
      {
        id: 'best-hit',
        question: 'How do Boss Leaderboards work?',
        featured: true,
        answer:
          'Boss leaderboards highlight peak damage. For a given boss level and team composition, your best hit represents that team. Other lineups can appear separately.',
        bullets: [
          'Compare the same stage, such as L1 or M1, before comparing hits.',
          'Check the heroes and Machine of War shown for the record.',
          'Use the date to see when a team set its best result.'
        ],
        keywords: 'deduplication rankings high score duplicate heroes',
        links: [standings]
      }
    ]
  },
  {
    id: 'overall-rankings',
    title: 'Overall rankings',
    items: [
      {
        id: 'overall-performance',
        question: 'How do Overall Rankings work?',
        featured: true,
        answer:
          'Compare your average damage with the reference average for the same target. Targets with more qualifying attacks carry more weight in the overall performance score.',
        paragraphs: [
          'For example, if your average is 3 million against a reference of 2.5 million, the ratio is 1.20. That is 20% above the reference average.'
        ],
        keywords:
          'weighted leaderboard cluster percentage efficiency calculation',
        links: [standings]
      },
      {
        id: 'average-per-token',
        question:
          'Why do my damage per token and score tell different stories?',
        answer:
          'In Your Stats, each target’s damage and token count include sweeps and failed attacks. Divide that damage by all tokens used to get the average per token. The score uses only qualifying hits against the selected comparison.',
        paragraphs: [
          'A failed attempt uses a token even when it deals zero damage. A finishing hit on a weakened boss can count toward total damage without qualifying for the score.'
        ],
        keywords: 'crash averages zero hits sweep',
        links: [
          { label: 'Your Stats', href: '/player-stats', access: 'member' }
        ]
      }
    ]
  },
  {
    id: 'meta-analysis',
    title: 'Meta Analysis',
    items: [
      {
        id: 'meta-teams',
        question: 'What is the Meta Analysis page?',
        featured: true,
        answer:
          'Meta Analysis compares team compositions for a specific main boss or prime. Use the stage and encounter filters to compare the same fight, then inspect the heroes, Machine of War, damage and number of battles for each lineup.',
        bullets: [
          'P90 is the damage level at or below which about 90% of recorded hits fell. A strong P90 can go with a lower average.',
          'Look at the sample size and the spread of damage. A team with a single standout hit has less evidence behind it than one that performs consistently across many battles.',
          'Check the season and scope of the data. A dash means a measure was unavailable.'
        ],
        keywords: 'stability DPS team benchmark meta average usage',
        links: [
          {
            label: 'Meta Analysis',
            href: '/leaderboards/meta-analysis',
            access: 'member'
          },
          { label: 'Meta Atlas', href: '/meta-atlas', access: 'member' }
        ]
      }
    ]
  },
  {
    id: 'votlw',
    title: 'Season awards',
    items: [
      {
        id: 'season-points',
        question: 'What are VOTLW standings?',
        featured: true,
        answer:
          'Veteran of the Long War (VOTLW) ranks players by points from qualifying Legendary and Mythic stages and two season bonuses.',
        bullets: [
          'Main boss medals award 3 points for gold, 2 for silver and 1 for bronze, based on adjusted average damage.',
          'Most damage and Biggest hit each award 1 point on a main boss. Each prime winner earns 2 points.',
          'Death Dealer awards 3 points for the most finishing hits. Demolition Expert awards 0.5 points for the highest bomb damage.'
        ],
        keywords: 'honors set medals side boss top killer best bomber',
        links: [scoring]
      },
      {
        id: 'eligibility',
        question: 'Why am I missing a medal or a stage?',
        answer:
          'A stage needs at least one player with two qualifying main-boss hits. Each prime winner also needs two qualifying hits. If the guild has started a repeat run, earlier stages that only appeared once can drop out.',
        paragraphs: [
          'Guilds can set a missed-token cutoff for stage awards or switch it off. When enabled, the cutoff takes effect after a confirmed season end. Check your guild’s Scoring tab for the current rule.'
        ],
        keywords: 'eligible threshold offender excluded sweeps',
        links: [scoring]
      },
      {
        id: 'season-ties',
        question: 'How are season award ties decided?',
        answer:
          'When two players have equal points, the player who spent more battle tokens ranks higher. If that also ties, the earlier first battle wins.',
        paragraphs: [
          'Equal stage averages favor more qualifying hits and then the earlier first hit. For Biggest hit, the earlier hit wins.'
        ],
        links: [scoring]
      }
    ]
  },
  {
    id: 'themes-customization',
    title: 'Themes and appearance',
    items: [
      {
        id: 'dashboard-themes',
        question: 'Can I change my dashboard theme?',
        featured: true,
        answer:
          'Open Appearance in your profile to preview a theme before applying it. You can choose light, dark or a faction theme, or follow the guild default.',
        paragraphs: [
          'Faction options include Ultramarines, Blood Angels, Dark Angels, Imperial Fists, Iron Warriors, Alpha Legion, Thousand Sons, Death Guard, Night Lords, World Eaters, Space Wolves, Raven Guard, Salamanders and Black Templars.',
          'Guild leaders can set a default theme in guild settings.'
        ],
        keywords: 'customize customization colours colors scheme preference',
        links: [
          { label: 'Appearance', href: '/profile#appearance', access: 'member' }
        ]
      }
    ]
  },
  {
    id: 'troubleshooting',
    title: 'Troubleshooting',
    items: [
      {
        id: 'missing-data',
        question: 'Why am I seeing “No data” for some metrics?',
        answer:
          'Check the selected season, guild and filters. A performance comparison needs a qualifying battle on that target and a reference average. Historical data can take time to appear after the first sync.',
        paragraphs: [
          'For personal availability, check your player API key in your profile. If several reports fail to load, check service status.'
        ],
        keywords: 'empty dashboard no results missing refresh unavailable',
        links: [statusPage, playerKey]
      },
      {
        id: 'missing-page',
        question: 'Why can’t I see a page or feature?',
        answer:
          'Check that you are in the right guild and your account is linked to the right player. Some features require an officer or leader role, membership of a cluster or access to a feature release. Your guild leadership can check your permissions.',
        keywords: 'restricted roles denied access locked',
        links: [profile]
      }
    ]
  },
  {
    id: 'support-contact',
    title: 'Support and contact',
    items: [
      {
        id: 'support-project',
        question: 'How can I support the project?',
        answer:
          'Use the referral code TEN-05-BID in Warhammer 40,000: Tacticus. You can copy it from the footer. Optional contributions help cover development and hosting costs.',
        keywords: 'coffee patreon donate creator',
        links: [{ label: 'Support the creator', href: '/support-creator' }]
      },
      {
        id: 'report-a-problem',
        question: 'How can I report a bug or request a feature?',
        answer:
          'Contact your guild leaders or the project maintainer in your guild’s Discord channels. Include the page, the steps you took, what you expected and what happened. Leave passwords and API keys out of your report.',
        keywords: 'feedback issue help problem contact',
        links: [
          community,
          statusPage,
          { label: 'Roadmap', href: '/community/roadmap' }
        ]
      },
      {
        id: 'where-to-check-sharing',
        question: 'Where can I check how guild data is shared?',
        answer:
          'Read the raid information and privacy answers under API keys and data sync, or open the privacy policy.',
        links: [
          { label: 'Raid privacy', href: '#raid-privacy' },
          { label: 'Privacy policy', href: '/privacy' }
        ]
      }
    ]
  },
  {
    id: 'calculation-guides',
    title: 'Calculation guides',
    items: [
      {
        id: 'calculation-details',
        question: 'Where can I check the calculations behind a report?',
        answer:
          'Look for the scoring or calculation guide on the report you are using. The comparison group, season and stage can all affect the results.',
        bullets: [
          'Your Stats shows how individual fights contribute to your performance. Leaderboards explain how player rankings and boss records work.',
          'Awards explains which hits count toward medals and how the season total is scored.',
          'Meta Analysis explains how teams are selected. Guild reports cover participation, token usage and guild comparisons.'
        ],
        keywords:
          'how this works methodology formula algorithm leaderboard cluster',
        links: [standings, scoring]
      }
    ]
  }
]

export function searchTerms(text: string) {
  return (
    text
      .normalize('NFKD')
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? []
  )
}
function searchable(item: Question, topic: Topic) {
  return searchTerms(
    [
      topic.title,
      item.question,
      item.answer,
      ...(item.paragraphs ?? []),
      ...(item.bullets ?? []),
      ...(item.steps ?? []),
      item.keywords
    ].join(' ')
  ).join(' ')
}
const index = new Map(
  topics.flatMap((topic) =>
    topic.items.map((item) => [item.id, searchable(item, topic)] as const)
  )
)
export function matchTopics(query: string): Topic[] {
  const words = searchTerms(query)
  if (!words.length) return topics
  return topics.flatMap((topic) => {
    const items = topic.items.filter((item) =>
      words.every((word) => index.get(item.id)?.includes(word))
    )
    return items.length ? [{ ...topic, items }] : []
  })
}
