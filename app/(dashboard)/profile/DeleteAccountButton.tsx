'use client'

import { Spinner } from '@tacticus/ui-kit'

import { useState } from 'react'
import { dbClient } from '@/app/lib/db/client'
import {
  RadixDialog,
  RadixDialogContent,
  RadixDialogHeader,
  RadixDialogTitle,
  RadixDialogDescription,
  RadixDialogFooter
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
      window.location.href = '/'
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
    <>
      <button
        onClick={() => setShowConfirm(true)}
        className="inline-flex min-h-11 items-center rounded-lg border border-(--danger)/60 px-3 text-sm font-semibold text-primary-wh40k hover:bg-(--danger)/10"
      >
        Delete Account
      </button>

      <RadixDialog
        open={showConfirm}
        onOpenChange={(open) => !isDeleting && setShowConfirm(open)}
      >
        <RadixDialogContent className="max-w-md max-h-[90dvh] overflow-y-auto">
          <RadixDialogHeader>
            <RadixDialogTitle className="flex items-center gap-2 text-primary-wh40k">
              <AlertTriangle className="h-5 w-5" />
              Delete Account
            </RadixDialogTitle>
            <RadixDialogDescription>
              This action cannot be undone. This will permanently delete your
              account and remove all your data from our servers.
            </RadixDialogDescription>
          </RadixDialogHeader>

          <div className="my-3 space-y-4">
            {error && (
              <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-sm text-sm text-primary-wh40k">
                <LinkifiedText
                  text={error}
                  linkClassName="text-primary-wh40k underline underline-offset-2"
                />
              </div>
            )}

            {isDeleting && !error ? (
              <div className="p-6 text-center space-y-4">
                <Spinner size="lg" className="h-12 w-12 text-red-500" />
                <p className="text-secondary-wh40k">
                  Deleting your account and all associated data...
                </p>
                <p className="text-sm text-(--text-tertiary)">
                  Please wait, this may take a few moments.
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
                    onChange={(e) =>
                      setConfirmText(e.target.value.toUpperCase())
                    }
                    className="input-wh40k min-h-11 w-full"
                    placeholder="Type DELETE"
                    disabled={isDeleting}
                    autoFocus
                  />
                </div>

                <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-sm">
                  <p className="text-sm font-semibold text-primary-wh40k">
                    You will lose access to
                  </p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-sm text-primary-wh40k">
                    <li>All battle history and statistics</li>
                    <li>Guild membership and assignments</li>
                    <li>Profile settings and preferences</li>
                    <li>Token tracking data</li>
                  </ul>
                </div>
              </>
            )}
          </div>

          <RadixDialogFooter className="gap-y-2">
            <button
              onClick={() => {
                setShowConfirm(false)
                setConfirmText('')
                setError(null)
              }}
              disabled={isDeleting}
              className="btn-wh40k min-h-11"
            >
              Cancel
            </button>
            <button
              onClick={handleDelete}
              disabled={isDeleting || confirmText !== 'DELETE'}
              className="btn-wh40k min-h-11 bg-red-700 hover:bg-red-800 text-white disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              {isDeleting ? (
                <>
                  <span className="inline-block animate-spin rounded-full h-4 w-4 border-b-2 border-white"></span>
                  <span>Deleting Account...</span>
                </>
              ) : (
                'Permanently Delete'
              )}
            </button>
          </RadixDialogFooter>
        </RadixDialogContent>
      </RadixDialog>
    </>
  )
}
