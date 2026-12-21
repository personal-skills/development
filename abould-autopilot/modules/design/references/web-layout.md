# Web app and website layout (defaults; a reference or the style spec overrides)

Desktop frame 1440 x 900 minimum (1920 for admin). Also draw 390 wide versions of public pages and the main tasks, since they will be opened on phones.

## Grid
12 columns, content maximum 1200, side margin 80 at 1440 and 20 at 390, gutter 24. Section spacing 96 desktop, 56 mobile. Targets at least 32 with a pointer, 44 on touch.

## Website
- Header 80: logo, up to 5 links, one button. Phone: menu button.
- Hero: headline, one line, primary and secondary action, real imagery or product view. Visible without scrolling.
- Then: proof (logos or numbers, only real ones), features in 3 columns (1 on phone), how it works, testimonials if supplied, FAQ, final call to action, footer with legal links.
- Never invent testimonials, client names or figures: mark placeholders.

- Each section has its own composition (split, grid, full-width band, table, quote). Three identical card grids in a row, or six cards with the same icon, fail review.
- Type: hero 48 to 64, section title 32 to 40, body 16 to 18; lines 45 to 90 characters.

## Signed-in web app
Side or top navigation, page title with one primary action, detail in a side panel or its own page. Same states as mobile. It is a work tool: the overview, list, detail, editor, chart, density and colour recipes in [admin-layout.md](admin-layout.md) apply, using `scripts/admin.js`. The landing page shows what needs the user and what to do next.

## Forms and legal pages
Single column, 560 to 720 wide, labelled fields, errors under the field. Legal text 16 with 24 line height; draft legal text is labelled as draft.

## Auth on web
Same order inside the card as mobile-layout.md: fields, main button, "or continue with", Google and Apple side by side, terms, switch link.
Half image, half centred form card, as in admin-layout.md, or a centred card on a branded background. Never a small lone card on a plain page.
