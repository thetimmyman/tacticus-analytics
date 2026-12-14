import type { ImageLoaderProps } from 'next/image'

export * from '../../packages/app-core/src/image-optimization'

// Storybook serves public assets directly and has no Next.js image endpoint.
export function bossPortraitLoader({ src, width }: ImageLoaderProps) {
  return `${src}?w=${width}`
}
