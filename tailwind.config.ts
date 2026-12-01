import type { Config } from 'tailwindcss'
import typography from '@tailwindcss/typography'
import debugScreens from 'tailwindcss-debug-screens'

const config: Config = {
  theme: {
    extend: {
      // Channel-form tokens keep `bg-card/30` opacity; `bg-[var(--card-bg)]/30` silently drops it.
      colors: {
        card: 'rgb(var(--card-bg-rgb) / <alpha-value>)',
        'card-border': 'rgb(var(--card-border-rgb) / <alpha-value>)'
      },
      backgroundImage: {
        'gradient-radial': 'radial-gradient(var(--tw-gradient-stops))',
        'gradient-conic':
          'conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))'
      },
      fontSize: {
        '2xs': ['0.625rem', { lineHeight: '0.75rem' }], // 10px, legacy
        // The smallest text the display kit may use (see DESIGN.md "Text floor").
        micro: ['0.65625rem', { lineHeight: '0.875rem' }] // 10.5px
      },
      animation: {
        'bounce-slow': 'bounce 3s infinite'
      },
      transitionDuration: {
        fast: 'var(--motion-fast)',
        base: 'var(--motion-base)',
        slow: 'var(--motion-slow)'
      },
      transitionTimingFunction: {
        default: 'var(--ease-default)',
        bounce: 'var(--ease-bounce)'
      }
    }
  },
  plugins: [
    typography,
    ...(process.env.NODE_ENV === 'development' ? [debugScreens] : [])
  ]
}
export default config
