import { addInfrastructureAlert } from '@tacticus/app-core/daily-alert-summary'
import { API_URLS } from '@tacticus/app-core/api-constants'
import { refuseDuringReset } from '@/app/lib/network/reset-window'
import { ProviderResetWindowError } from '@/supabase/functions/_shared/provider-admission'

interface ExternalApiHealthResult {
  name: string
  /** Null when the check was deferred: neither up nor down is known. */
  reachable: boolean | null
  responseTimeMs: number
  statusCode?: number
  error?: string
  /** A planned pause of our own checks. Nothing was sent. */
  deferred?: { reason: 'daily_server_reset'; until: string }
}

interface AllApiHealthResults {
  tacticus: ExternalApiHealthResult
  discord: ExternalApiHealthResult
  resend: ExternalApiHealthResult
  loki: ExternalApiHealthResult
}

interface DeferredApi {
  api: string
  name: string
  reason: 'daily_server_reset'
  until: string
}

// Bounds the whole game probe: a HEAD response has no body.
const API_TIMEOUT = 10000

function deferredForReset(
  result: ExternalApiHealthResult,
  error: ProviderResetWindowError
): ExternalApiHealthResult {
  return {
    ...result,
    reachable: null,
    deferred: {
      reason: 'daily_server_reset',
      until: error.reopensAt.toISOString()
    }
  }
}

async function checkTacticusApi(
  emitAlerts = true
): Promise<ExternalApiHealthResult> {
  const startTime = Date.now()
  const result: ExternalApiHealthResult = {
    name: 'Tacticus API',
    reachable: false,
    responseTimeMs: 0
  }

  try {
    refuseDuringReset(API_TIMEOUT)
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT)

    const response = await fetch(API_URLS.TACTICUS.BASE, {
      method: 'HEAD',
      signal: controller.signal
    })

    clearTimeout(timeoutId)
    result.responseTimeMs = Date.now() - startTime
    result.statusCode = response.status

    // Any response, even 4xx/5xx, means the service is up.
    result.reachable = true

    if (emitAlerts && response.status >= 500) {
      addInfrastructureAlert(
        'Tacticus API Server Error',
        `Tacticus API returned ${response.status} error`,
        'warning',
        {
          api: 'tacticus',
          statusCode: response.status,
          responseTimeMs: result.responseTimeMs
        }
      )
    }
  } catch (error) {
    if (error instanceof ProviderResetWindowError)
      return deferredForReset(result, error)
    result.responseTimeMs = Date.now() - startTime
    result.error = error instanceof Error ? error.message : 'Unknown error'

    if (emitAlerts) {
      addInfrastructureAlert(
        'Tacticus API Unreachable',
        `Unable to connect to Tacticus API: ${result.error}`,
        'error',
        {
          api: 'tacticus',
          error: result.error,
          responseTimeMs: result.responseTimeMs
        }
      )
    }
  }

  return result
}

async function checkDiscordApi(
  emitAlerts = true
): Promise<ExternalApiHealthResult> {
  const startTime = Date.now()
  const result: ExternalApiHealthResult = {
    name: 'Discord API',
    reachable: false,
    responseTimeMs: 0
  }

  try {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT)

    const response = await fetch('https://discord.com/api/v10/gateway', {
      method: 'GET',
      signal: controller.signal
    })

    clearTimeout(timeoutId)
    result.responseTimeMs = Date.now() - startTime
    result.statusCode = response.status

    result.reachable = response.status === 200

    if (emitAlerts && !result.reachable && response.status >= 500) {
      addInfrastructureAlert(
        'Discord API Server Error',
        `Discord API returned ${response.status} error`,
        'warning',
        {
          api: 'discord',
          statusCode: response.status,
          responseTimeMs: result.responseTimeMs
        }
      )
    }
  } catch (error) {
    result.responseTimeMs = Date.now() - startTime
    result.error = error instanceof Error ? error.message : 'Unknown error'

    if (emitAlerts) {
      addInfrastructureAlert(
        'Discord API Unreachable',
        `Unable to connect to Discord API: ${result.error}`,
        'error',
        {
          api: 'discord',
          error: result.error,
          responseTimeMs: result.responseTimeMs
        }
      )
    }
  }

  return result
}

async function checkResendApi(
  emitAlerts = true
): Promise<ExternalApiHealthResult> {
  const startTime = Date.now()
  const result: ExternalApiHealthResult = {
    name: 'Resend API',
    reachable: false,
    responseTimeMs: 0
  }

  if (!process.env.RESEND_API_KEY) {
    result.error = 'Not configured (RESEND_API_KEY missing)'
    return result
  }

  try {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT)

    const response = await fetch('https://api.resend.com/domains', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`
      },
      signal: controller.signal
    })

    clearTimeout(timeoutId)
    result.responseTimeMs = Date.now() - startTime
    result.statusCode = response.status

    result.reachable = response.status < 500

    if (emitAlerts && (response.status === 401 || response.status === 403)) {
      addInfrastructureAlert(
        'Resend API Key Invalid',
        'Resend API key is invalid or expired',
        'error',
        {
          api: 'resend',
          statusCode: response.status,
          responseTimeMs: result.responseTimeMs
        }
      )
    } else if (emitAlerts && response.status >= 500) {
      addInfrastructureAlert(
        'Resend API Server Error',
        `Resend API returned ${response.status} error`,
        'warning',
        {
          api: 'resend',
          statusCode: response.status,
          responseTimeMs: result.responseTimeMs
        }
      )
    }
  } catch (error) {
    result.responseTimeMs = Date.now() - startTime
    result.error = error instanceof Error ? error.message : 'Unknown error'

    if (emitAlerts) {
      addInfrastructureAlert(
        'Resend API Unreachable',
        `Unable to connect to Resend API: ${result.error}`,
        'error',
        {
          api: 'resend',
          error: result.error,
          responseTimeMs: result.responseTimeMs
        }
      )
    }
  }

  return result
}

async function checkLokiApi(
  emitAlerts = true
): Promise<ExternalApiHealthResult> {
  const startTime = Date.now()
  const result: ExternalApiHealthResult = {
    name: 'Loki API',
    reachable: false,
    responseTimeMs: 0
  }

  try {
    refuseDuringReset(API_TIMEOUT)
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT)

    const response = await fetch(API_URLS.TACTICUS.LOKI, {
      method: 'HEAD',
      signal: controller.signal
    })

    clearTimeout(timeoutId)
    result.responseTimeMs = Date.now() - startTime
    result.statusCode = response.status

    result.reachable = true

    if (emitAlerts && response.status >= 500) {
      addInfrastructureAlert(
        'Loki API Server Error',
        `Loki API returned ${response.status} error`,
        'warning',
        {
          api: 'loki',
          statusCode: response.status,
          responseTimeMs: result.responseTimeMs
        }
      )
    }
  } catch (error) {
    if (error instanceof ProviderResetWindowError)
      return deferredForReset(result, error)
    result.responseTimeMs = Date.now() - startTime
    result.error = error instanceof Error ? error.message : 'Unknown error'

    if (emitAlerts) {
      addInfrastructureAlert(
        'Loki API Unreachable',
        `Unable to connect to Loki API: ${result.error}`,
        'warning', // Loki is less critical
        {
          api: 'loki',
          error: result.error,
          responseTimeMs: result.responseTimeMs
        }
      )
    }
  }

  return result
}

export async function runExternalApiHealthChecks(
  options: { emitAlerts?: boolean } = {}
): Promise<AllApiHealthResults> {
  const emitAlerts = options.emitAlerts ?? true
  const [tacticus, discord, resend, loki] = await Promise.all([
    checkTacticusApi(emitAlerts),
    checkDiscordApi(emitAlerts),
    checkResendApi(emitAlerts),
    checkLokiApi(emitAlerts)
  ])

  return {
    tacticus,
    discord,
    resend,
    loki
  }
}

/**
 * `allHealthy` is false when a checked API is down, whatever else was deferred.
 * It is null when none is down but some were not checked.
 */
export function getExternalApiHealthSummary(results: AllApiHealthResults): {
  allHealthy: boolean | null
  unhealthyApis: string[]
  deferredApis: DeferredApi[]
  totalResponseTimeMs: number
} {
  const unhealthyApis: string[] = []
  const deferredApis: DeferredApi[] = []
  let totalResponseTimeMs = 0

  for (const [key, result] of Object.entries(results)) {
    totalResponseTimeMs += result.responseTimeMs
    if (result.deferred) {
      deferredApis.push({ api: key, name: result.name, ...result.deferred })
    } else if (!result.reachable && !result.error?.includes('Not configured')) {
      unhealthyApis.push(key)
    }
  }

  let allHealthy: boolean | null = true
  if (deferredApis.length > 0) allHealthy = null
  if (unhealthyApis.length > 0) allHealthy = false

  return {
    allHealthy,
    unhealthyApis,
    deferredApis,
    totalResponseTimeMs
  }
}
