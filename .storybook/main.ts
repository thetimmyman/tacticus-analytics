import type { StorybookConfig } from '@storybook/nextjs-vite'
import { resolve } from 'node:path'
import { mergeConfig } from 'vite'

const config: StorybookConfig = {
  stories: [
    '../app/components/ui/**/*.stories.@(ts|tsx|mdx)',
    '../app/components/navigation/**/*.stories.@(ts|tsx|mdx)',
    '../app/components/auth/**/*.stories.@(ts|tsx|mdx)'
  ],
  addons: [
    '@storybook/addon-docs',
    '@storybook/addon-a11y',
    '@storybook/addon-vitest'
  ],
  framework: {
    name: '@storybook/nextjs-vite',
    options: {}
  },
  staticDirs: ['../public'],
  viteFinal: async (viteConfig) =>
    mergeConfig(viteConfig, {
      // staticDirs owns the asset copy. A second writer can race Storybook
      // to create the same image directories in a production preview build.
      build: { copyPublicDir: false },
      resolve: {
        alias: [
          {
            find: '@/app/(dashboard)/guild-management/settings/actions',
            replacement: resolve(
              process.cwd(),
              '.storybook/fixtures/guild-settings.ts'
            )
          },
          {
            find: '@/app/(dashboard)/player-stats/search/[searchName]/actions',
            replacement: resolve(
              process.cwd(),
              '.storybook/fixtures/player-reports.ts'
            )
          },
          {
            find: '@tacticus/app-core/image-optimization',
            replacement: resolve(
              process.cwd(),
              '.storybook/fixtures/image-optimization.ts'
            )
          },
          {
            find: '@tacticus/app-core/error-handler',
            replacement: resolve(
              process.cwd(),
              '.storybook/fixtures/error-handler.ts'
            )
          },
          {
            find: /^@\/app\/lib\/db\/client$/,
            replacement: resolve(
              process.cwd(),
              '.storybook/fixtures/db-client.ts'
            )
          },
          { find: '@', replacement: resolve(process.cwd()) },
          // Resolve the workspace package to this checkout, not to whichever
          // checkout installed the root node_modules link.
          {
            find: /^@tacticus\/ui-kit$/,
            replacement: resolve(process.cwd(), 'packages/ui-kit/src/index.ts')
          }
        ]
      }
    })
}

export default config
