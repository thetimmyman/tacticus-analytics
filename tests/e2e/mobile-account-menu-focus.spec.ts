import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test, expect, type Locator, type Page } from '@playwright/test'
import esbuild from 'esbuild'
import postcss from 'postcss'
import sharp from 'sharp'
import tailwindcss from '@tailwindcss/postcss'
import { getContrastRatio } from '@/app/lib/utils/contrast'

let compiledCss = ''
let harnessJs = ''

function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`
}

function parseComputedRgbToHex(rgb: string): string {
  const channels = rgb.match(/\d+/gu)?.map(Number)
  if (!channels || channels.length < 3) {
    throw new Error(`Unparseable computed color: ${rgb}`)
  }
  return rgbToHex(channels[0]!, channels[1]!, channels[2]!)
}

async function diffStats(
  before: Buffer,
  after: Buffer
): Promise<{ maxChannelDiff: number; visiblyChangedPixels: number }> {
  const beforeRaw = await sharp(before)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const afterRaw = await sharp(after)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const rawBefore = beforeRaw.data
  const rawAfter = afterRaw.data
  if (rawBefore.length !== rawAfter.length) {
    throw new Error('Screenshots differ in size')
  }
  let maxChannelDiff = 0
  let visiblyChangedPixels = 0

  for (let i = 0; i < rawBefore.length; i += 4) {
    const delta = Math.max(
      Math.abs(rawBefore[i]! - rawAfter[i]!),
      Math.abs(rawBefore[i + 1]! - rawAfter[i + 1]!),
      Math.abs(rawBefore[i + 2]! - rawAfter[i + 2]!)
    )
    if (delta > maxChannelDiff) maxChannelDiff = delta
    if (delta >= 32) visiblyChangedPixels += 1
  }

  return { maxChannelDiff, visiblyChangedPixels }
}

async function sampleGradientLabelContrast(
  page: Page,
  item: Locator
): Promise<{ minRatio: number; sampleCount: number }> {
  const box = await item.boundingBox()
  if (!box) throw new Error('Active menu item has no bounding box')

  const labelHex = parseComputedRgbToHex(
    await item.evaluate((el) => {
      const span = el.querySelector('span')
      if (!span) throw new Error('Active menu item label span missing')
      return getComputedStyle(span).color
    })
  )

  // Sample an unobstructed horizontal band inside the gradient above the label text.
  const bandShot = await page.screenshot({
    clip: {
      x: Math.ceil(box.x + 6),
      y: Math.ceil(box.y + 4),
      width: Math.max(1, Math.floor(box.width - 12)),
      height: 3
    }
  })
  const { data, info } = await sharp(bandShot)
    .raw()
    .toBuffer({ resolveWithObject: true })

  let minRatio = Infinity
  for (let x = 0; x < info.width; x += 1) {
    const idx = x * info.channels
    const bgHex = rgbToHex(data[idx]!, data[idx + 1]!, data[idx + 2]!)
    minRatio = Math.min(minRatio, getContrastRatio(labelHex, bgHex))
  }

  return { minRatio, sampleCount: info.width }
}

test.beforeAll(async () => {
  const from = path.resolve('app/globals.css')
  const stylesheet = readFileSync(from, 'utf8').replace(
    /^@source '(?!inline)[^']*';$/gmu,
    [
      "@source './components/navigation/**/*.{ts,tsx}';",
      "@source '../packages/ui-kit/src/radix-dropdown.tsx';",
      "@source '../packages/ui-kit/src/Avatar.tsx';"
    ].join('\n')
  )
  const processed = await postcss([tailwindcss()]).process(stylesheet, { from })
  compiledCss = processed.css

  const entry = `
    import React from 'react'
    import { createRoot } from 'react-dom/client'
    import { MobileNav } from './app/components/navigation/MobileNav'
    import { applyThemeToCSS, getGuildTheme } from './app/lib/theme-system'

    const params = new URLSearchParams(location.search)
    const themeCode = params.get('theme') || 'dark'
    const inactive = params.get('inactive') === '1'
    if (themeCode === 'light') {
      document.documentElement.setAttribute('data-theme', 'light')
    }
    applyThemeToCSS(getGuildTheme(themeCode))
    document.documentElement.classList.add('theme-loading')

    createRoot(document.getElementById('root')!).render(
      <MobileNav
        user={{ id: 'synthetic-user-1', email: 'player@example.test' }}
        profile={
          inactive
            ? null
            : {
                user_id: 'synthetic-user-1',
                role: 'member',
                guild_code: 'SYNTH',
                display_name: 'SynthPlayer',
                is_app_admin: false,
                avatar_url: null
              }
        }
        effectiveRole="member"
        currentSeason="90"
        hasProfile={!inactive}
        hideAnalytics={inactive}
        onLogout={() => {}}
      />
    )
  `

  const built = await esbuild.build({
    stdin: { contents: entry, resolveDir: process.cwd(), loader: 'tsx' },
    bundle: true,
    write: false,
    format: 'iife',
    jsx: 'automatic',
    define: {
      'process.env.NODE_ENV': '"production"',
      'process.env.NEXT_PUBLIC_RUNTIME_PROFILE': '"hosted"',
      'process.env.NEXT_PUBLIC_DEPLOYMENT_ENV': '"prod"',
      'process.env': '{}'
    },
    plugins: [
      {
        name: 'synthetic-browser-stubs',
        setup(build) {
          build.onResolve({ filter: /^next\/navigation$/ }, () => ({
            path: 'next-navigation',
            namespace: 'stub'
          }))
          build.onLoad(
            { filter: /^next-navigation$/, namespace: 'stub' },
            () => ({
              resolveDir: process.cwd(),
              contents:
                'export const usePathname = () => "/home"; export const useRouter = () => ({ push() {}, replace() {}, prefetch() {} }); export const useSearchParams = () => new URLSearchParams();',
              loader: 'js'
            })
          )
          build.onResolve({ filter: /^next\/link$/ }, () => ({
            path: 'next-link',
            namespace: 'stub'
          }))
          build.onLoad({ filter: /^next-link$/, namespace: 'stub' }, () => ({
            resolveDir: process.cwd(),
            contents:
              'import React from "react"; export default React.forwardRef(function Link({ href, prefetch, ...props }, ref) { return React.createElement("a", { ...props, href: typeof href === "string" ? href : String(href), ref }); });',
            loader: 'js'
          }))
          build.onResolve({ filter: /SeasonSelector/ }, () => ({
            path: 'season-selector',
            namespace: 'stub'
          }))
          build.onLoad(
            { filter: /^season-selector$/, namespace: 'stub' },
            () => ({
              resolveDir: process.cwd(),
              contents:
                'export default function SeasonSelector() { return null; }',
              loader: 'js'
            })
          )
          build.onResolve({ filter: /MemberName/ }, () => ({
            path: 'member-name',
            namespace: 'stub'
          }))
          build.onLoad({ filter: /^member-name$/, namespace: 'stub' }, () => ({
            resolveDir: process.cwd(),
            contents:
              'export function MemberName({ value, fallback }) { return value ?? fallback ?? ""; }',
            loader: 'js'
          }))
          build.onResolve({ filter: /^@\/app\/lib\/logging\/client$/ }, () => ({
            path: 'logging-client',
            namespace: 'stub'
          }))
          build.onLoad(
            { filter: /^logging-client$/, namespace: 'stub' },
            () => ({
              resolveDir: process.cwd(),
              contents:
                'export const createComponentLogger = () => ({ error() {}, warn() {}, info() {}, debug() {} });',
              loader: 'js'
            })
          )
        }
      }
    ]
  })
  harnessJs = built.outputFiles[0]!.text
})

async function mountMobileMenu(
  page: Page,
  themeCode: string,
  inactive = false
): Promise<void> {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('http://synthetic.local/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: `<!doctype html><html><head><meta charset="utf-8"><style>${compiledCss}</style></head><body><div id="root"></div><script>${harnessJs.replace(/<\/script>/gu, '<\\/script>')}</script></body></html>`
    })
  })
  await page.goto(
    `http://synthetic.local/?theme=${themeCode}&inactive=${inactive ? '1' : '0'}`
  )
}

for (const themeCode of ['light', 'dark', 'IH_LOYALIST']) {
  test(`shows visible keyboard focus on the active mobile account-menu link and preserves CTA contrast (${themeCode})`, async ({
    page
  }) => {
    // 1. Direct ArrowDown entry when the active workspace link is the first item.
    await mountMobileMenu(page, themeCode, true)
    const trigger = page.getByRole('button', {
      name: 'Open account and navigation menu'
    })
    await trigger.click()

    const home = page.getByRole('menuitem', { name: 'Home' })
    const explore = page.getByRole('menuitem', { name: 'Explore' })
    await expect(home).toBeVisible()

    const box = (await home.boundingBox())!
    const clip = {
      x: Math.max(0, Math.floor(box.x - 6)),
      y: Math.max(0, Math.floor(box.y - 6)),
      width: Math.ceil(box.width + 12),
      height: Math.ceil(box.height + 12)
    }

    const restingShot = await page.screenshot({ clip })
    const restingContrast = await sampleGradientLabelContrast(page, home)
    expect(restingContrast.sampleCount).toBeGreaterThan(20)
    expect(restingContrast.minRatio).toBeGreaterThanOrEqual(4.5)

    // ArrowDown enters directly onto the active Home link with a visible outline.
    await page.keyboard.press('ArrowDown')
    await expect(home).toBeFocused()

    const focusedStyle = await home.evaluate((el) => {
      const style = getComputedStyle(el)
      const rootStyle = getComputedStyle(document.documentElement)
      return {
        focusVisible: el.matches(':focus-visible'),
        outlineStyle: style.outlineStyle,
        outlineWidth: style.outlineWidth,
        outlineOffset: style.outlineOffset,
        outlineColor: style.outlineColor,
        dropdownBg: rootStyle.getPropertyValue('--dropdown-bg-solid').trim()
      }
    })
    expect(focusedStyle.focusVisible).toBe(true)
    expect(focusedStyle.outlineStyle).toBe('solid')
    expect(focusedStyle.outlineWidth).toBe('2px')
    expect(focusedStyle.outlineOffset).toBe('2px')

    const outlineContrast = getContrastRatio(
      parseComputedRgbToHex(focusedStyle.outlineColor),
      focusedStyle.dropdownBg
    )
    expect(outlineContrast).toBeGreaterThanOrEqual(4.5)

    const focusedShot = await page.screenshot({ clip })
    const entryDiff = await diffStats(restingShot, focusedShot)
    expect(entryDiff.maxChannelDiff).toBeGreaterThanOrEqual(100)
    expect(entryDiff.visiblyChangedPixels).toBeGreaterThanOrEqual(200)

    const focusedContrast = await sampleGradientLabelContrast(page, home)
    expect(focusedContrast.minRatio).toBeGreaterThanOrEqual(4.5)

    // Move to another menu item and verify the active item's focus indicator clears.
    await page.keyboard.press('ArrowDown')
    await expect(explore).toBeFocused()
    const awayOutlineStyle = await home.evaluate(
      (el) => getComputedStyle(el).outlineStyle
    )
    expect(awayOutlineStyle).toBe('none')
    const awayShot = await page.screenshot({ clip })

    // Move back to the active item and verify visible focus returns.
    await page.keyboard.press('ArrowUp')
    await expect(home).toBeFocused()
    const returnedStyle = await home.evaluate((el) => ({
      focusVisible: el.matches(':focus-visible'),
      outlineStyle: getComputedStyle(el).outlineStyle,
      outlineWidth: getComputedStyle(el).outlineWidth
    }))
    expect(returnedStyle).toEqual({
      focusVisible: true,
      outlineStyle: 'solid',
      outlineWidth: '2px'
    })
    const backShot = await page.screenshot({ clip })
    const returnDiff = await diffStats(awayShot, backShot)
    expect(returnDiff.maxChannelDiff).toBeGreaterThanOrEqual(100)
    expect(returnDiff.visiblyChangedPixels).toBeGreaterThanOrEqual(200)

    // Hover state preserves filter-none and >= 4.5:1 label contrast along the gradient.
    await home.hover()
    const hoverFilter = await home.evaluate((el) => getComputedStyle(el).filter)
    expect(hoverFilter).toBe('none')
    const hoveredContrast = await sampleGradientLabelContrast(page, home)
    expect(hoveredContrast.minRatio).toBeGreaterThanOrEqual(4.5)
  })
}

for (const themeCode of ['light', 'dark']) {
  test(`preserves visible keyboard focus when navigating through the active-member mobile menu (${themeCode})`, async ({
    page
  }) => {
    await mountMobileMenu(page, themeCode, false)
    const trigger = page.getByRole('button', {
      name: 'Open account and navigation menu'
    })
    await trigger.focus()
    await page.keyboard.press('ArrowDown')

    const headerProfile = page
      .getByRole('menuitem', { name: 'Profile' })
      .first()
    const home = page.getByRole('menuitem', { name: 'Home' })
    const roster = page.getByRole('menuitem', { name: 'Roster' })

    await expect(headerProfile).toBeFocused()
    await page.keyboard.press('ArrowDown')
    await expect(home).toBeFocused()
    expect(
      await home.evaluate((el) => ({
        focusVisible: el.matches(':focus-visible'),
        outlineStyle: getComputedStyle(el).outlineStyle,
        outlineWidth: getComputedStyle(el).outlineWidth
      }))
    ).toEqual({
      focusVisible: true,
      outlineStyle: 'solid',
      outlineWidth: '2px'
    })

    await page.keyboard.press('ArrowDown')
    await expect(roster).toBeFocused()
    expect(await home.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe(
      'none'
    )

    await page.keyboard.press('ArrowUp')
    await expect(home).toBeFocused()
    expect(await home.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe(
      'solid'
    )
  })
}
