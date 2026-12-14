'use client'
import { useEffect, useId, useRef, useState } from 'react'
import { FilterBar } from '@/app/components/ui/FilterBar'
import { YouTubeIcon } from '@/app/components/icons/YouTubeIcon'
import { TikTokIcon } from '@/app/components/icons/TikTokIcon'
import { GoogleSheetsIcon } from '@/app/components/icons/GoogleSheetsIcon'
import { DiscordIcon } from '@/app/components/icons/DiscordIcon'
import { GitHubIcon } from '@/app/components/icons/GitHubIcon'
import {
  Bookmark,
  Code2,
  ArrowUpRight,
  Search,
  Table2,
  Film,
  Globe,
  MessageCircle
} from 'lucide-react'

export type LinkType =
  | 'youtube'
  | 'tiktok'
  | 'sheets'
  | 'sheets2'
  | 'website'
  | 'github'
  | 'reddit'
  | 'discord'

type ResourceLink = {
  type: LinkType
  url: string
  label?: string
}

type ResourceEntry = {
  name: string
  description: string
  links: ResourceLink[]
}

// Every style states its fill and its label together. Brand fills are dark
// tiers with a white label (4.5:1 or better at both stops, and on hover, where
// the fill darkens); the website style uses the theme's on-primary pair.
// Hover never brightens: the global link rule is switched off so a white label
// does not lose contrast on a lighter fill.
export const LINK_BUTTON_CLASS: Record<LinkType, string> = {
  youtube:
    'bg-linear-to-r from-red-700 to-red-600 hover:from-red-800 hover:to-red-700 border-red-500/50 text-white',
  tiktok:
    'bg-linear-to-r from-zinc-950 to-zinc-800 hover:from-black hover:to-zinc-900 border-zinc-600 text-white',
  sheets:
    'bg-linear-to-r from-green-800 to-green-700 hover:from-green-900 hover:to-green-800 border-green-600/50 text-white',
  sheets2:
    'bg-linear-to-r from-green-800 to-green-700 hover:from-green-900 hover:to-green-800 border-green-600/50 text-white',
  website:
    'bg-primary-wh40k hover:bg-accent-wh40k border-primary-wh40k hover:border-accent-wh40k text-on-primary-wh40k hover:text-on-accent-wh40k',
  github:
    'bg-linear-to-r from-slate-900 to-slate-700 hover:from-slate-950 hover:to-slate-800 border-slate-500 text-white',
  reddit:
    'bg-linear-to-r from-orange-800 to-orange-700 hover:from-orange-900 hover:to-orange-800 border-orange-600/50 text-white',
  discord:
    'bg-linear-to-r from-indigo-700 to-indigo-600 hover:from-indigo-800 hover:to-indigo-700 border-indigo-500/50 text-white'
}

// Focus: a white ring between two black bands, so it shows on dark and light
// cards and on any fill; hover lifts, and reduced motion keeps the button still.
// no-transition: the website style changes fill and label together on hover,
// and two fades toward opposite ends cross at about 1:1 mid-way.
const LINK_BUTTON_BASE =
  'inline-flex items-center justify-center min-h-11 min-w-11 max-w-full wrap-anywhere px-3 py-1.5 text-sm font-bold rounded-lg border no-transition hover:filter-none hover:-translate-y-0.5 hover:shadow-lg motion-reduce:hover:translate-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-white focus-visible:shadow-[0_0_0_6px_black]'

const LINK_DEFAULT_LABEL: Record<LinkType, string> = {
  youtube: 'YouTube',
  tiktok: 'TikTok',
  sheets: 'T.A.C.T.I.U.S',
  sheets2: 'Planner',
  website: 'Website',
  github: 'GitHub',
  reddit: 'Reddit',
  discord: 'Discord'
}

function LinkIcon({ type }: { type: LinkType }) {
  switch (type) {
    case 'youtube':
      return <YouTubeIcon className="w-4 h-4 mr-2" />
    case 'tiktok':
      return <TikTokIcon className="w-4 h-4 mr-2" />
    case 'sheets':
    case 'sheets2':
      return <GoogleSheetsIcon className="w-4 h-4 mr-2" />
    case 'website':
      return <Globe className="w-4 h-4 mr-2" />
    case 'github':
      return <GitHubIcon className="w-4 h-4 mr-2" />
    case 'reddit':
      return <MessageCircle className="w-4 h-4 mr-2" />
    case 'discord':
      return <DiscordIcon className="w-4 h-4 mr-2" />
  }
}

const officialResources: ResourceEntry[] = [
  {
    name: 'TACTICUS GAME',
    description: 'Official game website',
    links: [
      {
        type: 'website',
        url: 'https://tacticusgame.com/',
        label: 'Official Site'
      }
    ]
  },
  {
    name: 'TACTICUS STORE',
    description: 'Official merchandise and rewards hub',
    links: [
      {
        type: 'website',
        url: 'https://hub.tacticusgame.com/',
        label: 'Store'
      }
    ]
  },
  {
    name: 'TACTICUS DISCORD',
    description: 'Official community Discord server',
    links: [
      {
        type: 'discord',
        url: 'https://discord.com/invite/tacticus-874393406531596419'
      }
    ]
  }
]

const clusterCreators: ResourceEntry[] = [
  {
    name: 'NANDI',
    description: 'Tacticus content creator and strategy expert',
    links: [{ type: 'youtube', url: 'https://www.youtube.com/@Nandi40k' }]
  },
  {
    name: 'THECORPSEEMPEROR',
    description: 'Guild raid specialist and tactical analysis',
    links: [
      {
        type: 'youtube',
        url: 'https://www.youtube.com/@TheCorpseEmperor40k'
      },
      { type: 'tiktok', url: 'https://www.tiktok.com/@thecorpseemperor' }
    ]
  },
  {
    name: 'TOWEN',
    description: 'Battle strategies and unit optimization',
    links: [
      {
        type: 'sheets',
        url: 'https://docs.google.com/spreadsheets/d/1al2IWwvTP3QOhHtfr6P8stdlA48ED4JFrtK8wDKznrk/edit?gid=1786019917'
      }
    ]
  },
  {
    name: 'TABLETHETABLE',
    description: 'Tacticus guides and tier lists',
    links: [
      {
        type: 'website',
        url: 'https://www.tacticustable.com/',
        label: 'Tacticus Table'
      }
    ]
  }
]

const communityCreators: ResourceEntry[] = [
  {
    name: 'HOMINA',
    description: 'Discord bot for guild management and analytics',
    links: [
      {
        type: 'github',
        url: 'https://github.com/sigubrat/Homina'
      }
    ]
  },
  {
    name: 'TACTICUS PLANNER',
    description: 'Planning and roster optimization tools',
    links: [
      {
        type: 'website',
        url: 'https://tacticusplanner.app/',
        label: 'Tacticus Planner'
      }
    ]
  },
  {
    name: 'TERMINUS MAXIMUS',
    description: 'Tacticus tools, analysis, and guild raid infographics',
    links: [
      {
        type: 'website',
        url: 'https://terminusmaximus.com'
      },
      {
        type: 'reddit',
        url: 'https://www.reddit.com/user/Terminus_Maximus/submitted/'
      }
    ]
  },
  {
    name: 'DBPREACHER',
    description: 'Tacticus gameplay videos and tutorials',
    links: [
      {
        type: 'youtube',
        url: 'https://www.youtube.com/channel/UCH1LnWpEBQkT8zIYIeKazlw'
      },
      {
        type: 'sheets2',
        url: 'https://docs.google.com/spreadsheets/d/1YKUtgG4TNCNmhSZQaZ_aEXS3EzCfXzPW_V0w7zld6Dw/edit?gid=1809623018#gid=1809623018'
      }
    ]
  },
  {
    name: 'TACTIFUCHS',
    description: 'Mostly analyzing in game economics and characters',
    links: [
      {
        type: 'youtube',
        url: 'https://youtube.com/@tactifuchs?si=a_ST3RSDc3KCHXKN'
      }
    ]
  },
  {
    name: 'TACTICUS CODEX',
    description: 'Game database and reference',
    links: [
      {
        type: 'website',
        url: 'https://www.tacticuscodex.com/'
      }
    ]
  },
  {
    name: 'TACTICUS WIKI',
    description: 'Community-driven wiki and game guides',
    links: [
      {
        type: 'website',
        url: 'https://tacticus.wiki.gg/'
      }
    ]
  },
  {
    name: 'TACTICUS DB',
    description: 'Community database for Tacticus stats and references',
    links: [
      {
        type: 'website',
        url: 'https://tacticusdb.com/'
      }
    ]
  },
  {
    name: 'AHRIMAN',
    description: 'Roster and raid planning companion',
    links: [
      {
        type: 'website',
        url: 'https://ahriman.app'
      }
    ]
  },
  {
    name: 'RAIDMAN REPLAYS',
    description: 'Guild raid replay browser',
    links: [
      {
        type: 'website',
        url: 'https://tacticus-raidman.com'
      }
    ]
  },
  {
    name: 'SIMULATOR',
    description: 'Tacticus battle simulator',
    links: [
      {
        type: 'website',
        url: 'https://tacticussim.com/'
      }
    ]
  },
  {
    name: 'GW TILE MAPPING',
    description: 'Interactive map tool for Guild War tile planning and layouts',
    links: [
      {
        type: 'website',
        url: 'https://lpzie2.github.io/tacticus-gw-tile-mapping/',
        label: 'Tile Map'
      }
    ]
  },
  {
    name: 'GW TOKEN CHECKER',
    description:
      'Quickly track and verify Guild War token usage and player counts',
    links: [
      {
        type: 'website',
        url: 'https://lpzie2.github.io/tacticus-gw-token-checker/',
        label: 'Token Checker'
      }
    ]
  },
  {
    name: 'PAINHAWK',
    description:
      'Guild raid replays, mythic quest walkthroughs, and game mechanics breakdowns',
    links: [{ type: 'youtube', url: 'https://www.youtube.com/@Painhawk' }]
  },
  {
    name: 'CPUNERD',
    description: 'Tacticus Planner guides and tutorials',
    links: [{ type: 'youtube', url: 'https://www.youtube.com/@cpunerd-ch' }]
  },
  {
    name: 'DEADMYTH GAMING',
    description: 'Tacticus content creator',
    links: [
      {
        type: 'youtube',
        url: 'https://www.youtube.com/@DeadMyth-Gaming'
      }
    ]
  },
  {
    name: 'NOX TEMPEST',
    description: 'Tacticus content creator',
    links: [{ type: 'youtube', url: 'https://www.youtube.com/@noxtempest' }]
  },
  {
    name: 'LORD KRAETOR',
    description: 'Tacticus content creator',
    links: [{ type: 'youtube', url: 'https://www.youtube.com/@LordKraetor' }]
  },
  {
    name: 'LORD BUZZKILLINGTON',
    description: 'Tacticus content creator',
    links: [
      {
        type: 'youtube',
        url: 'https://www.youtube.com/@LordBuzzKillington'
      }
    ]
  },
  {
    name: 'NELSHIRAI',
    description: 'Tacticus content creator (Spanish-language)',
    links: [
      {
        type: 'youtube',
        url: 'https://www.youtube.com/@nelshirai-jw8wj'
      }
    ]
  }
]

const groups = [
  { title: 'Official resources', entries: officialResources },
  { title: 'Featured creators', entries: clusterCreators },
  { title: 'Community resources', entries: communityCreators }
]

const types = [
  { key: 'all', label: 'All types' },
  { key: 'official', label: 'Official' },
  { key: 'videos', label: 'Videos' },
  { key: 'tools', label: 'Sites and tools' },
  { key: 'social', label: 'Social' }
] as const

type Category = (typeof types)[number]['key']
function category(type: LinkType): Category {
  if (type === 'youtube' || type === 'tiktok') return 'videos'
  if (type === 'reddit' || type === 'discord') return 'social'
  return 'tools'
}

function matches(entry: ResourceEntry, term: string, filter: string) {
  if (filter === 'official' && !officialResources.includes(entry)) return false
  if (
    filter !== 'all' &&
    filter !== 'official' &&
    !entry.links.some((link) => category(link.type) === filter)
  )
    return false
  const fields = [
    entry.name,
    entry.description,
    ...entry.links.flatMap((link) => [
      LINK_DEFAULT_LABEL[link.type],
      link.label,
      link.type.startsWith('sheets') ? 'Google Sheets' : ''
    ])
  ]
    .join(' ')
    .toLowerCase()
  return term
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .every((word) => fields.includes(word))
}

const validNames = new Set(
  groups.flatMap((group) => group.entries.map((entry) => entry.name))
)
const savedKey = 'ta:saved-resources'
function readSaved() {
  const raw: unknown = JSON.parse(window.localStorage.getItem(savedKey) ?? '[]')
  return new Set<string>(
    Array.isArray(raw)
      ? raw.filter(
          (name): name is string =>
            typeof name === 'string' && validNames.has(name)
        )
      : []
  )
}

function useSavedResources() {
  const [saved, setSaved] = useState(() => new Set<string>())
  const [temporary, setTemporary] = useState(false)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    function load() {
      try {
        setSaved(readSaved())
      } catch {
        setTemporary(true)
      }
    }
    load()
    setReady(true)
    function sync(event: StorageEvent) {
      if (!event.key || event.key === savedKey) load()
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  function toggle(name: string) {
    const next = new Set(saved)
    if (next.has(name)) next.delete(name)
    else next.add(name)
    setSaved(next)
    try {
      window.localStorage.setItem(savedKey, JSON.stringify([...next]))
      setTemporary(false)
    } catch {
      setTemporary(true)
    }
  }
  return { saved, temporary, toggle, ready }
}

function ResourceLinkButton({
  link,
  name
}: {
  link: ResourceLink
  name: string
}) {
  const label = link.label ?? LINK_DEFAULT_LABEL[link.type]
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label + ' · ' + name + ' (opens in a new tab)'}
      className={LINK_BUTTON_BASE + ' ' + LINK_BUTTON_CLASS[link.type]}
    >
      <span aria-hidden="true" className="shrink-0">
        <LinkIcon type={link.type} />
      </span>
      {label}
      <ArrowUpRight className="ml-1.5 size-3.5 shrink-0" aria-hidden="true" />
    </a>
  )
}

function ResourceIcon({ type }: { type: LinkType }) {
  const badge =
    'grid size-11 shrink-0 place-items-center rounded-xl bg-linear-to-br '
  if (category(type) === 'videos')
    return (
      <div aria-hidden="true" className={badge + 'from-red-500 to-red-700'}>
        <Film className="h-7 w-7 text-white" />
      </div>
    )
  const [Icon, color] =
    type === 'discord'
      ? [MessageCircle, 'from-indigo-600 to-indigo-800']
      : type === 'github'
        ? [Code2, 'from-slate-600 to-slate-800']
        : type.startsWith('sheets')
          ? [Table2, 'from-green-700 to-green-900']
          : [Globe, 'from-sky-600 to-blue-800']
  return (
    <div aria-hidden="true" className={badge + color}>
      <Icon className="size-6 text-white" />
    </div>
  )
}

function ResourceCard({
  entry,
  chosen,
  ready,
  onSave
}: {
  entry: ResourceEntry
  chosen: boolean
  ready: boolean
  onSave: () => void
}) {
  const id = useId()
  return (
    <article
      aria-labelledby={id}
      className="flex min-w-0 flex-col gap-2 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad) focus-within:border-(--accent)"
    >
      <div className="flex min-w-0 items-start gap-2">
        <ResourceIcon type={entry.links[0]?.type ?? 'website'} />
        <div className="min-w-0 flex-1 space-y-1 wrap-anywhere">
          <h3
            id={id}
            className="text-lg font-bold leading-tight tracking-tight text-primary-wh40k"
          >
            {entry.name}
          </h3>
          <p className="text-sm leading-snug text-secondary-wh40k">
            {entry.description}
          </p>
        </div>
        <button
          type="button"
          aria-label={
            (chosen ? 'Remove ' : 'Save ') +
            entry.name +
            (chosen ? ' from saved resources' : ' on this device')
          }
          title={chosen ? 'Remove from saved resources' : 'Save on this device'}
          disabled={!ready}
          onClick={onSave}
          className={
            'grid size-11 shrink-0 place-items-center rounded-lg hover:bg-(--hover-bg) ' +
            (chosen ? 'text-(--accent)' : 'text-secondary-wh40k')
          }
        >
          <Bookmark
            className={'size-5 ' + (chosen ? 'fill-current' : '')}
            aria-hidden="true"
          />
        </button>
      </div>
      <div className="mt-auto flex min-w-0 flex-wrap gap-2">
        {entry.links.map((link) => (
          <ResourceLinkButton link={link} name={entry.name} key={link.url} />
        ))}
      </div>
    </article>
  )
}

export function ContentCreators() {
  const input = useRef<HTMLInputElement>(null)
  const savedButton = useRef<HTMLButtonElement>(null)
  const [query, search] = useState('')
  const [filter, select] = useState('all')
  const [onlySaved, toggleFilter] = useState(false)
  const { saved, temporary, toggle, ready } = useSavedResources()
  const shown = groups
    .map((group) => ({
      ...group,
      entries: group.entries.filter(
        (entry) =>
          (!onlySaved || saved.has(entry.name)) && matches(entry, query, filter)
      )
    }))
    .filter((group) => group.entries.length)
  const count = shown.reduce((sum, group) => sum + group.entries.length, 0)
  const active = [query.trim(), filter !== 'all', onlySaved].filter(
    Boolean
  ).length
  function reset() {
    search('')
    select('all')
    toggleFilter(false)
    input.current?.focus()
  }
  return (
    <div className="min-w-0 space-y-4">
      <div className="rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad)">
        <FilterBar
          inlineSearch
          search={
            <div className="relative min-w-0 flex-[2_1_15rem] max-sm:basis-full">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-secondary-wh40k"
                aria-hidden="true"
              />
              <input
                type="search"
                ref={input}
                value={query}
                onChange={(event) => search(event.currentTarget.value)}
                className="min-h-11 w-full min-w-0 rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) pr-2 pl-10 text-base placeholder:text-secondary-wh40k sm:text-sm"
                aria-label="Search creators and resources"
                placeholder="Name, topic or platform"
              />
            </div>
          }
          primaryFilters={
            <>
              <select
                value={filter}
                aria-label="Resource type"
                onChange={(event) => select(event.currentTarget.value)}
                className="min-h-11 min-w-0 flex-[1_1_9rem] rounded-lg border border-(--card-border) bg-(--dropdown-bg-solid) px-2 text-sm sm:max-w-52 [--select-arrow-space:1.5rem] [background-size:16px_16px] [background-position:right_4px_center]"
              >
                {types.map((option) => (
                  <option key={option.key} value={option.key}>
                    {option.label}
                  </option>
                ))}
              </select>
              <button
                ref={savedButton}
                type="button"
                aria-pressed={onlySaved}
                disabled={!ready}
                onClick={() => toggleFilter((value) => !value)}
                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-(--card-border) px-2 text-sm font-semibold tabular-nums hover:bg-(--hover-bg) aria-pressed:border-(--accent) aria-pressed:bg-(--hover-bg)"
              >
                <Bookmark
                  className={'size-4 ' + (onlySaved ? 'fill-current' : '')}
                  aria-hidden="true"
                />
                Saved {saved.size}
              </button>
            </>
          }
          activeCount={active}
          onReset={reset}
          resultCount={
            <>
              {count} of {validNames.size} resources ·{' '}
              {temporary
                ? 'Changes apply only for this visit.'
                : 'Bookmarks stay in this browser.'}
            </>
          }
        />
      </div>
      {!count && (
        <div className="space-y-1 rounded-xl border border-(--card-border) bg-(--card-bg) p-(--kit-pad)">
          <h2 className="font-bold">
            {onlySaved && !saved.size
              ? 'No saved resources'
              : 'No matching resources'}
          </h2>
          <p className="text-sm text-secondary-wh40k">
            {onlySaved && !saved.size
              ? 'Use the bookmark on a creator or tool to save it here.'
              : 'Try a shorter search or another type.'}
          </p>
          <button
            className="min-h-11 rounded-lg px-2 text-sm font-semibold text-(--accent) hover:bg-(--hover-bg)"
            onClick={reset}
            type="button"
          >
            Show all resources
          </button>
        </div>
      )}
      {shown.map((group) => (
        <section
          key={group.title}
          aria-label={group.title}
          className="min-w-0 space-y-2"
        >
          <h2 className="flex items-baseline gap-2 text-base font-bold tracking-tight">
            {group.title}
            <span className="text-sm font-normal text-secondary-wh40k tabular-nums">
              {group.entries.length}
            </span>
          </h2>
          <div
            className={
              'grid min-w-0 gap-(--kit-gap) sm:grid-cols-2 ' +
              (group.entries.length === 4 || group.entries.length === 2
                ? ''
                : 'lg:grid-cols-3')
            }
          >
            {group.entries.map((entry) => (
              <ResourceCard
                key={entry.name}
                entry={entry}
                chosen={saved.has(entry.name)}
                ready={ready}
                onSave={() => {
                  toggle(entry.name)
                  if (onlySaved) savedButton.current?.focus()
                }}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
