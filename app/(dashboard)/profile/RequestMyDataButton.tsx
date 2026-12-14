'use client'

import { Download, FileCheck2, LoaderCircle } from 'lucide-react'
import { Button, ClientDate } from '@tacticus/ui-kit'
import {
  RadixDialog,
  RadixDialogContent,
  RadixDialogHeader,
  RadixDialogTitle,
  RadixDialogDescription,
  RadixDialogFooter,
  RadixDialogTrigger
} from '@tacticus/ui-kit/radix-dialog'
import { useDataExport } from './useDataExport'

const working = {
  recovering: 'Checking the latest export…',
  creating: 'Requesting your data…',
  checking: 'Preparing your export…'
}

export default function RequestMyDataButton({ local }: { local: boolean }) {
  const { open, changeOpen, state, request, retry, reset } =
    useDataExport(local)
  const inProgress = state.kind === 'creating' || state.kind === 'checking'
  return (
    <RadixDialog open={open} onOpenChange={changeOpen}>
      <RadixDialogTrigger asChild>
        <Button type="button" className="min-h-11 gap-2 text-sm">
          <Download className="size-4 shrink-0" aria-hidden="true" />
          {local ? 'Export Local Profile Data' : 'Request My Data (GDPR)'}
        </Button>
      </RadixDialogTrigger>
      <RadixDialogContent className="max-w-md">
        <RadixDialogHeader>
          <RadixDialogTitle>
            {local ? 'Export local profile data' : 'Get a copy of your data'}
          </RadixDialogTitle>
          <RadixDialogDescription>
            {local
              ? 'Download your profile, roster, achievements, preferences and up to 1,000 linked battles as JSON (up to 8 MiB). Local identity claims are unverified. Credentials are excluded.'
              : 'Request your personal data under GDPR Article 15. The JSON file includes your profile, guild memberships and battle history.'}
          </RadixDialogDescription>
        </RadixDialogHeader>
        {state.kind === 'idle' && (
          <p className="text-sm">
            Your download link expires seven days after the export is ready.
            Keep it private.
          </p>
        )}
        {'message' in state && (
          <p
            role="alert"
            className="rounded-lg border border-(--card-border) bg-(--warning-bg) p-3 text-sm"
          >
            {state.message}
          </p>
        )}
        {(state.kind === 'recovering' ||
          state.kind === 'creating' ||
          state.kind === 'checking') && (
          <div role="status" className="space-y-1 text-sm">
            <p className="flex items-center gap-2 font-semibold">
              <LoaderCircle
                aria-hidden="true"
                className="size-4 motion-safe:animate-spin"
              />
              {working[state.kind]}
            </p>
            {inProgress && (
              <p className="text-secondary-wh40k">
                {local
                  ? 'You can close this dialog and check the latest export here later.'
                  : 'You can close this dialog. Reopen it on this page to check the same request before leaving or refreshing.'}
              </p>
            )}
          </div>
        )}
        {state.kind === 'ready' && (
          <div className="space-y-3 text-sm">
            <p role="status" className="flex items-center gap-2 font-semibold">
              <FileCheck2 aria-hidden="true" className="size-5" /> Your data
              export is ready.
            </p>
            <a
              href={state.href}
              target={local ? undefined : '_blank'}
              download={local ? 'local-profile-data.json' : undefined}
              rel="noopener noreferrer"
              className="no-transition flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-accent-wh40k px-4 py-2 font-semibold text-on-accent-wh40k hover:inset-ring-2"
            >
              <Download aria-hidden="true" className="size-4" />
              Download JSON
            </a>
            <p className="text-sm text-secondary-wh40k">
              {local
                ? 'Requires this workspace session.'
                : 'Keep this link private.'}{' '}
              {state.expiresAt &&
                Number.isFinite(Date.parse(state.expiresAt)) && (
                  <>
                    Expires <ClientDate date={state.expiresAt} format="full" />.
                  </>
                )}
            </p>
          </div>
        )}
        <RadixDialogFooter>
          <Button
            type="button"
            className="min-h-11 text-sm"
            variant="outline"
            onClick={() => changeOpen(false)}
          >
            {state.kind === 'idle' ? 'Cancel' : 'Done'}
          </Button>
          {(state.kind === 'idle' || state.kind === 'createError') && (
            <Button
              type="button"
              onClick={() => void request()}
              className="min-h-11 text-sm"
            >
              {state.kind === 'idle' ? 'Request My Data' : 'Try again'}
            </Button>
          )}
          {(state.kind === 'recoverError' || state.kind === 'checkError') && (
            <Button type="button" className="min-h-11 text-sm" onClick={retry}>
              Check again
            </Button>
          )}
          {(state.kind === 'ready' ||
            state.kind === 'expired' ||
            state.kind === 'failed') && (
            <Button
              type="button"
              variant="outline"
              className="min-h-11 text-sm"
              onClick={reset}
            >
              New export
            </Button>
          )}
        </RadixDialogFooter>
      </RadixDialogContent>
    </RadixDialog>
  )
}
