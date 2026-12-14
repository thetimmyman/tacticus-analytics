# Responsive presentation contract

This contract covers the desktop and phone navigation, filters and record presentations.
Existing page services, authorization, data collection and mutation rules remain
with their owners. [DESIGN.md](DESIGN.md) records visual conventions.

## Source and behavior ownership

Workspace visibility comes from `account-navigation.ts` and `workspaces.ts`.
Role, profile, cluster and release-stage filtering precede every navigation
representation: the desktop sidebar and both phone representations. The sidebar
and a bottom tab are presentations of that list, not additional permissions or a
second route registry. Page action callbacks retain the existing server authorization and
confirmation paths.

## Canonical UI Map

| Capability      | Canonical owner                          | Source of truth                        | Allowed variants                                | Verification                              |
| --------------- | ---------------------------------------- | -------------------------------------- | ----------------------------------------------- | ----------------------------------------- |
| Select/Listbox  | Existing native finite-option selects    | Caller-owned options and sort contract | Native operating-system popup                   | Keyboard selection and sort parity        |
| Table Selection | Existing caller-owned selection controls | Page data/action owner                 | Existing page scope only; no new bulk selection | Existing selection and confirmation tests |
| Scrollbar       | Global application stylesheet            | Theme surface and accent variables     | Contained wide-table scrolling                  | Native overflow and computed styles       |

Native selects retain the operating system popup, keyboard behavior and touch
interaction for finite options, including season, report filters and the table
sort column. The caller supplies valid options and handles changes; a placeholder
that cannot reset sorting is disabled. Searchable entity selection and date
controls keep their existing owners and are outside this change.

## State and ordering

- Both table and card presentations use the same resolved rows and sort state.
- Externally sorted or paginated rows retain the caller's order when requested.
- The caller owns dataset navigation and result counts. A responsive view does
  not turn a page of results into a claim about the entire dataset.
- Loading, empty, unavailable and missing observations keep their existing
  meanings. Card metadata is supplied by the page; the primitive invents none.
- Automatic cards use a real first column as their title. A caller with no table
  columns supplies an explicit card renderer instead.

## Navigation and actions

- From the `lg` breakpoint up, the desktop sidebar lists every visible
  workspace with its section links as labelled rows, and the slim top strip names
  the current page and carries the season selector and account menu. Below `lg`,
  neither renders and the phone bar and menu apply.
- Sidebar links carry the current season like the existing menu links; external
  destinations open in a new tab and say so to assistive technology.
- Exactly one sidebar row carries `aria-current="page"`: the most specific
  section for the current path. The current row is also marked by weight, fill
  and an edge bar, never by colour alone.
- Each workspace group is a toggle with an accurate expanded state; the group
  holding the current page is open, and it opens again on arrival in a workspace.
- Group toggles and rows are at least 44px high with a visible keyboard focus
  ring. The skip link remains the first focusable element.
- Labels, icons, focus rings and the current-row edge bar use the theme's primary
  text token, which clears 4.5:1 against the sidebar surface on every supported
  theme.

- Bottom tabs carry the current season like the existing menu links.
- The current workspace has a text label and `aria-current` state.
- An unavailable destination is removed by the shared visibility owner.
- A linked card does not nest action controls inside its link. Unlabeled table
  columns retain their controls after card fields; an empty heading is not a
  reason to remove an action.
- Page actions and destructive confirmations stay with their existing owners.
- Changing the phone representation must not lose a detail link or callback.
- Keep the season label, selected number and dropdown indicator distinct.
  Preserve query filters and the active section. Treat an empty list and a
  failed read separately. Return keyboard focus after a retry only when the
  reader has stayed on the picker.
- The hosted sync control occupies one header slot. Without workspace
  navigation its fallback clears the bottom bar and gesture area. Keep sticky
  saves a full row wide and clear of the bottom bar.
- Closing status, search or the account menu with Escape keeps the reader's
  place. Following an in-page link transfers focus to its destination.
- A status check never requests a manual sync. Distinguish the last successful
  update, the device connection, platform health and the current request.
- Announce new notifications without moving focus. Pause expiry while a notice
  is being read or the tab is hidden. Persistent messages require dismissal.

## Filters

The shared filter bar owns only presentation and secondary-filter disclosure.
Its search, primary filters, counts and reset behavior are supplied by the page.
Existing query ownership and server-side scope remain unchanged. Disclosure uses
a real button, visible focus and an accurate expanded state.

## Responsive verification

Verify the shell at a wide desktop width, the `lg` boundary and a phone width in
a light and a dark theme, including keyboard traversal of the sidebar. Verify
representative record cards, a comparison table, filter disclosure and
page actions at narrow phone widths and a desktop width. Exercise keyboard
sorting, navigation targets, long titles, empty/unavailable states and both
supported theme modes with synthetic data. Native component fixtures qualify
the changed layout families; they do not claim a new backend or device capability.

## Page finder

The search button and Ctrl+K or Command+K open the same dialog from the active
navigation bar. The shortcut leaves form fields, editors, menus and other dialogs
alone. The finder uses only the visible sections already supplied to that bar.
It filters locally by page and workspace, carries the selected season to internal
links, and labels external links that open in a new tab. No search history is saved.
Inactive sessions keep their limited menu.

The field starts empty. Type words in any order, then press Enter to follow the
first match. Up and Down move between results and the field. Each row is a link
that also works with Tab. Clear restores the list, and Escape restores focus.

## Account and guild setup

- A combined sign-in and registration view has one selected tab and a labelled
  panel. Arrows, Home and End move focus and change the visible form.
- Password reveal controls affect only their own field. They preserve the value
  and do not submit the form. Delivery, verification and redirects stay with
  the account flow.
- Enter in the invite field checks that code once. Claiming a roster entry
  requires the existing validation steps and a separate action.

## Daily briefing

- Both briefing tabs preserve the selected season and unrelated query options.
  Switching tabs never grants access to the officer view.
- Each readiness figure keeps its own destination and missing-data state.
  Full token balances, refill times and sync failures have text labels.
- Preserve unrounded boss health through target selection. Zero means defeated.
  Show a positive remainder below one percent and a prime just above its
  stop threshold distinctly.
- Keep the encounter link, confidence and advice visible. Use the player’s
  recorded damage per token only for comparable main bosses. Identify
  projected arrival separately and disclose the timing basis on request.
- Show the current and projected laps together. Label the fraction of stage boss
  HP dealt separately from lap cost. Suppress a projection once the guild passes
  its predicted lap.
- A missing target comparison is distinct from meeting or exceeding the
  target. Target source and guild average stay visible on small screens.

## Raid reports

- The season selector in the navigation owns the season. Jumping to a report
  brings its heading into view and moves keyboard focus to that section.
- The headline covers all rarities. The ledger states the damage scope and the
  selected token scope. It shows a per-token value only for comparable totals.
- Lap numbers follow the whole season even when the first lap has no results
  for the selected rarities. The ledger, chart, analysis and battle groups
  must agree. The prime summary line is not an extra encounter.
- Selecting a line in the damage legend also lists its lap values. A second
  selection restores all lines. The lap table and chart follow the same target.
- Battle filters, search and page size survive a failed read. Retry leaves
  them intact. Reset clears search and filters and keeps the chosen page size.
