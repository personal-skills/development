# UI rules (every screen, both themes; the reviewer checks each one)

## Consistency
- One font family (a second only if the style spec names it, for headings). Text styles only. Smallest text 12.
- Spacing, radius and elevation from the tokens. Same screen padding, card padding and section gap everywhere. Nothing touches.
- One radius per component type. One brand colour plus neutrals; red, green and amber only for status.
- Screen titles sit in the same place. Text in a list or card shares one left edge. Centre only hero, success and empty blocks, and then everything in them.

## Layout
- Fill the screen on purpose: no large dead areas, nothing bunched at the top.
- No lone card on a plain background (auth and web): use a split layout, image or branded background.
- One primary button per screen, pinned at the bottom on mobile, in the same place on sibling screens.
- Dialogs and sheets are drawn over the real screen under the scrim; the dialog itself is opaque. The scrim is a soft fade (about 55% black): the screen behind stays recognisable and is never a solid black page.
- Third-party sign-in buttons carry the official logos.

## Nothing plain (and nothing decorative)
- Every visual carries information: a chart has a period, unit and labels; a bar has a maximum; a number has a comparison where one exists. A sparkline or bar added only to fill space fails.
- Each core screen has one strong visual (image, chart, ring, big number or illustration) and clear hierarchy.
- Task screens show progress, what is next and an obvious finish. Success screens show the facts, centred.
- Every list row has something that identifies it, a title and a line of detail. Long lists have search or filter.
- A screen of only boxes and text where the product calls for more fails review.

## States and content
- States keep the real header and navigation; a form keeps its fields under an error, with the field error under the field and the bad value shown.
- Toasts sit 12 above the button area or tab bar. Offline and errors say what to do next.
- Sample data follows [sample-data.md](sample-data.md): unique records, correct pairings, dates checked against a calendar, totals that add up. No invented claims; legal text is marked draft.
- A control looks like what it does: selects have a chevron, editable fields do not look disabled, sub-pages have back or a breadcrumb.
- UI copy is proofread, plain and in the chosen language.

## Accessibility
- Text contrast 4.5:1 (3:1 for 24 px and larger), icons and control edges 3:1, in both themes.
- Touch targets 44 (48 on Android), 32 with a pointer.
- Never colour alone: add an icon or word. Legends use swatches with names, never "the white line".
- Allow for longer text (30% more) and, for right-to-left languages, mirror the layout.

## Themes
- Every colour is a variable. Text on photos uses `text/on-photo`; accent used as text or icon uses `accent/text`.
- Check the light theme for pale-on-pale (icons, logos, small text) and the dark theme for edges that vanish.
- Empty, loading and error states change numbers, tabs and counts too. When a screen's layout changes, regenerate its states.

## Presentation
- Mobile screens in iPhone frames, web and admin in browser frames; no overlaps between frames or sections.

## Sign up and log in
- Order, top to bottom: fields, the main button (Continue, Sign up or Log in), an "or" divider, then Google and Apple, then the switch link. Google and Apple never sit above the main button. On mobile the full layout is fixed: see mobile-layout.md. This applies to mobile, web and admin, in every theme and state.
