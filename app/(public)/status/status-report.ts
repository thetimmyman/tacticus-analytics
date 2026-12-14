const additionalServices = {
  memory: 'Service capacity',
  networkReachability: 'Network connection',
  docker: 'Background services',
  disk: 'Storage',
  circuits: 'Service connections',
  dbRetries: 'Database retries',
  writeQueue: 'Pending updates'
} as const

export type ServiceCheck = {
  status: 'pass' | 'fail'
  duration: number | null
  failure: string | null
}
export type Report = {
  status: 'healthy' | 'degraded' | 'unhealthy'
  timestamp: string
  duration: number | null
  database: ServiceCheck
  auth: ServiceCheck
  calculations: ServiceCheck
  additionalFailures: string[]
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}
function ms(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : null
}
function detail(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function readCheck(value: unknown): ServiceCheck | null {
  if (!record(value) || (value.status !== 'pass' && value.status !== 'fail'))
    return null
  const details = record(value.details) ? value.details : {}
  const failed = detail(details.failedProbe)
  const probe = detail(details.probe)
  const provider = detail(details.provider)
  return {
    status: value.status,
    duration: ms(value.responseTime),
    failure:
      value.status === 'pass'
        ? null
        : failed
          ? 'Failed probe: ' + failed
          : probe
            ? 'Probe: ' + probe
            : provider
              ? provider + ' unavailable'
              : 'Check failed'
  }
}

// The public endpoint includes a subset of the operational report. Only keep
// what this page presents, even if a response happens to include more fields.
export function readReport(value: unknown): Report | null {
  if (
    !record(value) ||
    !record(value.checks) ||
    typeof value.timestamp !== 'string' ||
    !Number.isFinite(Date.parse(value.timestamp))
  )
    return null
  if (
    value.status !== 'healthy' &&
    value.status !== 'degraded' &&
    value.status !== 'unhealthy'
  )
    return null
  const checks = value.checks
  const database = readCheck(checks.database)
  const auth = readCheck(checks.auth)
  const calculations = readCheck(checks.calculations)
  if (!database || !auth || !calculations) return null
  const additionalFailures = Object.entries(additionalServices).flatMap(
    ([key, label]) => {
      const check = checks[key]
      return record(check) && check.status === 'fail' ? [label] : []
    }
  )
  return {
    status: value.status,
    timestamp: value.timestamp,
    duration: ms(value.responseTime),
    database,
    auth,
    calculations,
    additionalFailures
  }
}

export function addReport(reports: Report[], next: Report) {
  // Several refreshes can share a cached report even when their request IDs differ.
  return [
    next,
    ...reports.filter((item) => item.timestamp !== next.timestamp)
  ].slice(0, 10)
}
