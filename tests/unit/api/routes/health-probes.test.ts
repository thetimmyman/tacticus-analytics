import { createServer } from 'node:net'
import type { AddressInfo, Socket } from 'node:net'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  getDiskSpace,
  getDockerContainerStatus,
  httpProbe
} from '@/app/api/health/health-probes'
import { startProbeServer } from '@/tests/helpers/probe-server'

const statfs = vi.hoisted(() => vi.fn())
vi.mock('fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('fs/promises')>()
  return { ...actual, default: { ...actual, statfs }, statfs }
})

// The promisified exec is what the probe calls; it is recorded and still real.
const { shell, hasSocket } = vi.hoisted(() => ({
  shell: vi.fn(),
  hasSocket: vi.fn(() => false)
}))
vi.mock('child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('child_process')>()
  const { promisify } = await import('util')
  const real = promisify(actual.exec)
  const exec = Object.assign(vi.fn(), {
    [promisify.custom]: shell.mockImplementation(real)
  })
  return { ...actual, default: { ...actual, exec }, exec }
})
vi.mock('fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('fs')>()
  const mocked = { ...actual, existsSync: hasSocket }
  return { ...mocked, default: mocked }
})

const closers: Array<() => unknown> = []
afterEach(async () => {
  for (const close of closers.splice(0)) await close()
  vi.unstubAllEnvs()
})

// Writes the given bytes as they are and leaves the connection to `then`.
async function rawServer(bytes: string, then: 'end' | 'hold' = 'end') {
  const sockets: Socket[] = []
  const closed: Promise<unknown>[] = []
  const server = createServer((socket) => {
    sockets.push(socket)
    closed.push(new Promise((done) => socket.once('close', done)))
    socket.on('error', () => {})
    socket.once('data', () => {
      if (bytes) socket.write(bytes)
      if (then === 'end') socket.end()
    })
    socket.resume()
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  closers.push(() => {
    sockets.forEach((socket) => socket.destroy())
    server.close()
  })
  const { port } = server.address() as AddressInfo
  return { url: `http://127.0.0.1:${port}`, closed }
}

const ok = (body: string, length = body.length) =>
  `HTTP/1.1 200 OK\r\nContent-Length: ${length}\r\n\r\n${body}`

describe('httpProbe', () => {
  it('posts the body and headers on a fresh connection', async () => {
    const server = await startProbeServer()
    closers.push(server.close)
    server.answers['/rpc'] = { status: 200, body: '[1]' }

    const result = await httpProbe(`${server.url}/rpc`, {
      headers: { apikey: 'synthetic' },
      body: '{}'
    })

    expect(result).toEqual({ statusCode: 200, body: '[1]' })
    expect(server.requests[0]).toMatchObject({ method: 'POST', body: '{}' })
    expect(server.requests[0]?.headers).toMatchObject({
      apikey: 'synthetic',
      connection: 'close',
      'content-length': '2',
      'user-agent': 'Wget'
    })
  })

  it('leaves the body of a non-2xx or status-only answer unread', async () => {
    const server = await rawServer(
      'HTTP/1.1 401 Unauthorized\r\nContent-Length: 9\r\n\r\n[1]',
      'hold'
    )
    expect(await httpProbe(server.url)).toEqual({ statusCode: 401, body: '' })

    const schema = await rawServer(ok('[1]', 9), 'hold')
    expect(await httpProbe(schema.url, { statusOnly: true })).toEqual({
      statusCode: 200,
      body: ''
    })
    // Neither connection is left open.
    await Promise.all([...server.closed, ...schema.closed])
  })

  it.each([
    ['a dropped connection', ''],
    ['a malformed status line', 'not http\r\n\r\n'],
    ['a protocol switch', 'HTTP/1.1 101 Switching Protocols\r\n\r\n']
  ])('reports no usable body for %s', async (_name, bytes) => {
    const server = await rawServer(bytes)
    expect((await httpProbe(server.url)).body).toBe('')
  })

  it('reports no status when refused or unsendable, without throwing', async () => {
    const none = { statusCode: null, body: '' }
    expect(await httpProbe('http://127.0.0.1:1/')).toEqual(none)
    expect(await httpProbe('not a url')).toEqual(none)
    expect(await httpProbe('ftp://127.0.0.1/')).toEqual(none)
    expect(
      await httpProbe('http://127.0.0.1:1/', { headers: { apikey: 'a\nb' } })
    ).toEqual(none)
  })

  it('keeps what arrived when the body is cut short', async () => {
    const server = await rawServer(ok('[1,', 20))
    expect(await httpProbe(server.url)).toEqual({
      statusCode: 200,
      body: '[1,'
    })
  })

  it('drops a body over 1 MiB', async () => {
    const server = await rawServer(ok(`[${' '.repeat(1024 * 1024)}]`))
    expect(await httpProbe(server.url)).toEqual({ statusCode: 200, body: '' })
  })

  it('gives up after 3 s of silence, keeping the status and partial body', async () => {
    const silent = await rawServer('', 'hold')
    const stalled = await rawServer(ok('[1,', 20), 'hold')
    const start = Date.now()

    const results = await Promise.all([
      httpProbe(silent.url),
      httpProbe(stalled.url)
    ])

    expect(results).toEqual([
      { statusCode: null, body: '' },
      { statusCode: 200, body: '[1,' }
    ])
    expect(Date.now() - start).toBeGreaterThanOrEqual(2900)
    expect(Date.now() - start).toBeLessThan(3900)
    await Promise.all([...silent.closed, ...stalled.closed])
  }, 10_000)

  it('ends a trickling answer at 4 s overall', async () => {
    const server = createServer((socket) => {
      socket.on('error', () => {})
      socket.write('HTTP/1.1 200 OK\r\nContent-Length: 99\r\n\r\n')
      const drip = setInterval(() => socket.write(' '), 500)
      socket.on('close', () => clearInterval(drip))
      socket.resume()
    })
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
    closers.push(() => server.close())
    const { port } = server.address() as AddressInfo
    const start = Date.now()

    const result = await httpProbe(`http://127.0.0.1:${port}/`)

    expect(result.statusCode).toBe(200)
    expect(Date.now() - start).toBeGreaterThanOrEqual(3900)
    expect(Date.now() - start).toBeLessThan(4900)
  }, 10_000)

  it('follows a redirect on the same host and never to another', async () => {
    const server = await startProbeServer()
    closers.push(server.close)
    server.answers['/end'] = { status: 200, body: '[]' }
    const moved = (to: string) =>
      rawServer(`HTTP/1.1 302 Found\r\nLocation: ${to}\r\n\r\n`)

    const same = await moved(`${server.url}/end`)
    expect(await httpProbe(same.url)).toEqual({ statusCode: 200, body: '[]' })

    const other = await moved(
      `${server.url.replace('127.0.0.1', 'localhost')}/end`
    )
    expect(await httpProbe(other.url)).toEqual({ statusCode: 302, body: '' })
    expect(server.requests).toHaveLength(1)
  })
})

describe('getDiskSpace', () => {
  const stats = (blocks: number, bfree: number, bavail: number) =>
    statfs.mockResolvedValueOnce({
      bsize: 4096,
      blocks,
      bfree,
      bavail
    })

  it('formats sizes like df -h and rounds the percentage to nearest', async () => {
    stats(57912320, 31691038, 31691038)
    expect(await getDiskSpace()).toEqual({
      used: '100.0G',
      available: '120.9G',
      percent: '45%'
    })
  })

  it('counts reserved blocks as neither used nor available', async () => {
    stats(1000, 200, 0)
    expect(await getDiskSpace()).toEqual({
      used: '3.1M',
      available: '0',
      percent: '100%'
    })
  })

  it('returns null when the filesystem cannot be read', async () => {
    statfs.mockRejectedValueOnce(new Error('no such filesystem'))
    expect(await getDiskSpace()).toBeNull()
  })
})

describe('getDockerContainerStatus', () => {
  it('starts no shell without a socket or DOCKER_HOST', async () => {
    vi.stubEnv('DOCKER_HOST', '')
    expect(await getDockerContainerStatus()).toEqual({})
    expect(hasSocket).toHaveBeenCalledWith('/var/run/docker.sock')
    expect(shell).not.toHaveBeenCalled()
  })

  it('asks when DOCKER_HOST is set and stays empty if nothing answers', async () => {
    vi.stubEnv('DOCKER_HOST', 'tcp://127.0.0.1:1')
    expect(await getDockerContainerStatus()).toEqual({})
    expect(shell).toHaveBeenCalledOnce()
  })
})
