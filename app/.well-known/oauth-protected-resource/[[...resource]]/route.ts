import {
  buildProtectedResourceMetadata,
  MCP_ENDPOINT_PATH,
  resolveMcpConfig
} from '@/app/lib/mcp/config'

export const dynamic = 'force-dynamic'

/**
 * RFC 9728 metadata, served at the bare well-known path and at the
 * path-inserted form for the MCP endpoint. Other resource paths are 404.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ resource?: string[] }> }
): Promise<Response> {
  const { resource } = await params
  const suffix = resource?.length ? `/${resource.join('/')}` : ''
  if (suffix && suffix !== MCP_ENDPOINT_PATH) {
    return Response.json({ error: 'not_found' }, { status: 404 })
  }

  const config = resolveMcpConfig()
  if (!config) {
    return Response.json({ error: 'not_configured' }, { status: 503 })
  }

  return Response.json(buildProtectedResourceMetadata(config), {
    headers: {
      'Cache-Control': 'public, max-age=300',
      'Access-Control-Allow-Origin': '*'
    }
  })
}
