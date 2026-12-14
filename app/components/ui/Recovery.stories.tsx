import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { RecoveryPanel } from '@/app/components/error/RecoveryPanel'
import {
  accessNotice,
  signInNotice,
  missingPage,
  missingGuide,
  checkingSignIn,
  type RecoveryNotice
} from '@/app/components/error/recovery'

const meta: Meta = {
  title: 'UI/Recovery',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/unauthorized' } }
  }
}
export default meta
type Story = StoryObj<typeof meta>
function notice(data: RecoveryNotice, embedded = false): Story {
  return {
    render: () => (
      <main id="main-content" className={embedded ? 'px-3' : undefined}>
        <RecoveryPanel notice={data} embedded={embedded} />
      </main>
    )
  }
}
export const Missing = notice(missingPage)
export const Guide = notice(missingGuide, true)
export const Officer = notice(
  accessNotice({ required: 'officer', current: 'member' })
)
export const Leader = notice(
  accessNotice({ required: 'leader', current: 'officer' })
)
export const Membership = notice(
  accessNotice({ required: 'member', current: 'onboarding' })
)
export const Cluster = notice(
  accessNotice({
    reason: 'cluster-only',
    feature: 'Shared reports',
    cluster: 'ExampleClusterWithOneVeryLongNameAndNoSpaces'
  })
)
export const Unconfirmed = notice(accessNotice({ error: 'role_check_failed' }))
export const Restricted = notice(accessNotice({}))
export const Checking = notice(checkingSignIn)
export const Cancelled = notice(signInNotice('access_denied'))
export const Expired = notice(signInNotice('link_expired'))
export const Incomplete = notice(signInNotice('no_code'))
export const Linked = notice(
  signInNotice('session_exchange', 'Identity already linked', 'discord')
)
export const Interrupted = notice(signInNotice('session_exchange'))
export const Setup = notice(signInNotice('onboarding_progress_missing'))
export const Unavailable = notice(signInNotice('configuration'))
