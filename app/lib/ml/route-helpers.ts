import { requireSessionUser } from '@/app/lib/api/session-user'
import { db, type Database } from '@/app/lib/db'
import { Errors } from '@/app/lib/errors/AppError'
import { normalizeGuildIdentifier } from '@/app/lib/format/guild'
import { requireMlScope } from './require-ml-scope'

interface MlRpcError {
  code?: string
  message: string
}

type MlRpcResult = {
  data: unknown[] | null
  error: MlRpcError | null
}

type UntypedRpc = (
  fn: string,
  args: Record<string, unknown>
) => Promise<MlRpcResult>

export async function authorizeMlRouteScope(
  guildCode: string | undefined,
  clusterCode: string | null
): Promise<{
  guildCode: string
  clusterCode: string | null
  supabase: Database
}> {
  const normalizedGuildCode = normalizeGuildIdentifier(guildCode)
  if (!normalizedGuildCode) {
    throw Errors.validation('guild query parameter is required')
  }

  const normalizedClusterCode = clusterCode
    ? normalizeGuildIdentifier(clusterCode) || null
    : null

  const supabase = await db()
  const user = await requireSessionUser(supabase, () =>
    Errors.unauthorized('Authentication required')
  )
  await requireMlScope(
    supabase,
    user.id,
    normalizedGuildCode,
    normalizedClusterCode
  )
  return {
    guildCode: normalizedGuildCode,
    clusterCode: normalizedClusterCode,
    supabase
  }
}

export function callUntypedMlRpc(
  supabase: Database,
  fn: string,
  args: Record<string, unknown>
): Promise<MlRpcResult> {
  const rpc = (
    supabase.rpc as unknown as (...rpcArgs: unknown[]) => unknown
  ).bind(supabase) as unknown as UntypedRpc
  return rpc(fn, args)
}
