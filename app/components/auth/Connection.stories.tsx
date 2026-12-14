import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import type { OAuthAuthorizationDetails } from '@supabase/supabase-js'
import {
  ConnectionReview,
  type Decision
} from '@/app/(auth)/oauth/consent/ConnectionReview'
import {
  ConsentProgress,
  ConsentProblem
} from '@/app/(auth)/oauth/consent/ConsentShell'
import Suspension from '@/app/(auth)/auth/suspended/page'

const meta: Meta = {
  title: 'Auth/Connection',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/oauth/consent' } }
  },
  decorators: [
    (Story) => (
      <main id="main-content">
        <Story />
      </main>
    )
  ]
}
export default meta
type Story = StoryObj<typeof meta>

const details: OAuthAuthorizationDetails = {
  authorization_id: 'example-connection',
  redirect_uri: 'https://example.test/return',
  client: {
    id: 'example',
    name: 'Example Reports',
    uri: 'https://example.test',
    logo_uri: ''
  },
  user: { id: 'sample-member', email: 'member@example.test' },
  scope: 'openid email profile'
}

function Review({ request }: { request: OAuthAuthorizationDetails }) {
  const [choice, setChoice] = useState<Decision | null>(null)
  return (
    <ConnectionReview details={request} pending={choice} onChoose={setChoice} />
  )
}

export const Standard: Story = { render: () => <Review request={details} /> }
export const LongNames: Story = {
  render: () => (
    <Review
      request={{
        ...details,
        user: {
          ...details.user,
          email: 'averylongunbrokenaccountnameforasmallscreen@example.test'
        },
        client: {
          ...details.client,
          name: 'TheExampleAnalyticsAppWithAnUnusuallyLongNameAndNoBreaks'
        },
        redirect_uri:
          'https://averylongexamplesubdomainfortestingreturnhosts.example.test/return',
        scope:
          'openid email profile example.permission.name.with.a.long.unbroken.label.1234567890'
      }}
    />
  )
}
export const Unnamed: Story = {
  render: () => (
    <Review
      request={{
        ...details,
        client: { ...details.client, name: '' },
        scope: ''
      }}
    />
  )
}
export const Pending: Story = {
  render: () => <ConsentProgress message="Loading the authorization request…" />
}
export const Redirect: Story = {
  render: () => (
    <ConsentProgress message="Access denied. Returning to the app…" />
  )
}
export const Invalid: Story = {
  render: () => <ConsentProblem stage="invalid" />
}
export const Account: Story = {
  render: () => <ConsentProblem stage="account" />
}
export const Expired: Story = {
  render: () => <ConsentProblem stage="details" />
}
export const Unconfirmed: Story = {
  render: () => <ConsentProblem stage="decision" />
}
export const Suspended: Story = { render: () => <Suspension /> }
