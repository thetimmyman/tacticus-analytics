import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// The public anon key passes the gateway's key check, so every routed edge
// function must authorize the caller itself. Machine-to-machine functions use
// the shared fail-closed service-role guard; the few that serve other callers
// are listed here with the check they rely on instead.
const FUNCTIONS_DIR = join(__dirname, '../../../supabase/functions')

const NON_SERVICE_ROLE_FUNCTIONS: Record<string, string> = {
  // Guild-scoped user requests: authorized per guild in solver-auth.ts.
  'boss-assignment-solver': 'guild authorization (solver-auth.ts)',
  // Bot invite exchange: gated by an expiring, use-limited invite code.
  'discord-bot-oauth': 'invite-code capability',
  // Read-only meta aggregates; no service-role writes.
  'meta-atlas': 'read-only'
}

function routedFunctions(): string[] {
  const router = readFileSync(join(FUNCTIONS_DIR, 'main/index.ts'), 'utf8')
  const block = router.match(/VALID_FUNCTIONS = new Set\(\[([\s\S]*?)\]\)/)
  if (!block) throw new Error('VALID_FUNCTIONS not found in main/index.ts')
  return [...block[1].matchAll(/'([a-z0-9-]+)'/g)].map((m) => m[1])
}

function source(name: string): string {
  return readFileSync(join(FUNCTIONS_DIR, name, 'index.ts'), 'utf8')
}

describe('edge function authorization', () => {
  const routed = routedFunctions()

  it('finds the routed functions', () => {
    expect(routed.length).toBeGreaterThan(10)
  })

  it('lists only routed functions as exceptions', () => {
    for (const name of Object.keys(NON_SERVICE_ROLE_FUNCTIONS)) {
      expect(routed).toContain(name)
    }
  })

  it.each(
    routedFunctions().filter((name) => !(name in NON_SERVICE_ROLE_FUNCTIONS))
  )(
    '%s rejects callers without the service-role key before any work',
    (name) => {
      const code = source(name)
      const guard = code.indexOf('const authError = requireServiceRole(req)')
      expect(
        guard,
        `${name} must call requireServiceRole(req)`
      ).toBeGreaterThan(-1)
      expect(code).toMatch(/if \(authError\) return authError/)

      const handler = code.search(/serve\(async \(req/)
      expect(handler).toBeGreaterThan(-1)
      expect(guard).toBeGreaterThan(handler)
      // Only the CORS preflight may run before the guard.
      const beforeGuard = code.slice(handler, guard)
      expect(beforeGuard).not.toMatch(
        /createServiceClient\(|createClient\(|req\.json\(|searchParams/
      )
    }
  )

  it('keeps requireAuth out of functions that write with the service role', () => {
    for (const name of routed) {
      if (name in NON_SERVICE_ROLE_FUNCTIONS) continue
      expect(source(name)).not.toMatch(/\brequireAuth\(/)
    }
  })
})
