import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type RequestListener, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { createProviderRuntime } from '@/supabase/functions/_shared/provider-admission'

const holdSeconds = 900
const servers: Server[] = []
let directory: string
let statePath: string
let clockSkewMs: number
let sends: number
let provider: string

async function listen(handler: RequestListener) {
  const server = createServer(handler)
  servers.push(server)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string')
    throw new Error('missing test listener')
  return { server, origin: `http://127.0.0.1:${address.port}` }
}

async function stop(server: Server) {
  if (!server.listening) return
  const closed = once(server, 'close')
  server.close()
  server.closeAllConnections()
  await closed
}

// Remembers only a provider hold, on disk, so nothing else can explain a refusal.
function startAuthority() {
  const now = () => Date.now() + clockSkewMs
  return listen(async (request, response) => {
    let text = ''
    for await (const chunk of request) text += chunk
    const body = JSON.parse(text)
    const operation = String(request.url).split('/').at(-1)
    const { heldUntil } = JSON.parse(readFileSync(statePath, 'utf8'))
    const reply = (value: object) => {
      response.setHeader('content-type', 'application/json')
      response.end(JSON.stringify(value))
    }
    if (operation === 'outcome') {
      if (body.retryAfterSeconds !== undefined)
        writeFileSync(
          statePath,
          JSON.stringify({ heldUntil: now() + body.retryAfterSeconds * 1000 })
        )
      return reply(
        body.responseOnly
          ? { status: 'continue' }
          : { status: 'complete', idempotent: false }
      )
    }
    if (operation === 'check') return reply({ status: 'continue' })
    if (operation === 'reserve' && now() < heldUntil)
      return reply({
        status: 'denied',
        reason: 'provider-hold',
        retryAfterSeconds: Math.ceil((heldUntil - now()) / 1000)
      })
    reply({
      status: operation === 'reserve' ? 'reserved' : 'dispatch',
      attemptId: body.attemptId,
      timeoutMs: 5000,
      [operation === 'reserve' ? 'claimUntil' : 'deadline']: new Date(
        Date.now() + 5000
      ).toISOString()
    })
  })
}

/** A separate runtime shares no memory with any other, like a separate process. */
function startWorker(authorityOrigin?: string) {
  const runtime = createProviderRuntime({
    officialOrigin: provider,
    physicalFetch: (input, init) => fetch(input, init),
    settings: () =>
      authorityOrigin
        ? {
            mode: 'enforce',
            authorityOrigin,
            token: 'synthetic-control',
            accountLabelKey: 'K'.repeat(32)
          }
        : { mode: 'off' }
  })
  return () =>
    runtime.fetch(
      `${provider}/api/v1/guild`,
      { headers: { 'x-api-key': 'synthetic-key' } },
      { purpose: 'guild-sync', trigger: 'scheduled', timeoutMs: 5000 }
    )
}

beforeEach(async () => {
  directory = mkdtempSync(join(tmpdir(), 'provider-hold-'))
  statePath = join(directory, 'authority.json')
  writeFileSync(statePath, JSON.stringify({ heldUntil: 0 }))
  clockSkewMs = 0
  sends = 0
  ;({ origin: provider } = await listen((_request, response) => {
    sends++
    if (sends > 1) return void response.end('{}')
    response.writeHead(429, { 'retry-after': String(holdSeconds) })
    response.write('a body that never ends')
  }))
})

afterEach(async () => {
  await Promise.all(servers.splice(0).map(stop))
  rmSync(directory, { recursive: true, force: true })
})

it('holds every worker from the first 429 headers until the wait ends, across restarts', async () => {
  const refusal = {
    code: 'PROVIDER_ADMISSION_REFUSED',
    retryAfterSeconds: expect.closeTo(holdSeconds, -1)
  }
  const first = await startAuthority()
  const limited = await startWorker(first.origin)()
  expect(limited.status).toBe(429)

  // The first body is still open here, and no worker has finished reading it.
  await expect(startWorker(first.origin)()).rejects.toMatchObject(refusal)
  expect(sends).toBe(1)

  await stop(first.server)
  const second = await startAuthority()
  const restarted = startWorker(second.origin)
  await expect(restarted()).rejects.toMatchObject(refusal)
  await expect(restarted()).rejects.toMatchObject(refusal)
  expect(sends).toBe(1)

  clockSkewMs = (holdSeconds + 1) * 1000
  const resumed = await restarted()
  expect(resumed.status).toBe(200)
  await resumed.text()
  expect(sends).toBe(2)
  await limited.body?.cancel().catch(() => undefined)
})

it('sends nothing while the authority is unreachable', async () => {
  const { server, origin } = await startAuthority()
  await stop(server)
  await expect(startWorker(origin)()).rejects.toMatchObject({
    code: 'PROVIDER_ADMISSION_REFUSED'
  })
  expect(sends).toBe(0)
})

it('cannot share a hold between workers when admission is off', async () => {
  const limited = await startWorker()()
  expect(limited.status).toBe(429)
  await (await startWorker()()).text()
  expect(sends).toBe(2)
  await limited.body?.cancel().catch(() => undefined)
})
