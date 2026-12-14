import type { Meta, StoryObj } from '@storybook/nextjs-vite'
import { ErrorCodeDocumentation } from '@/app/(dashboard)/error-codes/ErrorCodeDocumentation'
import { ExampleShell } from '../../../.storybook/fixtures/ExampleShell'

const meta: Meta = {
  title: 'UI/Error reference',
  parameters: {
    layout: 'fullscreen',
    nextjs: {
      navigation: { pathname: '/error-codes', query: { season: '112' } }
    }
  }
}
export default meta

function example(code = '', blocked = false): StoryObj<typeof meta> {
  return {
    beforeEach: () => {
      const href = location.href
      const previous = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
      history.replaceState(
        history.state,
        '',
        location.pathname + location.search + (code ? '#' + code : '')
      )
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async () => {
            if (blocked) throw Error('Copy unavailable')
          }
        }
      })
      return () => {
        history.replaceState(history.state, '', href)
        if (previous) Object.defineProperty(navigator, 'clipboard', previous)
        else Reflect.deleteProperty(navigator, 'clipboard')
      }
    },
    render: () => (
      <ExampleShell role="member">
        <ErrorCodeDocumentation />
      </ExampleShell>
    )
  }
}

export const Normal = example()
export const Direct = example('UPCOMING_ASSIGNMENTS_FAILED', true)
