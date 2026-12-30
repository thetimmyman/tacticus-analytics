import {
  getRuntimeProfile,
  requireDesktopServiceUrl
} from '@tacticus/app-core/runtime-profile'

// fetch over node:http/https: Next's undici pool degrades in long-running containers and
// undici.fetch hangs under Sentry/OTel. Modules are require()d for edge builds.

async function httpFetch(
  input: Parameters<typeof globalThis.fetch>[0],
  init?: Parameters<typeof globalThis.fetch>[1]
): Promise<Response> {
  const body = init?.body
  if (body == null || typeof body === 'string')
    return send(input, init, body ?? '')
  // Forms, files and bytes: Response encodes them and names their type as
  // fetch would. As plain strings they would arrive as "[object FormData]".
  const encoded = new Response(body)
  const type = encoded.headers.get('content-type') ?? undefined
  return send(input, init, Buffer.from(await encoded.arrayBuffer()), type)
}

function send(
  input: Parameters<typeof globalThis.fetch>[0],
  init: Parameters<typeof globalThis.fetch>[1],
  body: string | Buffer,
  bodyType?: string
): Promise<Response> {
  return new Promise((resolve, reject) => {
    let requestBody: import('node:stream').Readable | undefined
    try {
      const inputRequest = input instanceof Request ? input : undefined
      const signal =
        init?.signal === undefined ? inputRequest?.signal : init.signal
      if (signal?.aborted) {
        reject(new DOMException('The operation was aborted.', 'AbortError'))
        return
      }

      const http = require('http')

      const https = require('https')

      let url: URL
      let inputMethod: string | undefined
      let inputHeaders: HeadersInit | undefined
      if (typeof input === 'string') {
        url = new URL(input)
      } else if (input instanceof URL) {
        url = input
      } else {
        url = new URL(input.url)
        inputMethod = input.method
        if (input.headers) {
          inputHeaders = input.headers
        }
      }

      const desktop = getRuntimeProfile() === 'desktop'
      if (desktop) {
        const service = new URL(
          requireDesktopServiceUrl(process.env.SUPABASE_URL)
        )
        if (url.origin !== service.origin) {
          throw new Error('Desktop fetch rejected a non-local service')
        }
      }

      const isHttps = url.protocol === 'https:'
      const mod = isHttps ? https : http

      const headers: Record<string, string> = {}
      if (inputHeaders && init?.headers === undefined) {
        if (inputHeaders instanceof Headers) {
          inputHeaders.forEach((value, key) => {
            headers[key] = value
          })
        }
      }
      if (init?.headers) {
        if (init.headers instanceof Headers) {
          init.headers.forEach((value, key) => {
            headers[key] = value
          })
        } else if (Array.isArray(init.headers)) {
          for (const [key, value] of init.headers) {
            headers[key] = value
          }
        } else {
          Object.assign(headers, init.headers)
        }
      }

      if (desktop) {
        const key = process.env.DESKTOP_TRANSPORT_KEY
        if (!key || !/^[a-f0-9]{64}$/.test(key)) {
          throw new Error('Desktop transport key is required')
        }
        headers['x-desktop-transport'] = key
      }

      const hasHeader = (...names: string[]) =>
        Object.keys(headers).some((key) => names.includes(key.toLowerCase()))
      if (bodyType && !hasHeader('content-type'))
        headers['Content-Type'] = bodyType
      const finalMethod = init?.method ?? inputMethod ?? 'GET'

      if (init?.body == null && inputRequest?.body) {
        if (inputRequest.bodyUsed)
          throw new TypeError('Request body has already been consumed')
        const { Readable } =
          require('node:stream') as typeof import('node:stream')
        requestBody = Readable.fromWeb(
          inputRequest.body as import('node:stream/web').ReadableStream
        )
      }

      // node:http adds no Content-Length; an unframed body on a keep-alive
      // connection bleeds into the next request, corrupting both.
      if (
        (body.length || requestBody) &&
        !hasHeader('content-length', 'transfer-encoding')
      ) {
        if (requestBody) headers['Transfer-Encoding'] = 'chunked'
        else headers['Content-Length'] = String(Buffer.byteLength(body))
      }

      const req = mod.request(
        url,
        {
          method: finalMethod,
          headers,
          timeout: 120_000 // 2 min — heavy RPCs (materialized view refresh) need >30s
        },
        (res: import('http').IncomingMessage) => {
          const chunks: Buffer[] = []
          res.on('data', (chunk: Buffer) => chunks.push(chunk))
          res.on('end', () => {
            try {
              // An early response must stop a still-open upload before it is
              // presented as a completed response to the admission owner.
              if (requestBody && !req.writableFinished) {
                requestBody.destroy()
                req.destroy()
              }
              signal?.removeEventListener('abort', abort)
              const status = res.statusCode ?? 200
              const responseHeaders = new Headers()
              for (const [key, value] of Object.entries(res.headers)) {
                if (value)
                  responseHeaders.set(
                    key,
                    Array.isArray(value) ? value.join(', ') : value
                  )
              }
              // Response() throws on a non-null body for null-body statuses.
              const isNullBodyStatus =
                status === 204 || status === 205 || status === 304
              const received = isNullBodyStatus
                ? null
                : new Uint8Array(Buffer.concat(chunks))
              resolve(
                new Response(received, {
                  status,
                  statusText: res.statusMessage ?? '',
                  headers: responseHeaders
                })
              )
            } catch (err) {
              reject(err)
            }
          })
          res.on('error', (error: Error) => {
            requestBody?.destroy()
            reject(error)
          })
        }
      )

      const abort = () => {
        const error = new DOMException(
          'The operation was aborted.',
          'AbortError'
        )
        requestBody?.destroy(error)
        req.destroy(error)
        reject(error)
      }
      signal?.addEventListener('abort', abort, { once: true })

      req.on('error', (err: Error) => {
        requestBody?.destroy()
        signal?.removeEventListener('abort', abort)
        if (signal?.aborted) return
        reject(err)
      })
      req.on('timeout', () => {
        requestBody?.destroy()
        req.destroy()
        reject(new Error('httpFetch: request timed out after 120s'))
      })
      req.once('close', () => {
        signal?.removeEventListener('abort', abort)
        requestBody?.destroy()
      })
      requestBody?.on('error', (error: Error) => req.destroy(error))

      if (signal?.aborted) {
        abort()
        return
      }
      if (requestBody) requestBody.pipe(req)
      else {
        if (body.length) req.write(body)
        req.end()
      }
    } catch (err) {
      requestBody?.destroy()
      reject(err)
    }
  })
}

export function getSharedFetch(): typeof globalThis.fetch {
  return ((
    input: Parameters<typeof globalThis.fetch>[0],
    init?: Parameters<typeof globalThis.fetch>[1]
  ) => {
    return httpFetch(input, init)
  }) as typeof globalThis.fetch
}

/** Call from instrumentation.ts register() before anything imports fetch; nodejs runtime only. */
export function patchGlobalFetch(): boolean {
  if (typeof globalThis === 'undefined') {
    return false
  }

  globalThis.fetch = ((
    input: Parameters<typeof globalThis.fetch>[0],
    init?: Parameters<typeof globalThis.fetch>[1]
  ) => {
    return httpFetch(input, init)
  }) as typeof globalThis.fetch

  return true
}
