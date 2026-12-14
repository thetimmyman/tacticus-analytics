import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import type { ReactNode } from 'react'
import { CreatorDirectory } from '@/app/(public)/creators/CreatorDirectory'
import { Contributors } from '@/app/(public)/acknowledgements/Contributors'
import { CreatorSupport } from '@/app/(public)/support-creator/CreatorSupport'
import { PublicNav } from '@/app/components/navigation/PublicNav'

function frame(body: ReactNode) {
  return (
    <main id="main-content">
      <PublicNav />
      {body}
    </main>
  )
}
const meta: Meta = {
  title: 'UI/Creator directory',
  parameters: {
    layout: 'fullscreen',
    nextjs: { navigation: { pathname: '/creators' } }
  }
}
export default meta
type Story = StoryObj<typeof meta>
const example = Array.from({ length: 19 }, (_, index) => ({
  name:
    index === 3
      ? 'AVeryLongExampleContributorWithoutSpaces'
      : 'Contributor ' + (index + 1)
}))
export const Resources: Story = {
  render: () => frame(<CreatorDirectory email="example@example.invalid" />)
}
export const Discord: Story = {
  render: () => frame(<CreatorDirectory email="" />)
}
export const Support: Story = { render: () => frame(<CreatorSupport />) }
export const ContributorsList: Story = {
  render: () => frame(<Contributors contributors={example} />)
}
export const ActiveMember: Story = {
  render: () =>
    frame(
      <Contributors
        contributors={example}
        clusterName="ACompletelyFictionalClusterNameThatCanWrap"
      />
    )
}
