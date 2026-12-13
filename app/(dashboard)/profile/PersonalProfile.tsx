import type { ReactNode } from 'react'
import type { ProfileDetails } from './ProfileHeader'
import Link from 'next/link'
import { ProfileHeader } from './ProfileHeader'
import { ProfileSections } from './ProfileSections'
import DeleteAccountButton from './DeleteAccountButton'
import RequestMyDataButton from './RequestMyDataButton'
import BossFavorites from '@/app/components/BossFavorites'
import { MetaTeamMembership } from './MetaTeamMembership'
import ThemePreviewPanel from '@/app/components/ThemePreviewPanel'
import OAuthAccountLink from '@/app/components/auth/OAuthAccountLink'
import MfaEnrollment from '@/app/components/auth/MfaEnrollment'
import LinkRequiredNudge from '@/app/components/auth/LinkRequiredNudge'
import { WinterThemeSection } from './WinterThemeSection'
import { BossEasterEggSection } from './BossEasterEggSection'
import { TokenAlertSettings } from './TokenAlertSettings'
import { ConnectedAppsPanel } from './ConnectedAppsPanel'
import { Panel } from '@tacticus/ui-kit'

interface Props {
  details: ProfileDetails
  userId: string
  guildCode: string | null
  theme?: string | null
  linkRequired: boolean
  googleAuth: boolean
  returnTo?: string
  overview: ReactNode
}

export function PersonalProfile({
  details,
  userId,
  guildCode,
  theme,
  linkRequired,
  googleAuth,
  returnTo,
  overview
}: Props) {
  const desktopMode = details.local
  const isOAuthEnabled = details.canLink || googleAuth
  return (
    <div className="mx-auto min-w-0 max-w-6xl space-y-(--kit-gap) text-primary-wh40k">
      <LinkRequiredNudge active={linkRequired} />
      <ProfileHeader details={details} />
      {linkRequired && (
        <a
          href="#connected-accounts"
          className="inline-flex min-h-11 items-center text-sm font-semibold underline"
        >
          Link Discord to continue
        </a>
      )}
      <ProfileSections
        linkRequired={linkRequired}
        overview={overview}
        game={
          <>
            <BossFavorites
              local={desktopMode}
              playerId={details.playerId ?? ''}
              guildCode={guildCode ?? ''}
            />
            <div className="grid min-w-0 items-start gap-(--kit-gap) xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
              {!desktopMode && <TokenAlertSettings />}
              <MetaTeamMembership
                userId={userId}
                guildCode={guildCode}
                local={desktopMode}
              />
            </div>
          </>
        }
        appearance={
          <>
            <Panel>
              <ThemePreviewPanel currentTheme={theme || guildCode || 'dark'} />
            </Panel>
            <WinterThemeSection />
            <BossEasterEggSection />
          </>
        }
        access={
          desktopMode ? null : (
            <>
              {isOAuthEnabled && (
                <Panel
                  title="Connected accounts"
                  id="connected-accounts"
                  headingLevel={2}
                  tabIndex={-1}
                  className="scroll-mt-20"
                >
                  {linkRequired && (
                    <div
                      role="alert"
                      className="mb-3 rounded-lg border border-(--card-border) bg-(--warning-bg) p-3 text-sm"
                    >
                      <p className="font-semibold">
                        Connect Discord to continue.
                      </p>
                      <p className="mt-1 wrap-anywhere">
                        After linking, you’ll return to the page you requested.
                      </p>
                    </div>
                  )}
                  <div
                    className={`grid min-w-0 gap-(--kit-gap) ${details.canLink && googleAuth ? 'xl:grid-cols-2' : ''}`}
                  >
                    {details.canLink && (
                      <OAuthAccountLink
                        provider="discord"
                        isLinked={!!details.discordLinked}
                        displayName={details.discord ?? null}
                        profileRedirect={returnTo || '/home'}
                      />
                    )}
                    {googleAuth && (
                      <OAuthAccountLink
                        provider="google"
                        isLinked={false}
                        displayName={null}
                        profileRedirect={returnTo || '/home'}
                      />
                    )}
                  </div>
                </Panel>
              )}
              <div className="grid min-w-0 gap-(--kit-gap) xl:grid-cols-2 xl:items-start">
                <MfaEnrollment />
                <div className="min-w-0 space-y-(--kit-gap)">
                  <Panel>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="text-base font-semibold">Password</h2>
                      <Link
                        href="/profile/change-password"
                        className="inline-flex min-h-11 items-center rounded-lg border border-(--card-border) px-3 text-sm font-semibold hover:bg-(--hover-bg)"
                      >
                        Change password
                      </Link>
                    </div>
                  </Panel>
                  <ConnectedAppsPanel />
                </div>
              </div>
            </>
          )
        }
        privacy={
          <div
            className={
              desktopMode ? '' : 'grid min-w-0 gap-(--kit-gap) lg:grid-cols-2'
            }
          >
            <Panel
              title={desktopMode ? 'Local workspace data' : 'Your data'}
              headingLevel={2}
            >
              <p className="mb-3 text-sm text-secondary-wh40k">
                {desktopMode
                  ? 'Export data from this workspace. Local display aliases and game identity claims are unverified. The file excludes credentials.'
                  : 'Download a JSON copy of your personal data, including your profile, guild memberships and battle history.'}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <RequestMyDataButton local={desktopMode} />
                {!desktopMode && (
                  <Link
                    href="/privacy-rights"
                    className="inline-flex min-h-11 items-center px-2 text-sm font-medium underline underline-offset-2"
                  >
                    Your privacy rights
                  </Link>
                )}
              </div>
              {desktopMode && (
                <p className="mt-3 text-sm text-secondary-wh40k">
                  To delete a hosted account, sign in to the web app and open
                  Privacy &amp; data in your profile.
                </p>
              )}
            </Panel>
            {!desktopMode && (
              <Panel
                title="Delete account"
                headingLevel={2}
                className="border-(--danger)/50"
              >
                <p className="mb-3 text-sm text-secondary-wh40k">
                  Permanently delete your Tacticus Analytics account. Export
                  your data first if you want to keep a copy.
                </p>
                <DeleteAccountButton userId={userId} />
              </Panel>
            )}
          </div>
        }
      />
    </div>
  )
}
