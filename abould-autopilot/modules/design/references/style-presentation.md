# Showing styles so a person can choose

A style the user cannot picture cannot be chosen. A tested failure: 20 home-screen sketches on one layout, differing in radius, border and font, told the user nothing.

## How many
Draw 4 directions fully on the Figma board. In the chat picker, the user may be offered up to 20 (the team's preference), as long as each differs in structure; a picked style that is not yet on the board is drawn and checked there before building.

## Directions must differ in structure
Each direction differs from the others in at least four of: home composition, way of picking the main thing (e.g. date strip, month calendar, vertical agenda, accordion), list layout, status display, navigation bar, admin or desktop layout. Fonts and radius alone do not count. Same colour theme and same content in all, so only the design differs.

## Console screens
When the product has an admin panel or web app, show each direction on its overview and one list screen at desktop size, built to [admin-layout.md](admin-layout.md), not the phone style stretched. The console is picked on those, not on the mobile screens.

## Screens
Per direction: home, the main list, the main action screen, the detail or status screen, and one admin or desktop screen if the product has one. Use the plan's screens with realistic content. Real icons, auto layout, finished quality: what they see is what will be built.

## Board (its own page)
- Top: the home screens side by side, letters only.
- One row per direction: label card, then the screens; the same screen in the same column in every row, with a caption above each.
- Label card: letter, name, "Choose this if…", three short tags, one honest trade-off. Write board labels in the user's language.
- A short "how to choose" card. Keep your recommendation off the board and give it in chat.
- Screenshot every row and fix overlaps and clipping before showing.

## After the pick
Write the chosen recipe into `style-spec.md`. If it changes a planned pattern (date picker, grid, list), update the plan.
