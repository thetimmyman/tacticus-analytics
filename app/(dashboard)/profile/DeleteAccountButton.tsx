'use client'

import { Button, Spinner } from '@tacticus/ui-kit'

import { useState } from 'react'
import { dbClient } from '@/app/lib/db/client'
import {
  RadixDialog,
  RadixDialogContent,
  RadixDialogHeader,
  RadixDialogTitle,
  RadixDialogDescription,
  RadixDialogFooter,
  RadixDialogTrigger
} from '@tacticus/ui-kit/radix-dialog'
import {
  createError,
  formatErrorForUser
} from '@tacticus/app-core/error-handler'
import { extractErrorMessage } from '@/app/lib/utils/error-message'
import { LinkifiedText } from '@/app/components/ui/LinkifiedText'
import { createComponentLogger } from '@/app/lib/logging/client'
import { AlertTriangle } from 'lucide-react'
const logger = createComponentLogger('profile.DeleteAccountButton')

export default function DeleteAccountButton({ userId }: { userId: string }) {
  const [showConfirm, setShowConfirm] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  const [isDeleting, setIsDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const supabase = dbClient()

  function changeOpen(open: boolean) {
    if (isDeleting) return
    if (!open) {
      setConfirmText('')
      setError(null)
    }
    setShowConfirm(open)
  }

  const handleDelete = async () => {
    if (confirmText !== 'DELETE') {
      const enhancedError = createError(
        'ACCOUNT_DELETE_VALIDATION',
        'Please type DELETE to confirm account deletion',
        { component: 'DeleteAccountButton', action: 'validate_confirmation' }
      )
      const userError = formatErrorForUser(enhancedError)
      setError(userError.displayMessage)
      return
    }

    setIsDeleting(true)
    setError(null)

    // Let the UI update before the async work.
    await new Promise((resolve) => setTimeout(resolve, 50))

    try {
      const response = await fetch('/api/account/delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          userId,
          confirmationPhrase: confirmText
        })
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(extractErrorMessage(data, 'Failed to delete account'))
      }

      await supabase.auth.signOut()
      // Discard this signed-in page and the current application state.
      window.location.replace('/')
    } catch (err) {
      logger.error({ err: err }, 'Account deletion failed:')
      const enhancedError = createError(
        'ACCOUNT_DELETE_FAILED',
        err instanceof Error ? err.message : 'Failed to delete account',
        { component: 'DeleteAccountButton', action: 'delete_account', userId },
        err
      )
      const userError = formatErrorForUser(enhancedError)
      setError(userError.displayMessage)
      setIsDeleting(false)
    }
  }

  return (
    <RadixDialog open={showConfirm} onOpenChange={changeOpen}>
      <RadixDialogTrigger asChild>
        <Button type="button" variant="danger" className="min-h-11 text-sm">
          Delete Account
        </Button>
      </RadixDialogTrigger>
      <RadixDialogContent
        className={isDeleting ? 'max-w-md [&>button]:hidden' : 'max-w-md'}
      >
        <RadixDialogHeader>
          <RadixDialogTitle className="flex items-center gap-2 text-primary-wh40k">
            <AlertTriangle className="size-5 shrink-0" aria-hidden="true" />
            Delete Account
          </RadixDialogTitle>
          <RadixDialogDescription>
            This action cannot be undone. This will permanently delete your
            account on Tacticus Analytics. Your Tacticus game account is
            separate.
          </RadixDialogDescription>
        </RadixDialogHeader>

        <div className="space-y-3">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-(--danger) bg-(--error-bg) p-3 text-sm text-primary-wh40k"
            >
              <LinkifiedText
                text={error}
                linkClassName="text-primary-wh40k underline underline-offset-2"
              />
            </div>
          )}

          {isDeleting && !error ? (
            <div className="p-6 text-center space-y-4">
              <Spinner size="lg" className="h-12 w-12 text-primary-wh40k" />
              <p className="text-secondary-wh40k">Deleting your account…</p>
              <p className="text-sm text-secondary-wh40k">
                Please wait while we process your request.
              </p>
            </div>
          ) : (
            <>
              <div>
                <label
                  htmlFor="confirmDelete"
                  className="block text-sm font-medium text-secondary-wh40k mb-2"
                >
                  Type{' '}
                  <span className="font-mono font-bold text-primary-wh40k">
                    DELETE
                  </span>{' '}
                  to confirm
                </label>
                <input
                  id="confirmDelete"
                  type="text"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value.toUpperCase())}
                  className="input-wh40k min-h-11 w-full"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Type DELETE"
                  disabled={isDeleting}
                  autoFocus
                />
              </div>

              <div className="rounded-lg border border-(--card-border) bg-(--warning-bg) p-3">
                <p className="text-sm font-semibold text-primary-wh40k">
                  You will lose access to
                </p>
                <ul className="mt-1 list-disc space-y-1 pl-4 text-sm text-primary-wh40k">
                  <li>Battle history and statistics</li>
                  <li>Guild membership and assignments</li>
                  <li>Profile settings and preferences</li>
                  <li>Token tracking data</li>
                </ul>
              </div>
            </>
          )}
        </div>

        <RadixDialogFooter>
          <Button
            type="button"
            onClick={() => changeOpen(false)}
            disabled={isDeleting}
            className="min-h-11 text-sm"
            variant="outline"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleDelete}
            disabled={isDeleting || confirmText !== 'DELETE'}
            className="min-h-11 text-sm"
            variant="danger"
          >
            {isDeleting ? 'Deleting account…' : 'Permanently Delete'}
          </Button>
        </RadixDialogFooter>
      </RadixDialogContent>
    </RadixDialog>
  )
}
