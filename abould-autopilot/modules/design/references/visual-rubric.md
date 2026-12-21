# Visual quality rubric (used by abould-visual-judge)

The question is not "is a rule broken?" but "would a buyer accept this as a finished, paid product?". A screen can pass every script and checklist and still be weak. This rubric fails weak screens.

## How to judge one screen (in this order)

1. **Look first, read nothing.** View the whole screen once at reduced size (the squint test: blur your eyes). Write what you see first, second, third. If that order does not match the screen's job, note it.
2. **Zoom.** Screenshot the screen at full size or larger, and crop-check: header and toolbar, the first three rows or cards, every chart, every image, the bottom edge, any dialog or drawer. Small defects are not visible at reduced size.
3. **Defects before scores.** List every weakness you can see, with where it is. Do not write any score until the list is done. If you have fewer than three, zoom into two more areas before concluding.
4. **Hard fails** (below). One is enough to fail the screen; scores cannot outweigh it.
5. **Compare** with the reference screen of the same type (see "Comparison").
6. **Score** the eight dimensions, each with one line of visible evidence.
7. **Verdict**, and for a fail, a redesign brief.

You are not told who built the screen, and it does not matter. Do not soften a finding because the screen is close, because effort is visible, or because it is better than an earlier version you might imagine. When unsure between two scores, give the lower one.

## Two separate results

Report them separately; neither cancels the other.

- **DESIGN** (D1 to D8 and comparison): is the design itself at a level a client would pay for? Score the layout, hierarchy and craft as they would look with the defects repaired. A clipped label or a wrong count is a defect, not a reason to mark the whole design down.
- **DEFECTS** (hard fails H1 to H12, plus other faults): things that must be repaired. Every one is listed, however good the design is.

## Calibrating your eye

The reference screens are the owner's approved level. They are a 4, faults aside. Before scoring, note what level of finish, spacing and restraint they show. A candidate that matches that level scores 4 even where you would personally have done it differently; do not demand features or layouts the references themselves do not have.

## Hard fails

| ID | Fail if |
|---|---|
| H1 | Anything is cut off, overlapping or truncated that a user needs, or a photo crops off a head or the subject |
| H2 | Text, icon or chart mark that cannot be read without effort in either theme |
| H3 | Dead space: a content panel (300 px or taller; not a compact stat card) more than 40% empty, or more than a quarter of the content area empty while the data continues (pagination, "view all") |
| H4 | Stretched table or row: a blank run between neighbouring columns or between a label and its value wider than about 30% of the panel, so the eye has to travel to pair them; or a search or field stretched only to fill a gap |
| H5 | Data a viewer would see is false: identical values copied across different records, the same photo on different items, wrong pairings (an item in the wrong category, one record carrying another's numbers), totals, bar lengths or dates that disagree with the numbers beside them. Merely odd sample names are a weakness, not a hard fail |
| H6 | A chart or sparkline with no labels, period or scale, so it cannot be read as data (decoration posing as information) |
| H7 | A control that does not look like what it does: a dropdown without a chevron, an editable field that looks disabled, a button that looks like a label |
| H8 | A sub-page with no back or breadcrumb, or no visible current location |
| H9 | No single primary action where one is expected, two that compete, or a destructive or rare action that is the loudest thing on the screen |
| H10 | Unstyled or default look: a plain list of boxes and text with no hierarchy, identifying visual or product character |
| H11 | (Set level) Screens with different jobs share one template with only the words changed, so a user cannot tell them apart at a glance |
| H12 | (Console or signed-in web app) The landing page does not show what needs the user's attention or what to do next |

A hard fail must name what a user would see and where (quote the values or give the node). If you cannot, record it as a weakness instead.

## Scores (1 to 5)

Anchors: **5** could be shown as a selling point of a leading product. **4** solid and shippable; a designer would only polish. **3** usable but ordinary; a buyer would ask for improvements. **2** clearly amateur or unfinished. **1** broken.

| Dimension | 2 looks like | 4 looks like |
|---|---|---|
| D1 Hierarchy | Everything has the same weight, or several things shout; the eye has no order | One clear focal point that matches the screen's job; second and third levels are obvious at a squint |
| D2 Layout and space | Voids, stretched elements, ragged heights, blocks floating without a grid | A visible grid; related things grouped tighter than unrelated; density fits the job (desk tools dense, phone screens calm); edges line up |
| D3 Typography | Many near-identical sizes, or one size everywhere; numbers misaligned; long grey lines | 3 to 5 clear levels, size and weight used together, numbers aligned for comparison, secondary text quieter but easy to read |
| D4 Colour | Accent everywhere (nav, buttons, badges, bars, links), or flat grey with no emphasis | Neutral base; accent kept for the main action, selection and the key series; status colours only for status; layers separated in both themes |
| D5 Components and craft | Oversized or mismatched controls, mixed radius and button styles, rows of repeated text links, default icons | One family: same heights, radius and states; row actions quiet; icons one set; detail you only notice when zooming |
| D6 Content and imagery | Placeholder feel, repeated rows and photos, filler metrics | Believable, varied records that stress the layout (long names, zero, large numbers); every number has unit and comparison; images fit their item |
| D7 Usefulness for the role | Shows data but helps no decision; the usual next action is missing or hidden | The role can see status, find the item, and act from here: filters, sort, bulk or row actions, context beside the work |
| D8 Market bar | Looks like a template or a wireframe with colour | Could sit on a leading product's marketing page without apology |

**DESIGN pass:** no dimension under 3, average at least 3.7, and not "clearly weaker" in comparison. (With no reference screens the same bar applies against the anchors.)
**DEFECTS pass:** no hard fail.
**Screen verdict:** PASS only when both pass. H10, H11 and H12 are design failures and also fail DESIGN.

## Anchors by screen type

Use these to decide what a 4 requires. Numbers are for desktop 1920 x 1080 or mobile 390 x 844.

| Type | A 4 needs | Typical 2 |
|---|---|---|
| Overview / dashboard | What needs action first; 3 to 6 numbers each with period and comparison; one chart large enough to read with axes; a queue or recent list; at least two levels of importance | Four equal cards and nothing else, or charts with no question behind them |
| List / table | Toolbar with search, filters and one primary; 12 or more rows visible when data exists; columns sized to content, numbers right-aligned; sort shown; status scannable; row actions quiet; total and pagination | Few tall rows, one huge name column, decorative bars, stat strip copied onto every list |
| Detail | Identity header with status and actions together; key facts in one scan; main content about two thirds, related facts one third or tabs; history with times | A pile of equal cards; actions floating apart from the thing they act on; the name repeated three times |
| Editor / form | Labelled groups; control type matches data (select, toggle, number, date); widths hint at length; preview or summary beside; one primary save, state of saving shown | Two huge half-empty boxes of identical grey inputs |
| Auth | Brand, one task, calm composition, visible recovery route | A small lone card on a blank page |
| Empty / loading / error | Explains what happened and the one next step; keeps the frame; hides controls that cannot work | A centred icon in a huge blank card under four zeros |
| Drawer / dialog | Width fits the content; title says the object; actions fixed at the bottom; page behind is the page it came from | Full-height panel mostly blank, unrelated background |
| Mobile home | One hero (the next thing to do), then supporting facts, then a short list; thumb-reachable primary | A stack of identical cards |
| Mobile list / detail / task | Identifiable rows; media used with purpose; progress and next step visible; pinned action | Text rows with no identity; action lost in scroll |
| Website page | Headline that says the offer, one primary action, real product or imagery, sections with clearly different compositions, line length 45 to 90 characters, legal footer | Six identical icon cards under a gradient |

## Comparison

A rubric alone drifts towards leniency. Always compare.

- Reference screens, in this order of preference: the user's reference; the chosen style preview for that platform; the team's approved screens (`house/`, if present); screenshots the researcher listed for this project. With none, say so and judge against the anchors; never pretend to have compared.
- Match by screen type and platform. Judge structure, density, hierarchy and craft, not colour or brand.
- For each pair write three concrete things the reference does that the candidate does not, then the reverse. Then choose: candidate stronger, comparable, weaker, or clearly weaker.
- Comparison is a second signal, not the verdict: models are unreliable at choosing a better UI from two pictures and lean towards one position. Never pass a screen with a hard fail because it "compares well". When two judges are used, give one the reference first and the other the candidate first.

## Redesign brief (required for every FAIL)

"Improve spacing" is not a brief. Each one says:

1. The screen's job in one line.
2. The layout to use (a named recipe from the layout references, with column widths and block heights), top to bottom.
3. What to remove, what to add (with realistic content), what to resize.
4. Which component or token to change, if the cause is shared by other screens.
5. How to tell it worked (what you should see at a squint).

If the same screen failed before with the same layout, the brief must pick a different layout recipe.

## Aggregating judges

- Judges work in separate contexts and never see each other's reports, earlier scores, the builder's notes, the plan's reasoning or the style recipe's text. Each extra piece of context pulls the verdict towards agreement.
- A screen passes only if every judge passes it. A single evidenced hard fail stands, whatever the others say. Do not average verdicts and do not take a majority.
- A judge's finding is dropped only if a fresh judge, shown that exact area zoomed, states with evidence that the fault is not there. The builder may not overrule a judge.
