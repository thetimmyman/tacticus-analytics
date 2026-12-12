/** Storybook renders the client feedback only. Keep the mail transport and
 * server version metadata out of browser previews. */
export function createError(code: string, message: string) {
  return { code, message }
}

export function formatErrorForUser(error: ReturnType<typeof createError>) {
  return { ...error, displayMessage: error.message }
}

export function getVersionInfo() {
  return { version: 'preview' }
}
