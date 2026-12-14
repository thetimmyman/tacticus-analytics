type Action = { href: string; label: string }
export interface RecoveryNotice {
  kind: 'missing' | 'access' | 'sign-in' | 'pending' | 'failure'
  code?: string
  title: string
  message: string
  guidance?: string
  primary: Action
  secondary?: Action
  help?: Action
}

const home = { label: 'Go home', href: '/' }
const dashboard = { label: 'Go to dashboard', href: '/dashboard' }
const login = { label: 'Log in', href: '/auth/login' }
const service = { label: 'Service status', href: '/status' }
const support = { label: 'Get support', href: '/faq#report-a-problem' }
const access = { label: 'Check page access', href: '/faq#missing-page' }

export const missingPage: RecoveryNotice = {
  kind: 'missing',
  code: '404',
  title: 'Page not found',
  message: 'This link may be out of date, or the page may have moved.',
  guidance: 'Check the address or choose a starting point below.',
  primary: home,
  secondary: { label: 'Explore guilds', href: '/explore' },
  help: { label: 'Find a missing page', href: '/faq#missing-page' }
}
export const missingGuide: RecoveryNotice = {
  kind: 'missing',
  code: '404',
  title: 'Playbook not found',
  message:
    'This guide may have moved. Search the library by boss or encounter.',
  primary: { label: 'All playbooks', href: '/boss-playbooks' },
  secondary: { label: 'Browse bosses', href: '/boss' }
}

type Parameter = string | string[] | undefined
export type AccessQuery = Partial<
  Record<
    'required' | 'current' | 'reason' | 'error' | 'cluster' | 'feature',
    Parameter
  >
>
function text(value: Parameter) {
  return typeof value === 'string' ? value.trim() : ''
}
function role(value: Parameter) {
  switch (text(value).toLowerCase()) {
    case 'officer':
      return 'Officer'
    case 'leader':
      return 'Leader'
    case 'member':
      return 'Member'
    case 'onboarding':
      return 'Joining a guild'
    default:
      return ''
  }
}

export function accessNotice(query: AccessQuery): RecoveryNotice {
  const base: RecoveryNotice = {
    kind: 'access',
    code: 'ACCESS_DENIED',
    title: 'Page access restricted',
    message: 'The current account does not have access to this page.',
    guidance:
      'Check your guild and player in your profile. If they look right, ask your guild leader about access.',
    primary: dashboard,
    secondary: login,
    help: access
  }
  if (query.reason === 'cluster-only') {
    const feature = text(query.feature) || 'this page'
    const cluster = text(query.cluster) || 'the selected cluster'
    return {
      ...base,
      code: 'CLUSTER_ONLY',
      title: 'Cluster membership required',
      message:
        'To open ' + feature + ', your guild must belong to ' + cluster + '.',
      guidance:
        'Ask your guild leader whether your guild belongs to this cluster.'
    }
  }
  if (query.error === 'role_check_failed')
    return {
      ...base,
      code: 'PERMISSION_CHECK_FAILED',
      title: 'Could not confirm your guild role',
      message: 'Try signing in again to refresh your guild details.',
      guidance: 'If this keeps happening, check service status.',
      primary: login,
      secondary: dashboard,
      help: service
    }
  const required = role(query.required)
  if (!required || required === 'Joining a guild') return base
  const current = role(query.current)
  return {
    ...base,
    code: 'INSUFFICIENT_RANK',
    title:
      required === 'Member'
        ? 'Membership required'
        : required + ' access required',
    message:
      required === 'Leader'
        ? 'Only the guild leader can open this page.'
        : required === 'Officer'
          ? 'Officers and the guild leader can open this page.'
          : 'Join a guild and finish linking your player to access this page.',
    guidance:
      (current ? 'Current role: ' + current + '. ' : '') +
      'If your role looks wrong, ask your guild leader to check it.',
    primary:
      required === 'Member'
        ? { label: 'Set up membership', href: '/onboarding' }
        : dashboard,
    help: { label: 'Check guild roles', href: '/faq#access-levels' }
  }
}

export const checkingSignIn: RecoveryNotice = {
  kind: 'pending',
  title: 'Checking sign-in',
  message:
    'If you are already signed in, your workspace will open automatically.',
  primary: login,
  secondary: home
}

export function signInNotice(
  error?: string | null,
  description?: string | null,
  provider?: string | null
): RecoveryNotice {
  const base: RecoveryNotice = {
    kind: 'sign-in',
    code: 'UNKNOWN_AUTH_ERROR',
    title: 'Sign-in interrupted',
    message:
      'Start again from the login page and use the latest link or code you receive.',
    primary: login,
    secondary: home,
    help: support
  }
  const detail = description?.toLowerCase() ?? ''
  if (detail.includes('identity') && detail.includes('already linked')) {
    const name =
      provider === 'discord'
        ? 'Discord'
        : provider === 'google'
          ? 'Google'
          : 'sign-in'
    return {
      ...base,
      code: 'IDENTITY_ALREADY_LINKED',
      title: 'Account already linked',
      message:
        'This ' +
        name +
        ' account is linked to another Tacticus Analytics account.',
      guidance: 'Use the original sign-in method or contact support on Discord.'
    }
  }
  if (
    error === 'link_expired' ||
    detail.includes('expired') ||
    detail.includes('already been used')
  )
    return {
      ...base,
      code: 'TOKEN_EXPIRED',
      title: 'This link has expired',
      message:
        'The link is too old or has already been used. Return to login and request a new one.',
      secondary: { label: 'Reset password', href: '/auth/forgot-password' }
    }
  switch (error) {
    case 'access_denied':
      return {
        ...base,
        code: 'USER_CANCELLED',
        title: 'Sign-in cancelled',
        message:
          'Sign-in stopped before it finished. You can start again when you’re ready.'
      }
    case 'configuration':
      return {
        ...base,
        code: 'CONFIG_ERROR',
        title: 'Sign-in unavailable',
        message:
          'This sign-in option is unavailable. Try another method or check back later.',
        help: service
      }
    case 'no_code':
      return {
        ...base,
        code: 'NO_AUTH_CODE',
        title: 'Incomplete sign-in link',
        message:
          'The link is missing part of the sign-in information. Start again and open the complete link.'
      }
    case 'session_exchange':
      return { ...base, code: 'SESSION_ERROR' }
    case 'middleware_error':
    case 'proxy_error':
      return {
        ...base,
        code: 'MIDDLEWARE_FAIL',
        title: 'Could not complete sign-in',
        message:
          'Try again in a moment. If the problem continues, check service status.',
        help: service
      }
    case 'auth_failed':
      return {
        ...base,
        code: 'AUTH_FAILED',
        message:
          'Sign-in was unsuccessful. Check your account details and try again.',
        secondary: { label: 'Reset password', href: '/auth/forgot-password' }
      }
    case 'membership_lookup_failed':
      return {
        ...base,
        code: 'MEMBERSHIP_LOOKUP_FAILED',
        title: 'Could not confirm membership',
        message:
          'Your guild information is unavailable. Check service status and try again.',
        help: service
      }
    case 'onboarding_progress_missing':
      return {
        ...base,
        code: 'ONBOARDING_PROGRESS_MISSING',
        title: 'Could not find your setup',
        message: 'Return to setup to find your guild or pick a way to join.',
        primary: { label: 'Open setup', href: '/onboarding' },
        secondary: login
      }
    default:
      return base
  }
}

export const pageFailure: RecoveryNotice = {
  kind: 'failure',
  title: 'This page could not load',
  message:
    'Try opening the page again. If other pages are affected, check service status.',
  primary: home,
  help: service
}
export const assignmentFailure: RecoveryNotice = {
  kind: 'failure',
  title: 'Assignments unavailable',
  message: 'Try loading the assignments again or return to your dashboard.',
  primary: dashboard,
  help: service
}
