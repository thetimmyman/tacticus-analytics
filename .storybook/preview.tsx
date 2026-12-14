import type { Preview } from '@storybook/react-vite'
import React from 'react'
import '@fontsource-variable/inter/wght.css'
import '../app/globals.css'
import '../app/styles/form-autofill.css'
import '../app/styles/particle-effects.css'
import '../app/performance-optimizations.css'
import '../app/styles/interactions.css'
import '../app/styles/boss-portrait.css'
import { PublicThemeProvider } from '@/app/components/PublicThemeProvider'

const preview: Preview = {
  parameters: {
    nextjs: {
      appDirectory: true,
      navigation: { pathname: '/home' }
    },
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i
      }
    },
    backgrounds: {
      default: 'mechanicus-dark',
      values: [
        { name: 'mechanicus-dark', value: '#0f172a' },
        { name: 'light', value: '#f3f4f6' }
      ]
    },
    layout: 'centered'
  },
  decorators: [
    (Story, context) => {
      // Dashboard preview stories own the document palette. A second
      // provider would pin their immediate wrapper to the public colors.
      const Wrapper = context.parameters.dashboardTheme
        ? React.Fragment
        : PublicThemeProvider
      return (
        <Wrapper>
          <div
            className={`min-h-screen w-full bg-[var(--bg-primary)] text-[var(--text-primary)] ${context.parameters.layout === 'fullscreen' ? '' : 'p-6'}`}
          >
            <Story />
          </div>
        </Wrapper>
      )
    }
  ]
}

export default preview
