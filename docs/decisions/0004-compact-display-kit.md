# ADR 0004: Compact Display Kit

## Status

Accepted

## Context and Problem Statement

Report pages each chose their own card container, padding, status pill and
smallest text. On a phone the result was loose spacing, headers whose action
buttons crowded the title, and labels as small as 9px. The shared table had a
pinned first column but nothing showed that it scrolled further, and its header
left the screen. Tacticus Analytics has about sixty selectable themes, so any
fix has to hold in light, dark and special themes without changing what a status
means.

## Decision

Add a small kit of presentational primitives and build later page upgrades on it.

- **Where they live.** `Panel`, `Stat`, `Chip`, `SegmentedToggle` and `PageHeader`
  are product-neutral, import nothing from `app/`, and live in
  `packages/ui-kit/src` with the other primitives ([ADR 0002](0002-ui-kit-theme-tokens.md)).
  `MetricBar` composes `BarMeter`, which already lives in `app/components/ui`, so
  it lives there; a package may not import the app. Stories sit with the app's
  other stories because Storybook reads that directory.
- **Build on what exists.** `Chip` is `Badge` plus a glyph and a compact size, so
  the status tokens stay bound in one place. `MetricBar` extends `BarMeter`, which
  gained `target` (a tick, named in the bar's value text) and an `xs` size.
  `DataTable` gained `stickyHeader`, `maxHeight` and an edge shadow; no second
  table was added. `Panel` is canonical for new containers, `SegmentedToggle` for
  new view switches and `PageHeader` for title blocks. `Card`,
  `ModeTogglePillGroup` and per-page headings stay until their pages migrate.
- **Tokens only.** Surfaces, borders and text use `--card-bg`, `--card-border`,
  `--bg-secondary`, `--text-primary`, `--text-secondary`, the status tokens and
  the on-fill tokens of [ADR 0003](0003-on-fill-label-tokens.md). The selected
  segment is `bg-accent-wh40k` with `text-on-accent-wh40k`. No palette colour,
  white, black or hex appears in a kit class.
- **Status never rests on colour.** Chips carry the status in their text, and good,
  warn and bad add a glyph. A change in `Stat` shows an arrow shape and the figure,
  and says its direction and favourability to assistive technology. The selected
  segment is filled and bold, and exposes `aria-checked` or `aria-selected`.
- **Compact phone tier.** `--kit-gap`, `--kit-pad` and `--kit-row-y` in
  `app/globals.css` tighten below 640px (gap 12px to 8px, padding 14px to 10px).
  Primitives read the tokens, so pages carry no phone overrides for kit parts.
  Type steps down one size with `text-xs sm:text-sm` style pairs. Action areas
  keep the shared 44px minimum.
- **Text floor.** `micro` (10.5px) is the smallest text size in the kit.
  `tailwind-merge`, used by `cn`, is told that `text-micro` is a font size, or it
  would read it as a colour and drop a sibling `text-primary-wh40k`.

## Consequences

New pages get one container, one pill, one switch and one header. Older call
sites keep working and move over when their pages are upgraded. `text-2xs` and
the 9px and 10px sizes remain in older code, including `DataTable`'s dense
header, which an existing test pins; the guard covers the kit's own files, not
the whole app. The table edge shadow is drawn from the text
colour, so it reads as a light glow on dark themes and a shadow on light ones.

## Compliance and Verification Gates

```sh
npm test -- tests/components/DisplayKit.test.tsx tests/unit/config/display-kit-utilities.test.tsx tests/unit/design/display-kit-text-floor.test.ts
```

The component test covers the toggle's roles and keys, `Stat` and `Chip` cues,
`Panel` and `PageHeader` slots, `MetricBar`'s accessible value, the `DataTable`
sticky header and edge shadow, and `cn`. The utilities test compiles the real
stylesheet against every class the kit renders, checks `micro` and the rhythm
tokens, and rejects fixed colours. The floor test rejects text under 10.5px.

For a change to a kit primitive, render `UI/Display kit` in Storybook at 390px and
1440px in a dark, a light and a special theme, tab to the toggle and use the arrow
keys, and measure label contrast against the rendered fill (at least 4.5:1 for
normal text), compositing any translucent fill over its surface first.
