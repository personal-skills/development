# Components (build before any screen)

`scripts/components.js` creates: icon set, Button (Primary, Secondary, Outline, Destructive, Disabled), Textfield (Default, Error), Social button, List row, Top bar, Tab bar, Status pill, Dialog, Sheet, Toast, Banner, Empty state, Stat card, Sidebar.

Then:
1. Restyle them to the style spec (card treatment, radius, elevation, type) so the screens look like the chosen preview, not like the defaults.
2. Add the product's own components, one for each thing that repeats: for example a booking card, menu item, price summary, chart, progress ring, table row, media header, filter chips, segmented tabs, calendar day. Use auto layout, variables, text styles and component properties.
3. Screens use instances. A change is made once, in the component.

## Surfaces
- Cards follow the style's treatment consistently: border, soft shadow or tonal fill. Never heavy shadows.
- Light theme usually needs a border or soft shadow (`Elevation/Card`) to separate white cards from the background.
- Inputs have a visible edge.

## Consoles
Before any admin or web-app screen, load `scripts/admin.js` after `lib.js` in every build step and use its `pageHeader`, `kpi`, `toolbar`, `table`, `barChart`, `select` and `keyValues`. Missing something that repeats (a drawer form, a queue item, an activity row): add a helper or component first.
