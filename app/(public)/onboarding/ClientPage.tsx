'use client'

import Link from 'next/link'
import {
  ArrowLeft,
  ArrowRight,
  KeyRound,
  Map,
  Shield,
  Users
} from 'lucide-react'
import DeleteAccountButton from '@/app/(dashboard)/profile/DeleteAccountButton'

const choiceLinkClass =
  'group flex min-w-0 rounded-xl border border-(--card-border) bg-card-bg p-4 sm:p-5 hover:border-(--primary) hover:bg-(--hover-bg) focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-(--accent) focus-visible:ring-offset-2 focus-visible:ring-offset-(--bg-primary)'

const choices = [
  {
    icon: KeyRound,
    persona: 'I have an invite code',
    title: 'Claim Your Profile',
    body: 'Enter the code and verify your player details to connect your roster entry.',
    action: 'Claim My Profile',
    href: '/onboarding/claim'
  },
  {
    icon: Shield,
    persona: 'I lead a guild',
    title: 'Create Guild or Cluster',
    body: 'Set up one guild or several with your leadership team’s guild and raid API keys.',
    action: 'Launch Leader Setup',
    href: '/onboarding/dashboard'
  },
  {
    icon: Map,
    persona: 'Just looking',
    title: 'Product Roadmap',
    body: 'See what’s planned and what the community has requested.',
    action: 'View Roadmap',
    href: '/community/roadmap'
  }
] as const

export default function OnboardingChoice({ userId }: { userId?: string }) {
  return (
    <div className="mx-auto max-w-4xl text-primary-wh40k">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 text-sm font-medium text-secondary-wh40k">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2 rounded-md hover:text-primary-wh40k"
        >
          <ArrowLeft size={16} aria-hidden="true" /> Go Back
        </Link>
        <Link
          href="/creators"
          className="inline-flex min-h-11 items-center gap-2 rounded-md hover:text-primary-wh40k"
        >
          Open Community <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <header className="mb-5">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Get started with your guild
        </h1>
        <p className="mt-1 text-sm text-secondary-wh40k sm:text-base">
          Connect your player profile or set up a new guild.
        </p>
      </header>

      <div className="grid gap-3 md:grid-cols-2">
        <Link
          href="/onboarding/claim"
          className={`${choiceLinkClass} flex-col gap-4 border-l-4 border-l-(--primary) md:col-span-2 md:flex-row md:items-center md:justify-between`}
        >
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
              <Users aria-hidden="true" className="size-5" />
              <span>I&apos;m in a guild already</span>
              <span className="rounded-md bg-(--bg-secondary) px-2 py-1 text-xs text-secondary-wh40k">
                Most common
              </span>
            </div>
            <h2 className="text-xl font-semibold tracking-tight">
              Join Your Existing Guild
            </h2>
            <p className="max-w-lg text-sm leading-relaxed text-secondary-wh40k">
              Ask an officer for a single-use invite for your roster entry. Have
              your Player API key from the game ready.
            </p>
          </div>
          <span className="flex min-h-11 shrink-0 items-center justify-between gap-3 rounded-lg bg-linear-to-r/srgb from-(--cta-from) to-(--cta-to) px-4 py-2 text-sm font-semibold text-on-cta-wh40k">
            Link My Account <ArrowRight aria-hidden="true" size={17} />
          </span>
        </Link>

        {choices.map(({ icon: Icon, persona, title, body, action, href }) => {
          const wide = href === '/community/roadmap'
          return (
            <Link
              key={href}
              href={href}
              className={`${choiceLinkClass} flex-col justify-between gap-2 ${wide ? 'md:col-span-2 md:flex-row md:items-center' : ''}`}
            >
              <div>
                <div className="flex items-center gap-2 text-sm font-medium text-secondary-wh40k">
                  <Icon size={18} aria-hidden="true" />
                  <span>{persona}</span>
                </div>
                <h2 className="mt-2 text-lg font-semibold tracking-tight">
                  {title}
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-secondary-wh40k">
                  {body}
                </p>
              </div>
              <span className="inline-flex min-h-9 items-center justify-between gap-3 text-sm font-semibold group-hover:underline group-hover:underline-offset-4">
                {action} <ArrowRight aria-hidden="true" size={17} />
              </span>
            </Link>
          )
        })}
      </div>
      {userId && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-(--card-border) pt-4">
          <p className="text-sm text-secondary-wh40k">Account settings</p>
          <DeleteAccountButton userId={userId} />
        </div>
      )}
    </div>
  )
}
