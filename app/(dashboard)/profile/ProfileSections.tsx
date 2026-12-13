'use client'

import {
  createContext,
  useMemo,
  useReducer,
  useCallback,
  useEffect,
  useState,
  type ReactNode
} from 'react'
import { PageTabsSubnav } from '@/app/components/navigation/PageTabsSubnav'

// Retained tab panels keep their drafts. Only re-read role activity after a
// confirmed change to the member's team list.
export const ProfileMentions = createContext<{
  revision: number
  refresh: () => void
}>({ revision: 0, refresh: () => {} })

const sections = [
  { value: 'overview', label: 'Overview', shortLabel: 'Profile' },
  { value: 'game', label: 'Game & alerts', shortLabel: 'Game' },
  { value: 'appearance', label: 'Themes', shortLabel: 'Themes' },
  { value: 'access', label: 'Account access', shortLabel: 'Access' },
  { value: 'privacy', label: 'Privacy & data', shortLabel: 'Privacy' }
] as const
type Section = (typeof sections)[number]['value']
type Props = Record<Section, ReactNode> & { linkRequired?: boolean }

function resolveTarget(target: string): Section | undefined {
  switch (target) {
    case 'api-key':
      return 'overview'
    case 'connected-accounts':
    case 'two-factor':
    case 'connected-apps':
      return 'access'
    default:
      return sections.find((s) => s.value === target)?.value
  }
}

export function ProfileSections(props: Props) {
  const [revision, refresh] = useReducer((value: number) => value + 1, 0)
  const mentions = useMemo(() => ({ revision, refresh }), [revision])
  const hasAccess = !!props.access
  const start = props.linkRequired && hasAccess ? 'access' : 'overview'
  const [active, setActive] = useState<Section>(start)
  const [opened, keep] = useState<Section[]>([start])
  const available = sections.filter((s) => s.value !== 'access' || hasAccess)
  const selected = active === 'access' && !hasAccess ? 'overview' : active
  const activate = useCallback(
    (view: Section) => {
      const section = view === 'access' && !hasAccess ? 'overview' : view
      setActive(section)
      keep((prev) => (prev.includes(section) ? prev : [...prev, section]))
    },
    [hasAccess]
  )
  useEffect(() => {
    let request = 0
    function open(target: string) {
      const section = resolveTarget(target)
      if (!section) return
      activate(section)
      cancelAnimationFrame(request)
      request = requestAnimationFrame(() => {
        const node = document.getElementById(target)
        if (!node || node.closest('[hidden]')) return
        node.scrollIntoView?.({ block: 'nearest' })
        node.focus({ preventScroll: true })
      })
    }
    const sync = () => open(window.location.hash.slice(1) || start)
    // Next can navigate to a same-page fragment via pushState, without
    // dispatching hashchange. Reveal its panel before the browser scrolls.
    function follow(event: MouseEvent) {
      if (
        event.button !== 0 ||
        event.ctrlKey ||
        event.shiftKey ||
        event.metaKey ||
        event.altKey ||
        !(event.target instanceof Element)
      )
        return
      const link = event.target.closest('a[href]')
      if (
        !(link instanceof HTMLAnchorElement) ||
        link.target === '_blank' ||
        link.download
      )
        return
      const url = new URL(link.href, location.href)
      if (
        url.origin === location.origin &&
        url.pathname === location.pathname &&
        url.hash
      )
        open(url.hash.slice(1))
    }
    if (location.hash && !props.linkRequired) sync()
    window.addEventListener('popstate', sync)
    window.addEventListener('hashchange', sync)
    document.addEventListener('click', follow, true)
    return () => {
      window.removeEventListener('popstate', sync)
      window.removeEventListener('hashchange', sync)
      document.removeEventListener('click', follow, true)
      cancelAnimationFrame(request)
    }
  }, [activate, start, props.linkRequired])

  function change(value: string) {
    const next = resolveTarget(value)
    if (!next || next === selected) return
    history.pushState(history.state, '', '#' + next)
    activate(next)
  }
  return (
    <ProfileMentions.Provider value={mentions}>
      <PageTabsSubnav
        value={selected}
        ariaLabel="Profile settings"
        onValueChange={change}
        className="max-sm:[&_nav]:space-x-0 max-sm:[&_button]:min-w-11 max-sm:[&_button]:px-1"
        tabs={available.map((item) => ({
          ...item,
          id: 'profile-tab-' + item.value,
          controls: item.value
        }))}
      />
      {available.map(({ value }) => (
        <div
          key={value}
          hidden={selected !== value}
          role="tabpanel"
          id={value}
          aria-labelledby={'profile-tab-' + value}
          tabIndex={-1}
          className="min-w-0 scroll-mt-20 space-y-(--kit-gap) rounded-lg focus-visible:outline-2 focus-visible:outline-(--primary)"
        >
          {/* Retain drafts, but leave a theme preview when its tab closes. */}
          {(selected === value ||
            (value !== 'appearance' && opened.includes(value))) &&
            props[value]}
        </div>
      ))}
    </ProfileMentions.Provider>
  )
}
