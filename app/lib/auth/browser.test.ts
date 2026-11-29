import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { authConfig } from './config'

const createBrowserClientMock = vi.fn((..._args: readonly unknown[]) => ({
  mockClient: true
}))

type ClientOptions = {
  auth?: { lock?: unknown }
  realtime?: { transport?: unknown }
}
type BrowserModule = typeof import('@/app/lib/auth/browser')

const flushRejections = async () => {
  for (let i = 0; i < 3; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
}

describe('browser auth client lock configuration', () => {
  let mod: BrowserModule

  beforeEach(async () => {
    createBrowserClientMock.mockClear()
    vi.resetModules()
    vi.doMock('@supabase/ssr', () => ({
      createBrowserClient: (...args: readonly unknown[]) =>
        createBrowserClientMock(...args)
    }))
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key')
    // tests/setup.vitest.ts mocks this module globally; load the real one.
    mod = await vi.importActual<BrowserModule>('@/app/lib/auth/browser')
  })

  afterEach(() => {
    vi.doUnmock('@supabase/ssr')
    vi.unstubAllEnvs()
  })

  it('configures the main browser client with the settled process lock', () => {
    mod.createBrowserClient()

    expect(createBrowserClientMock).toHaveBeenCalledTimes(1)
    const options = createBrowserClientMock.mock.calls[0]![2] as ClientOptions
    expect(options.auth?.lock).toBe(mod.settledProcessLock)
  })

  it('configures the storage client with the same settled process lock', () => {
    mod.createStorageClient()

    expect(createBrowserClientMock).toHaveBeenCalledTimes(1)
    const options = createBrowserClientMock.mock.calls[0]![2] as ClientOptions
    expect(options.auth?.lock).toBe(mod.settledProcessLock)
  })

  it('leaves no unhandled rejection behind while preserving the caller error', async () => {
    const errors: unknown[] = []
    const onUnhandled = (error: unknown) => errors.push(error)
    process.on('unhandledRejection', onUnhandled)
    try {
      const original = new Error('synthetic failure')
      await expect(
        mod.settledProcessLock(
          `settled-${crypto.randomUUID()}`,
          -1,
          async () => {
            throw original
          }
        )
      ).rejects.toBe(original)
      await flushRejections()
      expect(errors).not.toContain(original)
    } finally {
      process.off('unhandledRejection', onUnhandled)
    }
  })

  it('returns values and serializes operations on the same lock', async () => {
    const name = `serial-${crypto.randomUUID()}`
    const events: string[] = []
    let releaseFirst!: () => void
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve
    })
    const first = mod.settledProcessLock(name, -1, async () => {
      events.push('first start')
      await firstGate
      events.push('first end')
      return 'first value'
    })
    const second = mod.settledProcessLock(name, -1, async () => {
      events.push('second start')
      return 'second value'
    })

    await flushRejections()
    expect(events).toEqual(['first start'])
    releaseFirst()
    await expect(first).resolves.toBe('first value')
    await expect(second).resolves.toBe('second value')
    expect(events).toEqual(['first start', 'first end', 'second start'])
  })

  it('continues after a rejected operation on the same lock', async () => {
    const name = `recovery-${crypto.randomUUID()}`
    const original = new Error('synthetic failure')
    await expect(
      mod.settledProcessLock(name, -1, async () => {
        throw original
      })
    ).rejects.toBe(original)
    await expect(
      mod.settledProcessLock(name, -1, async () => 'recovered')
    ).resolves.toBe('recovered')
  })

  it('propagates lock-acquire timeout errors', async () => {
    const name = `timeout-${crypto.randomUUID()}`
    let releaseFirst!: () => void
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve
    })
    const first = mod.settledProcessLock(name, -1, async () => {
      await firstGate
    })
    try {
      await expect(
        mod.settledProcessLock(name, 0, async () => 'unreachable')
      ).rejects.toMatchObject({ isAcquireTimeout: true })
    } finally {
      releaseFirst()
      await first
    }
  })

  it('treats a corrupted session cookie as signed out without an unhandled rejection', async () => {
    const { createBrowserClient } =
      await vi.importActual<typeof import('@supabase/ssr')>('@supabase/ssr')
    const key = authConfig.session.storageKey
    document.cookie = `${key}=base64-%C3%28; path=/`
    const errors: unknown[] = []
    const onUnhandled = (error: unknown) => errors.push(error)
    process.on('unhandledRejection', onUnhandled)
    try {
      const client = createBrowserClient(
        'https://example.supabase.co',
        'anon-key',
        {
          isSingleton: false,
          auth: {
            storageKey: key,
            lock: mod.settledProcessLock,
            autoRefreshToken: false,
            detectSessionInUrl: false
          }
        }
      )
      const { data } = await client.auth.getSession()
      expect(data.session).toBeNull()
      await flushRejections()
      expect(errors).toEqual([])
    } finally {
      process.off('unhandledRejection', onUnhandled)
      document.cookie = `${key}=; Max-Age=0; path=/`
    }
  })
})

describe('browser auth client WebSocket unavailability guard', () => {
  const originalDescriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    'WebSocket'
  )

  const restoreWebSocket = () => {
    if (originalDescriptor) {
      Object.defineProperty(globalThis, 'WebSocket', originalDescriptor)
    } else {
      delete (globalThis as { WebSocket?: unknown }).WebSocket
    }
  }

  const removeWebSocket = () => {
    delete (globalThis as { WebSocket?: unknown }).WebSocket
  }

  const loadFreshBrowserModule = async (): Promise<BrowserModule> => {
    vi.resetModules()
    vi.doUnmock('@supabase/ssr')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key')
    return vi.importActual<BrowserModule>('@/app/lib/auth/browser')
  }

  beforeEach(() => {
    createBrowserClientMock.mockClear()
    restoreWebSocket()
  })

  afterEach(() => {
    vi.doUnmock('@supabase/ssr')
    restoreWebSocket()
    vi.unstubAllEnvs()
  })

  it('does not override realtime.transport when globalThis.WebSocket is available', async () => {
    expect(typeof globalThis.WebSocket).toBe('function')

    const createDataClientSpy = vi.fn((..._args: readonly unknown[]) => ({
      mockDataClient: true
    }))
    vi.resetModules()
    vi.doMock('@supabase/ssr', () => ({
      createBrowserClient: (...args: readonly unknown[]) =>
        createBrowserClientMock(...args)
    }))
    vi.doMock('@supabase/supabase-js', async (importOriginal) => {
      const actual =
        await importOriginal<typeof import('@supabase/supabase-js')>()
      return {
        ...actual,
        createClient: (...args: readonly unknown[]) =>
          createDataClientSpy(...args)
      }
    })
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co')
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key')
    try {
      const mod = await vi.importActual<BrowserModule>('@/app/lib/auth/browser')
      mod.createBrowserClient()
      mod.createStorageClient()
      mod.createAuthenticatedDataClient(async () => 'token')

      expect(createBrowserClientMock).toHaveBeenCalledTimes(2)
      const mainOptions = createBrowserClientMock.mock
        .calls[0]![2] as ClientOptions
      const storageOptions = createBrowserClientMock.mock
        .calls[1]![2] as ClientOptions
      expect(mainOptions.realtime).toBeUndefined()
      expect(storageOptions.realtime).toBeUndefined()

      expect(createDataClientSpy).toHaveBeenCalledTimes(1)
      const dataOptions = createDataClientSpy.mock.calls[0]![2] as ClientOptions
      expect(dataOptions.realtime).toBeUndefined()
    } finally {
      vi.doUnmock('@supabase/supabase-js')
    }
  })

  it('negative control: unguarded @supabase/ssr throws when globalThis.WebSocket is absent', async () => {
    removeWebSocket()
    expect(typeof globalThis.WebSocket).toBe('undefined')

    vi.resetModules()
    vi.doUnmock('@supabase/ssr')
    const { createBrowserClient } = await import('@supabase/ssr')

    expect(() =>
      createBrowserClient('https://example.supabase.co', 'anon-key', {
        isSingleton: false
      })
    ).toThrow(/WebSocket/i)
  })

  it('creates real browser, authenticated data, and storage clients without throwing when WebSocket is deleted', async () => {
    removeWebSocket()
    expect(typeof globalThis.WebSocket).toBe('undefined')

    const modMain = await loadFreshBrowserModule()
    const browserClient = modMain.createBrowserClient()
    expect(browserClient.auth).toBeDefined()
    expect(browserClient.from).toBeTypeOf('function')
    expect(() => browserClient.realtime.connect()).toThrow(/WebSocket/i)

    const dataClient = modMain.createAuthenticatedDataClient(
      async () => 'synthetic-token'
    )
    expect(dataClient.from).toBeTypeOf('function')
    expect(() => dataClient.realtime.connect()).toThrow(/WebSocket/i)

    // Fresh module instance so @supabase/ssr does not return the earlier singleton.
    const modStorage = await loadFreshBrowserModule()
    const storageClient = modStorage.createStorageClient()
    expect(storageClient.storage).toBeDefined()
    expect(() => storageClient.realtime.connect()).toThrow(/WebSocket/i)
  })

  it('handles globalThis.WebSocket set to undefined without throwing', async () => {
    Object.defineProperty(globalThis, 'WebSocket', {
      value: undefined,
      writable: true,
      configurable: true
    })

    const mod = await loadFreshBrowserModule()
    const client = mod.createBrowserClient()
    expect(client.auth).toBeDefined()
    expect(() => client.realtime.connect()).toThrow(/WebSocket/i)
  })

  it('handles globalThis.WebSocket set to null without throwing', async () => {
    Object.defineProperty(globalThis, 'WebSocket', {
      value: null,
      writable: true,
      configurable: true
    })

    const modMain = await loadFreshBrowserModule()
    const browserClient = modMain.createBrowserClient()
    expect(browserClient.auth).toBeDefined()
    expect(() => browserClient.realtime.connect()).toThrow(/WebSocket/i)

    const dataClient = modMain.createAuthenticatedDataClient(
      async () => 'synthetic-token'
    )
    expect(dataClient.from).toBeTypeOf('function')
    expect(() => dataClient.realtime.connect()).toThrow(/WebSocket/i)

    const modStorage = await loadFreshBrowserModule()
    const storageClient = modStorage.createStorageClient()
    expect(storageClient.storage).toBeDefined()
    expect(() => storageClient.realtime.connect()).toThrow(/WebSocket/i)
  })

  it('handles a throwing globalThis.WebSocket getter without throwing during client creation', async () => {
    Object.defineProperty(globalThis, 'WebSocket', {
      get() {
        throw new DOMException(
          'WebSocket access blocked in restricted context',
          'SecurityError'
        )
      },
      configurable: true
    })

    const modMain = await loadFreshBrowserModule()
    const browserClient = modMain.createBrowserClient()
    expect(browserClient.auth).toBeDefined()
    expect(() => browserClient.realtime.connect()).toThrow(/WebSocket/i)

    const dataClient = modMain.createAuthenticatedDataClient(
      async () => 'synthetic-token'
    )
    expect(dataClient.from).toBeTypeOf('function')
    expect(() => dataClient.realtime.connect()).toThrow(/WebSocket/i)

    const modStorage = await loadFreshBrowserModule()
    const storageClient = modStorage.createStorageClient()
    expect(storageClient.storage).toBeDefined()
    expect(() => storageClient.realtime.connect()).toThrow(/WebSocket/i)
  })
})
