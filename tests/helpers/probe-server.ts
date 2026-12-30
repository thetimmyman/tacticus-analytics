import { createServer, type IncomingMessage } from 'node:http'
import type { AddressInfo, Socket } from 'node:net'

export type ProbeAnswer = { status: number; body?: string }

export type ProbeRequest = {
  method: string
  path: string
  headers: IncomingMessage['headers']
  body: string
}

// A local stand-in for Kong. `answers` is keyed by path; `null` drops the connection.
export async function startProbeServer() {
  const answers: Record<string, ProbeAnswer | null> = {}
  const requests: ProbeRequest[] = []
  const sockets = new Set<Socket>()
  const server = createServer((request, response) => {
    let body = ''
    request.on('data', (chunk) => (body += chunk))
    request.on('end', () => {
      const path = request.url ?? ''
      requests.push({
        method: request.method ?? '',
        path,
        headers: request.headers,
        body
      })
      const answer = answers[path]
      if (!answer) return void request.socket.destroy()
      response.writeHead(answer.status)
      response.end(answer.body)
    })
  })
  server.on('connection', (socket) => {
    sockets.add(socket)
    socket.on('close', () => sockets.delete(socket))
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const { port } = server.address() as AddressInfo

  return {
    url: `http://127.0.0.1:${port}`,
    answers,
    requests,
    reset() {
      for (const path of Object.keys(answers)) delete answers[path]
      requests.length = 0
      answers['/rest/v1/'] = { status: 401 }
      answers['/auth/v1/health'] = { status: 200, body: '{"version":"test"}' }
      answers['/rest/v1/rpc/postgrest_anon_probe'] = { status: 200, body: '[]' }
    },
    close() {
      for (const socket of sockets) socket.destroy()
      return new Promise<void>((done) => server.close(() => done()))
    }
  }
}
