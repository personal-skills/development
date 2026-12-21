# Admin panel layout (default preset; a reference or the style spec overrides)

Desktop 1920 x 1080 (also check 1440 x 900). Colours, font and radius come from the project tokens. An admin panel is a work tool: the person wants to see what needs them, find one thing and act. Build with the helpers in `scripts/admin.js`; do not hand-draw tables, charts or KPI cards.

## Before drawing: the console brief

Write into `style-spec.md`, per admin screen: its job; the role's next action from it; which recipe below; the columns or fields with real widths; which numbers it shows and what decision each serves; the accent's only uses. A screen that cannot name a decision or action for a block loses the block.

## Shell
- Sidebar 248 to 280: logo, grouped items 40 to 44 high with icon and label, counts only where something waits, active item filled or tinted, account and log out at the bottom. More than 12 items: collapsible groups.
- Top bar 64 to 72: breadcrumb or section name, global search, notifications, account. Do not repeat the account in both bars.
- Page header inside the content: title (H1), one line, primary button at the right. Sub-pages add back or breadcrumb and put record status beside the title.
- Content padding 24 to 32, one 12-column grid, gaps 16 or 24.

## Overview (every admin panel lands here)
It summarises data the product already has; it adds no new feature. Top to bottom:
1. **Needs attention**: a queue of real items (name, why, age, one button each) or counts that open a filtered list.
2. **Key numbers**: 3 to 5, each with period and comparison ("+8% vs last 30 days"). No number without a use.
3. **One chart** 8 columns wide, 280 to 360 high, with title, unit, axis labels and a readable headline value.
4. 4 columns beside it: top or newest items, or recent activity with who and when.
Two or more levels of importance: never four equal cards and nothing else.

## List
- Toolbar (56): views or status tabs with counts, search 280 to 400 wide (never stretched), filters that are real selects with chevrons, primary button if not in the page header. Show active filters and "Clear".
- Table: header 40 to 44; rows 48 to 56 (two-line 56 to 64); 12 or more rows visible at 1080 when the data exists; pagination pinned with the range and total.
- Columns: give each a width that fits its content. First column at most about 360 to 420 (thumbnail or avatar, name, one detail). Text left, numbers right, header aligned with cells. **No gap between neighbouring columns over about 30% of the table**: if width is left, add columns the role needs (owner, updated, usage, next step), or a detail panel (recipe B). Never leave it as space.
- Show sort on the sorted column. Checkboxes and a bulk bar where the role acts on many. One or two quiet row actions, the rest in a menu; the row opens the record.
- Status is a pill with a word. A mini bar only if it has a stated maximum.
- A stat strip is not default: add it only when those numbers change what the person does on this list; never copy the same four-card strip onto every list, and no sparklines without period and value.

List recipes (pick by content; switch when a screen keeps failing):
- **A Full table**: many comparable fields.
- **B Table 8 columns + detail panel 4**: few fields, triage work.
- **C Media grid** (4 to 5 per row) with filters: items chosen by picture.
- **D Board or grouped list**: work that moves through states or dates.

## Detail
- Header band: identity, status, 3 to 5 key facts, actions together at the right (primary first; destructive in a menu or a separate danger zone, never the loudest).
- Body: tabs when there are more than three groups; 8 columns of main content (history, items, chart) and 4 of facts and related records. Facts in label-value pairs with the value close to the label, not across the screen.
- Recipes: **A** header + 8/4; **B** header + tabs + one wide table; **C** timeline down the middle for activity-led records.

## Editor
- Back or breadcrumb, title, save state ("Unsaved changes", "Saved 10:42"), one primary Save or Publish; Preview secondary.
- Right control per field: select with chevron, toggle, number with unit, date picker, upload with format and size; field width hints at length; help text and inline errors.
- Recipes: **A** form 7 to 8 columns + sticky settings and preview 4 to 5; **B** steps for long creation; **C** 480 to 560 drawer for up to about 8 fields (longer: use A). Never two half-empty equal boxes.
- Reorderable items: compact rows 48 to 56 with drag handle, quiet icon actions and a total.

## Charts
Bars start at zero; line for time, bar for compare; no pie or gauge to compare more than three things; title, unit, period, axis labels, direct labels or legend with names; the same series keeps the same colour everywhere.

## Colour and density
Neutral surfaces carry the screen. Accent covers roughly 10% of the screen or less: primary button, active nav item, key series, selection. Not every badge, bar, link and icon. One radius per component type; desktop buttons 36 to 40, inputs 36 to 40, not pill-shaped full-width blocks.

## Auth (log in, forgot password, check email, reset, and their states)
Two equal halves with padding 16 and gap 16: photo with rounded corners and no text on it; on the other side the logo above a centred card (560 to 620 wide, padding 40): centred heading and line, fields 20 apart, forgot link right, full-width button, back link under it. No photo available: a brand panel with the logo and one line.

## States
Empty: explain and one action; hide filters, tabs and stats that have nothing to work on. Loading: skeletons in the same places. Error: no stats or counts, message and retry. Search with no results: say so and offer to clear. Keep the shell in all.

## Never
Content bunched at the top with empty space below; rows or cards touching; charts beside "No data"; a table stretched to fill the width with a blank middle; the same page template with only the words swapped for jobs that differ.
