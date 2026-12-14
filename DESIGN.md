---
version: alpha
name: Tacticus Analytics
description: Compact guild analytics with theme-aware surfaces and readable comparison data.
colors:
  primary: '#60a5fa'
  light-primary: '#1d4ed8'
  dark-background: '#07090e'
  dark-text: '#f3f5f8'
  light-background: '#f4f6f9'
  light-text: '#0f172a'
typography:
  sans:
    fontFamily: 'Inter Variable, Inter, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif'
  mono:
    fontFamily: 'ui-monospace, monospace'
rounded:
  DEFAULT: '0.5rem'
  md: '0.375rem'
spacing:
  phone-navigation: '4rem'
  desktop-sidebar: '15rem'
  desktop-top-strip: '3rem'
  content-column: '1680px'
  card-padding: '0.75rem'
components:
  card:
    rounded: '{rounded.DEFAULT}'
    padding: '{spacing.card-padding}'
  phone-navigation:
    height: '{spacing.phone-navigation}'
    textColor: '{colors.primary}'
  phone-navigation-light:
    textColor: '{colors.light-primary}'
  desktop-sidebar:
    width: '{spacing.desktop-sidebar}'
    textColor: '{colors.dark-text}'
  desktop-top-strip:
    height: '{spacing.desktop-top-strip}'
  action:
    height: '44px'
  page-dark:
    backgroundColor: '{colors.dark-background}'
    textColor: '{colors.dark-text}'
  page-light:
    backgroundColor: '{colors.light-background}'
    textColor: '{colors.light-text}'
---

# Tacticus Analytics Design System

## Overview

### Creative North Star

A guild operations desk: recognizable game imagery and a restrained theme accent
surround clear names, counts and comparisons. The data carries the emphasis.
Phone layouts make each report usable during play without turning every number
into a large dashboard tile.

### Product context and register

The product serves players comparing raid, roster and guild-war information, as
described in [README.md](README.md). It is a product interface with English
control labels. User-supplied names may contain other scripts and must remain
readable. This change introduces no new language or market-specific workflow.

Keep the existing theme system, game imagery, Lucide icons and compact utility
type. Avoid a marketing hero, decorative statistics, a second navigation taxonomy
or a new palette for phone screens. Desktop and phone present one set of workspace
definitions; neither owns a destination the other cannot reach.

Runtime tokens are authoritative. This document records their use; it does not
generate a competing token set. `app/globals.css` supplies fallbacks and
`app/lib/theme-system.ts` and `app/lib/themes/definitions/special-themes.ts`
supply user-selected themes. Theme changes must not
change the meaning of a status or permission.

## Colors

The frontmatter records default dark and light values. Shared surfaces use
`--card-bg`, `--card-border`, `--surface-well`, `--dropdown-bg-solid`, `--text-primary`,
`--text-secondary`, `--primary` and `--hover-bg`, allowing the selected theme to
override them. Recessed wells (`--surface-well`) step between `--bg-primary` and
`--card-bg` so inset panels, segmented trays, table headers and progress tracks stay
distinct from card bodies across every theme. Phone chrome and the desktop sidebar use the solid dropdown surface so labels
remain readable in both light and dark themes. The sidebar and its top strip draw
every label, icon, focus ring and current-row edge bar in `--text-primary`: the
secondary text and primary accent tokens do not clear contrast on every
user-selectable theme surface, so they are not relied on there. The accent only
tints the current row's fill.

Color reinforces text and icons. It never supplies the only status, sort
direction, selected destination or failure indication. Focus uses the theme's
primary accent. Forced-color mode keeps system-operable scrollbars.

## Typography

Use the same locally served Inter family for content and controls. It uses
a variable weight range and loads the Unicode subsets needed for the current
text. The system stack remains available while files load and for scripts
outside that range. Both the product and the component previews use the same
font files. Keep monospace utilities and use tabular figures for comparisons. Phone presentation reduces padding before reducing body text.
Small navigation labels remain at the existing utility scale, with complete
workspace labels; report titles wrap rather than being ellipsized.

## Layout

The shared `lg` breakpoint separates phone chrome from desktop chrome. From `lg`
up, the desktop sidebar is a fixed, full-height 15rem rail listing each visible
workspace with its section links as labelled rows. The workspace holding the
current page is open and the others fold behind a toggle; one row carries the
current-page state, the most specific match. A 3rem top strip beside it names the
current workspace and section and carries page search, the season selector,
hosted sync status and the account menu. The native season picker keeps a
fixed width at each breakpoint. It shows the Season label or a compact S,
the selected number and a theme-aware chevron. While the list loads, retain
the active season. A failed request offers retry in that same space.

The page offsets itself by `--desktop-sidebar-width` on the root element,
and main content sits in a centered column up to 1680px wide, so wide screens
gain margins rather than empty space on one side. The sidebar and the phone
navigation read the same filtered workspace definitions. Phone
navigation exposes at most five configured workspaces and leaves every other
visible destination in the account/navigation menu. Both read the same filtered
workspace definitions.

`--mobile-navigation-height` owns the 4rem navigation row, including its border.
Its height accommodates complete labels without shrinking the text. Content bottom reserve
and a sticky page-action bar reference that same token and add the safe-area
inset. A phone viewport must not place the last record or an action underneath
the navigation bar. A single sync control lives in the active header. Signed-in
pages without workspace navigation fall back to the corner slot above the safe
area. Sticky actions use the same navigation offset with the full report width.
Desktop pages keep their existing document scrolling.

Use cards where a report is read one record at a time. Preserve labelled,
contained horizontal tables for numeric matrices that require comparison. A
responsive representation retains the same ordering, actions and observed state.

## Elevation & Depth

Use the existing card border and surface hierarchy. Static records do not gain
decorative elevation. Menus and dialogs retain their existing overlay owners;
phone navigation and page actions remain below modal interaction layers.

## Shapes

Keep the existing rounded card and control families. Compact spacing must not
reduce an action's touch area below its shared 44px minimum; sidebar rows and group
toggles are 44px high. The phone navigation
row is 64px high before the safe-area inset.

## Components

| Concern                            | Runtime owner                                                          |
| ---------------------------------- | ---------------------------------------------------------------------- |
| Theme values and global scrollbars | `app/globals.css`, `app/lib/theme-system.ts`                           |
| Workspace visibility               | `app/components/navigation/account-navigation.ts`, `workspaces.ts`     |
| Phone chrome                       | `MobileNav`, `MobileTabBar`                                            |
| Desktop chrome                     | `DesktopChrome`, `DesktopSidebar`, `DesktopTopStrip`                   |
| Record cards and page actions      | `MobileCardList`, `MobileActionBar`                                    |
| Sorting and responsive table rows  | `packages/ui-kit/src/DataTable.tsx`                                    |
| Sync control and fallback position | `SyncStatusDialog`, `app/components/ui/corner-stack.ts`                |
| Filter disclosure                  | `app/components/ui/FilterBar.tsx`                                      |
| Dialog confirmation                | Existing shared `ConfirmDialog` and page action owner                  |
| Card container for new displays    | `Panel` (`packages/ui-kit/src/Panel.tsx`)                              |
| Label and value, with change       | `Stat` (`packages/ui-kit/src/Stat.tsx`)                                |
| Status and scope pills             | `Chip`, a compact `Badge` (`packages/ui-kit/src/Chip.tsx`)             |
| View or mode switch                | `SegmentedToggle` (`packages/ui-kit/src/SegmentedToggle.tsx`)          |
| Page title block                   | `PageHeader` (`packages/ui-kit/src/PageHeader.tsx`)                    |
| Bar, target tick and stat cluster  | `MetricBar` over `BarMeter` (`app/components/ui`)                      |
| Compact rhythm and type floor      | `--kit-*` tokens in `app/globals.css`, `micro` in `tailwind.config.ts` |

### Display kit

`Panel`, `Stat`, `Chip`, `SegmentedToggle`, `PageHeader` and `MetricBar` are the
foundation for compact report displays; [ADR 0004](docs/decisions/0004-compact-display-kit.md)
records why and where they live. They read only the runtime theme tokens and the
status and on-fill tokens, never a fixed colour. Where they overlap an older
component, the new one is canonical for new work:

| Need                             | Canonical                         | Existing component, kept for current call sites |
| -------------------------------- | --------------------------------- | ----------------------------------------------- |
| Container with header and footer | `Panel`                           | `Card` family, `card-wh40k`                     |
| Small status pill                | `Chip` (wraps `Badge`)            | `Badge` stays the base                          |
| Boxed single figure              | `MetricCard`                      | `Stat` is the unboxed figure inside a `Panel`   |
| Progress bar                     | `BarMeter`; `MetricBar` for a row | none                                            |
| Mode or view switch              | `SegmentedToggle`                 | `ModeTogglePillGroup`                           |
| Title block                      | `PageHeader`                      | per-page headings                               |
| Table                            | `DataTable`, always               | none; no second table is added                  |

`DataTable` also takes `stickyHeader` (with `maxHeight`) and always shows an edge
shadow on a side that has more columns beyond it. The column arrows appear
only when the table overflows. Give a rich header a short `sortLabel` so its
mobile option, sort control and announcement use the same words. Keep any
longer explanation in `headerTitle`. Sortable headers use uppercase monospace `micro`
(10.5px) type and at least 44px of height. For wide comparisons, leave the first column available
for a row identifier that can wrap while the other columns move. Tables with
at least five columns and no card layout pin that column automatically. Set
`stickyFirstColumn` on a report with `mobileCard` to keep its row labels in
view on wider screens as well.

### Compact phone tier

Below 640px the kit tightens through two tokens, `--kit-gap` (section rhythm,
12px, 8px on phones) and `--kit-pad` (panel padding, 14px, 10px on phones), and by
stepping type down one size (`text-xs sm:text-sm`). Pages do not carry their own
phone overrides for kit parts; use `kit-stack` for a column of panels. Panel and
page-header actions stack under the title on phones by default. For a short
shortcut beside a short title, `PageHeader inlineActions` keeps them together
when they fit. Longer actions wrap to the next line. Touch targets stay 44px:
`SegmentedToggle` segments are 44px high below 640px.

### Text floor

The smallest text a kit primitive may use is `micro`, 10.5px
(`text-micro`, `tailwind.config.ts`). `text-2xs` (10px) and smaller arbitrary
sizes stay out of the kit files; `tests/unit/design/display-kit-text-floor.test.ts`
fails if a kit file or the kit's stylesheet block goes below it. Phone does not
lower the floor.

The finite sort-column picker uses a native select: operating-system-owned popup
geometry and keyboard interaction are intentional. It cannot offer a sort-reset
operation that the shared sort contract does not support.

## Do's and Don'ts

- Keep complete record titles, known states and reachable controls.
- Preserve source ownership and distinguish unavailable data from an observed zero.
- Reuse current render callbacks; responsive presentation does not authorize an action.
- Use the existing native dialog and confirmation owner for deliberate actions.
- Keep wide tables contained and make sideways scrolling discoverable.
- Verify light and dark themes, narrow widths, keyboard input and the last record.
- Offset sticky page headers by the 3rem top strip, not by a fixed constant of their own.
- Follow [UX-CONTRACT.md](UX-CONTRACT.md) for the responsive presentation contract.

### Finding a page

The top strip exposes a labelled search button with a shortcut hint. The phone
bar uses the same button with a search icon and accessible name. Its dialog stays
near the top when the list narrows. Rows pair a page name with its workspace,
with a check on the current page and an arrow for external destinations.
A line connects the open sidebar group and a stronger bar marks the selected
section. The active phone tab has a top marker, heavier icon and tinted fill.

### Updates and feedback

The header status control opens the latest guild reading and, on the hosted
dashboard, the platform report. Checking again reads both available sources.
Only the labelled sync action requests an update. A completed request and the
last confirmed update are independent.

Temporary messages share a bounded notification area. Use the solid menu
surface with a type icon, readable text and a full-size dismiss action. Leave
the invoking control focused and keep the area clear of keyboard targets.
Pause expiration while reading, during modal isolation and in hidden tabs.

### First visit

The public landing page pairs a direct route to signup and guild discovery
with a clearly labelled sample raid report. Its boss selector updates a single
cumulative series, portrait and token summary. A separate strip presents public
totals, with a date for the fallback snapshot. The player ranking toggle
reorders only the public set returned by the existing reader. Keep rounded
damage marked, show unavailable and empty states separately, and keep creator
resources accessible from the community section.

### Account access

Sign-in, registration, verification and recovery share one reading column. The
brand links home. In the combined view the brand owns the page heading and the
form sits below a keyboard-operated tab list. Password visibility belongs to
each field. Recovery stays next to the password, before alternative providers.

Guild setup leads with linking a roster entry. The invite code, leadership and
roadmap routes are whole links. Account management sits outside that list and
retains its separate confirmation. A short or rejected code keeps the invite
field and its error together.

### Daily briefing

The five linked figures lead into the personal recommendation and season
outlook. Keep the action, confidence and underlying checks together. The ring
around the target portrait marks tenths of its health. Keep the numeric
reading visible with the portrait. Compare the player’s recorded damage per
token on two aligned tracks with the same zero and maximum. When the timing
rule selects a future boss, that boss is the comparison. Otherwise show the
earliest comparable main with an estimated arrival. The explanation opens
in place and names the evidence behind the timing estimate.

A short lap path marks
the guild's current lap and its projected destination. Keep stage boss damage
separate from the token cost of a lap. Hide estimates overtaken by the live
lap. Token details, announcements, recent changes and personal performance follow
without changing their data sources.

The officer view uses the same heading and query state. A member without
officer access has a single view. No officer panel is mounted for that member.
