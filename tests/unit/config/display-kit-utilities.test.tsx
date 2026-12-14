// @vitest-environment node
import { readFileSync } from 'node:fs'
import path from 'node:path'
import postcss, { type Root } from 'postcss'
import tailwindcss from '@tailwindcss/postcss'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it } from 'vitest'
import {
  Chip,
  DataTable,
  PageHeader,
  Panel,
  SegmentedToggle,
  Stat
} from '@tacticus/ui-kit'
import { MetricBar } from '@/app/components/ui/MetricBar'

/**
 * The display kit renders only utilities the application stylesheet defines,
 * and binds its surfaces and labels to theme tokens, never to fixed colours.
 */

const noop = () => undefined
const page = [
  createElement(
    PageHeader,
    {
      title: 'T',
      kicker: 'K',
      meta: 'M',
      description: 'D',
      actions: createElement('i')
    },
    null
  ),
  ...(['default', 'inset', 'raised'] as const).map((variant) =>
    createElement(
      Panel,
      {
        variant,
        kicker: 'K',
        title: 'T',
        meta: 'M',
        actions: createElement('i'),
        footer: 'F'
      },
      'B'
    )
  ),
  createElement(Stat, {
    label: 'L',
    value: 'V',
    delta: { value: '1', direction: 'up', tone: 'good' }
  }),
  createElement(Stat, {
    label: 'L',
    value: 'V',
    size: 'lg',
    align: 'end',
    delta: { value: '1', direction: 'down', tone: 'bad' }
  }),
  ...(['neutral', 'accent', 'good', 'warn', 'bad'] as const).map((tone) =>
    createElement(Chip, { tone, children: 'C' })
  ),
  createElement(SegmentedToggle, {
    label: 'L',
    value: 'a',
    onChange: noop,
    options: [
      { value: 'a', label: 'A' },
      { value: 'b', label: 'B', disabled: true }
    ]
  }),
  createElement(MetricBar, {
    label: 'L',
    value: 40,
    target: 60,
    stats: [{ key: 'a', label: 'A', value: '1' }]
  }),
  createElement(DataTable<{ id: string }>, {
    rows: [{ id: 'a' }],
    columns: [{ key: 'a', header: 'A', render: () => 'x' }],
    rowKey: (row) => row.id,
    stickyHeader: true
  })
]

const markup = page.map((element) => renderToStaticMarkup(element)).join('')
const tokens = [
  ...new Set(
    [...markup.matchAll(/class="([^"]*)"/gu)].flatMap((m) =>
      (m[1] ?? '').split(/\s+/u).filter(Boolean)
    )
  )
]

function selectorFor(token: string): string {
  return `.${token.replace(/[^a-zA-Z0-9_-]/gu, '\\$&')}`
}

function hasRule(root: Root, token: string): boolean {
  const needle = selectorFor(token)
  let found = false
  root.walkRules((rule) => {
    if (
      rule.selectors.some(
        (selector) =>
          selector.startsWith(needle) &&
          !/[a-zA-Z0-9_-]/u.test(selector.charAt(needle.length))
      )
    ) {
      found = true
    }
  })
  return found
}

let stylesheet: Root

beforeAll(async () => {
  const from = path.resolve('app/globals.css')
  const source = readFileSync(from, 'utf8').replace(
    /^@source '(?!inline)[^']*';$/gmu,
    ''
  )
  const input = `${source}\n@source inline('${tokens.join(' ')}');`
  const { css } = await postcss([tailwindcss()]).process(input, { from })
  stylesheet = postcss.parse(css)
}, 60_000)

describe('display kit utilities', () => {
  it('resolves every class the kit renders', () => {
    // Marker classes carry no declarations of their own.
    const missing = tokens.filter(
      (token) =>
        !['group', 'peer'].includes(token) &&
        // Icon marker classes and the sibling-spacing wrapper selector carry no rule of their own.
        !/^(lucide|space-)/u.test(token) &&
        !hasRule(stylesheet, token)
    )
    expect(missing).toEqual([])
  })

  it('emits the micro font size at 10.5px', () => {
    let rule = ''
    stylesheet.walkRules('.text-micro', (found) => {
      rule += found.toString()
    })
    expect(rule).toContain('0.65625rem')
  })

  it('defines the rhythm tokens, tighter below 640px', () => {
    const css = stylesheet.toString()
    expect(css).toMatch(/--kit-gap:\s*0\.75rem/u)
    expect(css).toMatch(
      /max-width:\s*639\.98px\)\s*\{\s*:root\s*\{[^}]*--kit-gap:\s*0\.5rem[^}]*--kit-pad:\s*0\.625rem/u
    )
  })

  it('defines the recessed well token for inset panels, trays and tracks', () => {
    const css = stylesheet.toString()
    expect(css).toMatch(/--surface-well:\s*color-mix\(/u)
  })

  it('uses no fixed colour: no palette, white, black or hex in kit classes', () => {
    const fixed = tokens.filter((token) =>
      /(^|:)(bg|text|border|ring|shadow|from|to|via|fill|stroke)-(white|black|transparent-?x|(slate|gray|zinc|neutral|stone|red|green|blue|yellow|amber|emerald|sky|cyan|purple|orange)-\d+|\[#)/u.test(
        token
      )
    )
    expect(fixed.filter((t) => !t.endsWith('-transparent'))).toEqual([])
  })
})
