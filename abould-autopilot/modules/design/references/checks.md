# Design check catalogue (research for the abould-design skill)

Researched 15 December 2026. Statuses describe the skill on that date, before the newest audit.js checks.

## How to read

- **Method** (primary one, used for counting): SCRIPT = computable from the Figma Plugin API node tree (properties named in the How column); AI = a reviewer looking at screenshots or the flow; HUMAN = real users, a device or a business decision.
- **Status**: covered = the existing skill already enforces it as well as its method allows (a script measures it, or a rule or reviewer instruction states it); partly = a sentence exists but nothing measures it, or the measurement is narrow; missing = not there.
- **Severity**: Blocker, Major, Minor, using the skill's own definitions. These are judgements, not taken from the sources.
- **[U]** = threshold I could not confirm in any page opened (my proposal; tune it). **house** = comes from the skill's own rules or the past reviews, not from the web. A house number is not an external standard.
- A source link supports the rule; where several are listed, the stricter platform number applies to that platform only.

## Counts

| Method | covered | partly | missing | total |
|---|---|---|---|---|
| SCRIPT | 10 | 68 | 65 | 143 |
| AI | 22 | 32 | 43 | 97 |
| HUMAN | 1 | 0 | 9 | 10 |
| **All** | 33 | 100 | 117 | 250 |

By severity: Blocker 24, Major 131, Minor 95.

## Fix first: weaknesses found in the existing audit.js

Read from the code; not run. Each can let a real defect through while the audit reports a pass.

- Contrast uses only paint opacity. `ratio()` ignores `node.opacity` and ancestor opacity, so faded text passes. It also allows 0.05 below the threshold, although WCAG does not round.
- Target size runs only on layers whose names start with Button, Social button, Icon button, Tab, back or Chip. Toggles, checkboxes, links and row icons are never measured (the past reviews found 26 px toggles and 20 px links).
- Overlap compares text and instances among siblings only. A toast or banner covering a button inside another frame is not seen (past reviews had several).
- "Large empty area" looks at direct children of the screen, so one full-height Content frame hides any gap.
- Colour-variable and text-style checks skip everything inside instances; effects (shadows) are not checked.
- Spacing is not checked on a frame that uses SPACE_BETWEEN (padding included), and radius is checked only on auto-layout frames and instances.
- `checkLinks` tests buttons only, not tabs, rows, links or icons.
- Only pages listed in CFG are audited; nothing flags a design page that was left out.
- Placeholder regex misses bracket text such as [company name], which shipped in past reviews round after round.

## Catalogue

### CLR: Contrast and colour

| ID | Verify | Pass threshold | Method and how | Severity | Status | Source |
|---|---|---|---|---|---|---|
| CLR-01 | Text contrast | >= 4.5:1; >= 3:1 if >= 24px, or >= 18.66px bold; never rounded up | SCRIPT: fills, opacity (node and ancestors), fontSize, fontName.style, backdrop walk | Blocker | covered | [WCAG 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) |
| CLR-02 | Effective contrast includes layer and ancestor opacity | Same ratios on the composited colour | SCRIPT: opacity on node and every ancestor, paint opacity, blendMode | Blocker | partly | [WCAG 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) |
| CLR-03 | No tolerance band on thresholds | 4.49 fails 4.5; 2.99 fails 3 | SCRIPT: compare without the 0.05 allowance | Minor | partly | [WCAG 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html), [WCAG 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) |
| CLR-04 | Text over image, gradient or blur is readable at the worst point | >= 4.5:1 / 3:1 against the lightest and darkest area behind the glyphs, or a scrim is present | AI: screenshot; script can require a scrim layer between image fill and text | Major | partly | [WCAG 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) |
| CLR-05 | Icon and meaningful graphic contrast | >= 3:1 against adjacent colour | SCRIPT: vector fills/strokes vs backdrop | Major | covered | [WCAG 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) |
| CLR-06 | Control boundaries (input, checkbox, radio, toggle track, outline button without label) | >= 3:1 against adjacent colour where the boundary is what identifies the control | SCRIPT: strokes/fills of components named Textfield, Checkbox, Radio, Toggle vs parent fill | Major | partly | [WCAG 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) |
| CLR-07 | State indicators (selected tab, chip, toggle on, current page) | >= 3:1 between indicator and surroundings, and a non-colour cue | SCRIPT: variant=Selected vs sibling default: compare fills, strokes, font weight, icon | Major | partly | [WCAG 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html), [WCAG 1.4.1](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html) |
| CLR-08 | Placeholder text contrast | >= 4.5:1 (it counts as text) | SCRIPT: text layers in empty inputs; do not exempt as hint | Major | partly | [WCAG 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html), [NN/g placeholders](https://www.nngroup.com/articles/form-design-placeholders/) |
| CLR-09 | Chart lines, bars and segments distinguishable | >= 3:1 against background; adjacent series separated by gap, pattern or label | SCRIPT: vectors inside layers named Chart vs background | Major | partly | [WCAG 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html), [HIG charts](https://developer.apple.com/design/human-interface-guidelines/charts) |
| CLR-10 | Meaning never carried by colour alone (errors, status, required, chart series) | Each colour cue has icon, text, shape or pattern as well | AI: screenshot, ideally also in greyscale | Major | covered | [WCAG 1.4.1](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html), [HIG color](https://developer.apple.com/design/human-interface-guidelines/color) |
| CLR-11 | Inline links distinguishable from body text | Underline, or 3:1 against surrounding text plus another cue | SCRIPT: getStyledTextSegments(textDecoration, fills, hyperlink) | Major | partly | [WCAG 1.4.1](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html) |
| CLR-12 | One colour keeps one meaning; interactive colour not used on static text | 0 static texts in the action colour; red/green/amber only for status | AI: screenshot plus list of nodes bound to accent variables | Minor | partly | [HIG color](https://developer.apple.com/design/human-interface-guidelines/color) |
| CLR-13 | Custom dark-mode pairs for small text reach the higher bar | Aim 7:1 (Apple advice), 4.5:1 floor | SCRIPT: contrast per dark mode | Minor | partly | [HIG dark mode](https://developer.apple.com/design/human-interface-guidelines/dark-mode) |
| CLR-14 | Focus indicator exists and is visible (web, admin, tablet keyboard) | Focus variant on every interactive component; >= 2px perimeter and 3:1 change (that size rule is AAA; AA only requires visible) | SCRIPT: component sets have State=Focus; strokeWeight and colour | Major | missing | [WCAG 2.4.13](https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance.html), [WCAG quickref](https://www.w3.org/WAI/WCAG22/quickref/) |

### TXT: Text and typography

| ID | Verify | Pass threshold | Method and how | Severity | Status | Source |
|---|---|---|---|---|---|---|
| TXT-01 | One type system: every text uses a style | 0 unstyled text layers, instances included | SCRIPT: textStyleId, getStyledTextSegments | Major | partly | [HIG typography](https://developer.apple.com/design/human-interface-guidelines/typography), house |
| TXT-02 | Style belongs to the platform | 0 mobile styles on web/admin pages and the reverse | SCRIPT: textStyleId name prefix vs page type | Major | missing | house |
| TXT-03 | Only approved families; no missing font | hasMissingFont false; family in the list | SCRIPT: hasMissingFont, fontName per segment | Major | partly | [Plugin API TextNode](https://developers.figma.com/docs/plugins/api/TextNode/) |
| TXT-04 | Minimum text size | >= 12 (house); never below 11pt iOS, 10pt macOS, 12sp Android body | SCRIPT: fontSize per segment | Major | covered | [HIG typography](https://developer.apple.com/design/human-interface-guidelines/typography), [Android accessibility](https://developer.android.com/design/ui/mobile/guides/foundations/accessibility) |
| TXT-05 | Thin weights avoided | No Thin, ExtraLight or Light below 20px [U] | SCRIPT: fontName.style | Minor | missing | [HIG typography](https://developer.apple.com/design/human-interface-guidelines/typography), [NN/g dark mode](https://www.nngroup.com/articles/dark-mode-users-issues/) |
| TXT-06 | Type scale is small and deliberate | <= 3 sizes dominate a screen; all from the scale | SCRIPT: distinct fontSize per screen (warn above 5 [U]) | Minor | missing | [NN/g visual design](https://www.nngroup.com/articles/principles-visual-design/) |
| TXT-07 | Line height for body text | >= 1.4 x size in design [U]; layout must survive 1.5 x | SCRIPT: lineHeight; AUTO needs rendering check | Minor | missing | [WCAG 1.4.12](https://www.w3.org/WAI/WCAG22/Understanding/text-spacing.html) |
| TXT-08 | Line length | 45 to 75 characters; never over 80 (40 for CJK; AAA) | SCRIPT: characters / line count from height and lineHeight | Minor | missing | [Baymard line length](https://baymard.com/blog/line-length-readability), [WCAG 1.4.8](https://www.w3.org/WAI/WCAG22/Understanding/visual-presentation.html), [Android core app quality](https://developer.android.com/docs/quality-guidelines/core-app-quality) |
| TXT-09 | No justified body text | textAlignHorizontal is not JUSTIFIED | SCRIPT: textAlignHorizontal | Minor | missing | [WCAG 1.4.8](https://www.w3.org/WAI/WCAG22/Understanding/visual-presentation.html) |
| TXT-10 | No long all-caps blocks | No UPPER text over 30 characters [U] | SCRIPT: textCase, characters | Minor | missing | [GOV.UK style guide](https://guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/style-guides/a-to-z-style-guide/) |
| TXT-11 | Nothing clipped or cut off | 0 text or control outside a clipping parent or the screen | SCRIPT: absoluteBoundingBox/RenderBounds vs clipsContent ancestors | Blocker | covered | [WCAG 1.4.12](https://www.w3.org/WAI/WCAG22/Understanding/text-spacing.html) |
| TXT-12 | Truncation is deliberate and recoverable | No ellipsis on titles, prices, errors or buttons; others have a way to see full text | SCRIPT: textTruncation, maxLines, rendered vs full characters | Major | missing | [HIG typography](https://developer.apple.com/design/human-interface-guidelines/typography), [WCAG 1.4.4](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html) |
| TXT-13 | Text boxes grow with content | No textAutoResize NONE on dynamic text; no fixed-height parent around wrapping text | SCRIPT: textAutoResize, layoutSizingVertical | Major | partly | [WCAG 1.4.12](https://www.w3.org/WAI/WCAG22/Understanding/text-spacing.html), [WCAG 1.4.4](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html) |
| TXT-14 | Survives 200% text size | No loss at 200%: stress-clone key screens with sizes x2 and re-audit | SCRIPT: clone, scale fontSize, rerun overlap and clipping | Major | missing | [WCAG 1.4.4](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html), [HIG accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility) |
| TXT-15 | Survives WCAG text spacing | No loss with line 1.5, paragraph 2, letter 0.12, word 0.16 x size | SCRIPT: same stress clone | Minor | missing | [WCAG 1.4.12](https://www.w3.org/WAI/WCAG22/Understanding/text-spacing.html) |
| TXT-16 | Single word or widow lines in headings and buttons | No button label wraps; no one-word last line in headings [U] | SCRIPT: height > one line on button text | Minor | missing | house |
| TXT-17 | Text is real text, not flattened image or outlines | 0 vectorised words except logos | AI: screenshot plus image-fill list | Minor | missing | [WCAG 1.4.12](https://www.w3.org/WAI/WCAG22/Understanding/text-spacing.html) |
| TXT-18 | Hierarchy is obvious: one most important thing per screen | Reviewer can name the primary element at a glance | AI: screenshot | Major | covered | [NN/g visual design](https://www.nngroup.com/articles/principles-visual-design/) |

### LAY: Layout, spacing and alignment

| ID | Verify | Pass threshold | Method and how | Severity | Status | Source |
|---|---|---|---|---|---|---|
| LAY-01 | Frames and sections do not overlap; no loose layers | 0 | SCRIPT: x, y, width, height on page and section children | Major | covered | house |
| LAY-02 | Text and components do not collide, across any depth | 0 unintended intersections between visible leaf layers of different subtrees | SCRIPT: absoluteRenderBounds + paint order, not siblings only | Blocker | partly | house |
| LAY-03 | Overlay, toast, banner or bar never covers a control | 0 px covered of any button, field, link or pagination | SCRIPT: boxes of Toast/Banner/Tab bar/Sheet vs controls painted below | Blocker | partly | house |
| LAY-04 | Nothing beyond the screen edge; long screens scroll | Bottom of content <= frame, or overflowDirection set / full-height frame | SCRIPT: overflowDirection, numberOfFixedChildren, bounds | Blocker | covered | house |
| LAY-05 | Bottom bar and tab bar sit at the same place on every screen | Tab bar bottom = frame bottom (+/-1px, [U]) on all screens of a flow | SCRIPT: y of Tab bar / button area instances across screens | Major | partly | [HIG tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars), house |
| LAY-06 | Primary button position matches sibling screens | Within 16px (house) | SCRIPT: distance from bottom | Minor | covered | house |
| LAY-07 | Header consistency | Back/title same x, y, style on all sub-screens; max 2 header patterns | SCRIPT: group top bar instances by mainComponent and position | Major | partly | [WCAG quickref](https://www.w3.org/WAI/WCAG22/quickref/), house |
| LAY-08 | Spacing on scale | Every gap and padding in the token list, incl. non-auto-layout gaps | SCRIPT: itemSpacing, padding*, computed sibling distances | Minor | partly | [Figma auto layout guide](https://help.figma.com/hc/en-us/articles/360040451373-Guide-to-auto-layout), house |
| LAY-09 | Same padding and gap for same role | Screen side padding and card padding identical across screens | SCRIPT: mode of paddingLeft/Right per screen type | Major | partly | [Android layout basics](https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-basics), house |
| LAY-10 | Left edges align | Siblings in a column share x (+/-0.5px); near misses of 1 to 4px flagged [U] | SCRIPT: absoluteBoundingBox.x clustering | Major | partly | [Android layout basics](https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-basics), house |
| LAY-11 | Optical and visual alignment, balance | Nothing looks off-centre or lopsided | AI: screenshot | Major | covered | [NN/g visual design](https://www.nngroup.com/articles/principles-visual-design/) |
| LAY-12 | No fractional positions or sizes | x, y, w, h are whole numbers | SCRIPT: x, y, width, height | Minor | missing | house |
| LAY-13 | Label closer to its own field than to any other | label gap < gap between field groups | SCRIPT: distances inside form stacks | Major | missing | [NN/g form spacing](https://www.nngroup.com/articles/form-design-white-space/) |
| LAY-14 | Related things grouped, unrelated separated | Section gap clearly larger than item gap | AI: screenshot (script: section gap > item gap) | Minor | covered | [NN/g form spacing](https://www.nngroup.com/articles/form-design-white-space/), [NN/g visual design](https://www.nngroup.com/articles/principles-visual-design/) |
| LAY-15 | No large dead area, nothing bunched at top | Visible content below 65% height unless centred on purpose | SCRIPT: lowest visible leaf, not direct children | Major | partly | house |
| LAY-16 | Elements look tappable and aligned in rows: equal heights | Cards and tiles in one row have equal height | SCRIPT: height of siblings in horizontal auto layout | Minor | missing | house |
| LAY-17 | Images and media not stretched | Aspect ratio preserved | SCRIPT: ImagePaint.scaleMode not STRETCH; vector scale uniform | Major | missing | [Android core app quality](https://developer.android.com/docs/quality-guidelines/core-app-quality), [Plugin API Image](https://developers.figma.com/docs/plugins/api/Image/) |
| LAY-18 | Content inside safe areas | Nothing tappable or essential under status bar, island, home indicator, gesture edges | SCRIPT: top/bottom insets per device frame | Major | partly | [HIG layout](https://developer.apple.com/design/human-interface-guidelines/layout), [Android edge-to-edge](https://developer.android.com/develop/ui/views/layout/edge-to-edge) |
| LAY-19 | Keyboard open keeps the focused field and action visible | Field and primary action above the keyboard | AI: keyboard-open state frame for each form | Major | missing | [NN/g mobile input](https://www.nngroup.com/articles/mobile-input-checklist/), [Android layout basics](https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-basics) |
| LAY-20 | Visual noise low: no decoration without purpose | Every element serves the task | AI: screenshot | Minor | partly | [NN/g heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/), [NN/g visual design](https://www.nngroup.com/articles/principles-visual-design/) |

### TAP: Touch and pointer targets

| ID | Verify | Pass threshold | Method and how | Severity | Status | Source |
|---|---|---|---|---|---|---|
| TAP-01 | Target size per platform | iOS 44x44pt; Android 48x48dp; pointer 32 (house), legal floor 24x24 | SCRIPT: bounds or hit-area frame of every interactive node | Major | partly | [HIG accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility), [HIG buttons](https://developer.apple.com/design/human-interface-guidelines/buttons), [Android accessibility](https://developer.android.com/design/ui/mobile/guides/foundations/accessibility), [WCAG 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) |
| TAP-02 | Every interactive element is checked, not only named buttons | Links, toggles, checkboxes, row icons, chips, steppers, close icons included | SCRIPT: nodes with reactions, or components from an interactive list | Major | partly | [WCAG 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html), [Android core app quality](https://developer.android.com/docs/quality-guidelines/core-app-quality) |
| TAP-03 | Targets spaced or large enough | >= 8px gap; under 24px needs a 24px circle clear of others | SCRIPT: pairwise distance of target boxes | Major | partly | [WCAG 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html), [web.dev tap targets](https://web.dev/articles/accessible-tap-targets) |
| TAP-04 | Visible size adequate for mobile reading of the control | >= about 1cm physical for primary touch actions | HUMAN: device check | Minor | missing | [NN/g touch targets](https://www.nngroup.com/articles/touch-target-size/) |
| TAP-05 | Primary and frequent actions within thumb reach | In lower part of phone screen | AI: screenshot | Minor | partly | [Android layout basics](https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-basics) |
| TAP-06 | Destructive control separated from the frequent one | Not adjacent without space and different style | SCRIPT: distance between Destructive variant and Primary/Secondary | Major | missing | [NN/g application mistakes](https://www.nngroup.com/articles/top-10-application-design-mistakes/) |
| TAP-07 | Gesture-only actions have a visible alternative (swipe, drag, pinch, long press) | Every gesture has a button or menu | AI: flow review of swipeable lists, reorder, maps | Major | missing | [WCAG 2.2 new criteria](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/), [WCAG quickref](https://www.w3.org/WAI/WCAG22/quickref/), [Android accessibility](https://developer.android.com/design/ui/mobile/guides/foundations/accessibility) |
| TAP-08 | No controls on system gesture edges | No swipe control within the gesture inset | SCRIPT: x near 0 or width; bottom inset | Minor | missing | [Android edge-to-edge](https://developer.android.com/develop/ui/views/layout/edge-to-edge) |

### CMP: Components and consistency

| ID | Verify | Pass threshold | Method and how | Severity | Status | Source |
|---|---|---|---|---|---|---|
| CMP-01 | Repeated elements are instances of one component | 0 look-alike frames (same structure 3+ times) that are not instances | SCRIPT: structural hash of frames; type != INSTANCE | Major | partly | [Figma handoff handbook](https://www.figma.com/blog/the-designers-handbook-for-developer-handoff/) |
| CMP-02 | No detached instances | detachedInfo is null on design pages | SCRIPT: detachedInfo | Minor | partly | [Plugin API FrameNode](https://developers.figma.com/docs/plugins/api/FrameNode/), [Figma handoff handbook](https://www.figma.com/blog/the-designers-handbook-for-developer-handoff/) |
| CMP-03 | Instance overrides do not break the component | No overridden fills, radius, padding, text style outside allowed props | SCRIPT: instance.overrides (overriddenFields) | Major | missing | [Figma handoff handbook](https://www.figma.com/blog/the-designers-handbook-for-developer-handoff/) |
| CMP-04 | One component per role: tabs, chips, segmented control, header, list row | Same job looks the same on all screens | AI: contact sheet of all screens side by side | Major | partly | [WCAG quickref](https://www.w3.org/WAI/WCAG22/quickref/), [NN/g heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/) |
| CMP-05 | Same function has the same label and icon everywhere | 0 conflicts (e.g. Terms vs Terms and Conditions, two icons for Help) | SCRIPT: map action label to icon mainComponent across screens | Minor | missing | [WCAG quickref](https://www.w3.org/WAI/WCAG22/quickref/), [NN/g heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/) |
| CMP-06 | Component sets have the needed states | Default, pressed, disabled, focus (web), error, loading where relevant | SCRIPT: componentPropertyDefinitions | Major | missing | [HIG buttons](https://developer.apple.com/design/human-interface-guidelines/buttons), [Carbon loading](https://carbondesignsystem.com/patterns/loading-pattern/), [AI-generated UI checklist](https://21st.dev/blog/ai-generated-ui-review-checklist) |
| CMP-07 | Radius and elevation from tokens, one per component type | 0 off-scale, all node types | SCRIPT: cornerRadius, effects, effectStyleId | Minor | partly | house |
| CMP-08 | Shadows consistent: one light direction, from effect styles | 0 raw effects | SCRIPT: effects without effectStyleId | Minor | missing | house |
| CMP-09 | One primary button per view | 1 (Apple allows up to 2 prominent) | SCRIPT: instances with Primary variant and any node styled as primary | Major | covered | [HIG buttons](https://developer.apple.com/design/human-interface-guidelines/buttons), [GOV.UK button](https://design-system.service.gov.uk/components/button/) |
| CMP-10 | Disabled buttons used sparingly and explained | No unexplained disabled primary button; long forms keep it enabled | AI: screenshot each disabled state | Minor | partly | [GOV.UK button](https://design-system.service.gov.uk/components/button/), [Carbon forms](https://carbondesignsystem.com/patterns/forms-pattern/) |
| CMP-11 | Matches the chosen style or client reference | Recognisably the approved preview | AI: compare with style-spec and preview | Major | covered | house |

### NAV: Navigation and flow

| ID | Verify | Pass threshold | Method and how | Severity | Status | Source |
|---|---|---|---|---|---|---|
| NAV-01 | Every planned screen and state exists | 0 missing against plan and state matrix | SCRIPT: names vs expected list | Blocker | covered | [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) |
| NAV-02 | No dead ends | Every screen has back, close or forward, and tab bar rule is applied | SCRIPT: graph of reactions; top bar/tab bar presence | Blocker | partly | [NN/g heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/), [HIG modality](https://developer.apple.com/design/human-interface-guidelines/modality) |
| NAV-03 | Every control leads somewhere, including links, rows, tabs, icons | 0 interactive nodes without a reaction | SCRIPT: reactions on every interactive node | Major | partly | [Plugin API reactions](https://developers.figma.com/docs/plugins/api/properties/nodes-reactions/), [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) |
| NAV-04 | No orphan screens; all reachable from the start frame | 100% reachable | SCRIPT: walk reactions from flowStartingPoints | Major | missing | [Plugin API reactions](https://developers.figma.com/docs/plugins/api/properties/nodes-reactions/) |
| NAV-05 | Back returns to the origin and keeps entered data | Prototype and notes agree | AI: walk flows | Major | partly | [GOV.UK question pages](https://design-system.service.gov.uk/patterns/question-pages/), [Android core app quality](https://developer.android.com/docs/quality-guidelines/core-app-quality) |
| NAV-06 | Top tasks are short | Main task from Home: 1 tap to reach, 3 to finish where possible (house) | SCRIPT: shortest path in reaction graph | Minor | partly | [NN/g heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/), house |
| NAV-07 | Tab bar: 3 to 5 labelled destinations, never used for actions, never hidden between sections | 3..5, label on each | SCRIPT: Tab bar instance children and labels | Major | partly | [Android navigation bar](https://developer.android.com/develop/ui/compose/components/navigation-bar), [HIG tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars) |
| NAV-08 | Current location is shown | Selected nav item or title matches the screen | SCRIPT: selected variant vs screen/section name | Major | partly | [NN/g heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/) |
| NAV-09 | Desktop web shows navigation, not a hamburger | Top-level links visible at >= 1024 [U] | SCRIPT: menu icon on wide frames | Minor | missing | [NN/g hamburger menus](https://www.nngroup.com/articles/hamburger-menus/) |
| NAV-10 | Breadcrumbs where hierarchy is 3+ levels (web, admin) | Present, last item not a link, one line on phone | AI: screenshot | Minor | missing | [NN/g breadcrumbs](https://www.nngroup.com/articles/breadcrumbs/) |
| NAV-11 | Repeated navigation and help stay in the same order and place | Identical order on every screen | SCRIPT: compare children order of nav and help | Minor | missing | [WCAG 2.2 new criteria](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/), [WCAG quickref](https://www.w3.org/WAI/WCAG22/quickref/) |
| NAV-12 | More than one way to find content on larger sites | Nav plus search or sitemap | AI: sitemap review | Minor | missing | [WCAG quickref](https://www.w3.org/WAI/WCAG22/quickref/) |
| NAV-13 | User control: cancel, undo or edit for every commitment | Every flow has an exit and a reversal | AI: walk flows | Major | partly | [NN/g heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/) |
| NAV-14 | Splash and onboarding are short, skippable and optional | Skip present; <= 3 onboarding screens (house) | AI: screenshot | Minor | covered | [HIG onboarding](https://developer.apple.com/design/human-interface-guidelines/onboarding) |
| NAV-15 | Value before sign-up where possible; no forced login for non-account features | Guest path or justification in plan | AI: plan vs file | Major | partly | [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/), [Baymard checkout](https://baymard.com/blog/current-state-of-checkout-ux) |
| NAV-16 | Android back and gesture back work with no custom system back prompts | Sheets and dialogs dismissible by back | HUMAN: device build | Minor | missing | [Android core app quality](https://developer.android.com/docs/quality-guidelines/core-app-quality) |

### FRM: Forms and input

| ID | Verify | Pass threshold | Method and how | Severity | Status | Source |
|---|---|---|---|---|---|---|
| FRM-01 | Visible persistent label on every field | 0 placeholder-only fields | SCRIPT: Textfield instance has non-empty visible label node | Major | partly | [NN/g placeholders](https://www.nngroup.com/articles/form-design-placeholders/), [HIG text fields](https://developer.apple.com/design/human-interface-guidelines/text-fields), [GOV.UK error message](https://design-system.service.gov.uk/components/error-message/) |
| FRM-02 | Required or optional marked consistently | Follow one rule per product; Baymard: mark both in checkout; GOV.UK: mark only optional, no asterisks | AI: form screenshots | Minor | missing | [Baymard required/optional](https://baymard.com/blog/required-optional-form-fields), [GOV.UK question pages](https://design-system.service.gov.uk/patterns/question-pages/), [Carbon forms](https://carbondesignsystem.com/patterns/forms-pattern/) |
| FRM-03 | Only necessary fields | Each field has a reason; checkout about 8 fields | AI: plan vs form | Major | covered | [Baymard checkout fields](https://baymard.com/blog/checkout-flow-average-form-fields), [GOV.UK question pages](https://design-system.service.gov.uk/patterns/question-pages/) |
| FRM-04 | Single column; logical order | No side-by-side fields except short related pairs | SCRIPT: two inputs sharing y in a form | Minor | partly | [NN/g web forms](https://www.nngroup.com/articles/web-form-design/) |
| FRM-05 | Field width hints at expected length | Short inputs (CVV, postcode) narrower | AI: screenshot | Minor | missing | [NN/g web forms](https://www.nngroup.com/articles/web-form-design/), [HIG text fields](https://developer.apple.com/design/human-interface-guidelines/text-fields) |
| FRM-06 | Correct keyboard and input type is annotated | Email, number, phone, URL, one-time code noted on each field | SCRIPT: annotations or layer naming on inputs | Minor | missing | [NN/g mobile input](https://www.nngroup.com/articles/mobile-input-checklist/), [HIG text fields](https://developer.apple.com/design/human-interface-guidelines/text-fields) |
| FRM-07 | Right control for the choice | Radios for one of few (with default), checkboxes for many, toggle only for instant on/off, list select above 5 | AI: form screenshots | Major | missing | [NN/g checkboxes vs radios](https://www.nngroup.com/articles/checkboxes-vs-radio-buttons/), [NN/g toggles](https://www.nngroup.com/articles/toggle-switch-guidelines/), [Carbon forms](https://carbondesignsystem.com/patterns/forms-pattern/) |
| FRM-08 | Dates: typing for far dates, picker for near; no three dropdowns | As stated | AI: screenshot | Minor | missing | [NN/g date input](https://www.nngroup.com/articles/date-input/), [NN/g dropdowns](https://www.nngroup.com/articles/drop-down-menus/) |
| FRM-09 | Password has show/hide, rules stated up front, paste and autofill not blocked, no retype | Eye icon and rule line present | AI: auth screens | Major | partly | [WCAG 3.3.8](https://www.w3.org/WAI/WCAG22/Understanding/accessible-authentication-minimum.html), [web.dev sign-in forms](https://web.dev/articles/sign-in-form-best-practices), [NN/g web forms](https://www.nngroup.com/articles/web-form-design/) |
| FRM-10 | No cognitive test to sign in (CAPTCHA puzzle, recall) without alternative | 0 | AI: auth flow | Major | missing | [WCAG 3.3.8](https://www.w3.org/WAI/WCAG22/Understanding/accessible-authentication-minimum.html), [WCAG 2.2 new criteria](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/) |
| FRM-11 | Do not ask twice for the same information | Prefilled or selectable | AI: walk multi-step flows | Minor | missing | [WCAG 2.2 new criteria](https://www.w3.org/WAI/standards-guidelines/wcag/new-in-22/), [GOV.UK question pages](https://design-system.service.gov.uk/patterns/question-pages/) |
| FRM-12 | Errors: next to the field, plain words, what to do, value kept | Red border + message under field + bad value visible | AI: error state frames | Major | covered | [NN/g form errors](https://www.nngroup.com/articles/errors-forms-design-guidelines/), [GOV.UK error message](https://design-system.service.gov.uk/components/error-message/) |
| FRM-13 | Error wording has no blame, codes or vague phrases | No invalid, oops, please, "an error occurred", "this field is required" | SCRIPT: characters against a banned list in error layers | Minor | missing | [GOV.UK error message](https://design-system.service.gov.uk/components/error-message/), [HIG writing](https://developer.apple.com/design/human-interface-guidelines/writing), [NN/g application mistakes](https://www.nngroup.com/articles/top-10-application-design-mistakes/) |
| FRM-14 | Errors not shown before input is complete | Spec says validate on blur or full length | AI: handoff note | Minor | missing | [Baymard inline validation](https://baymard.com/blog/inline-form-validation), [NN/g form errors](https://www.nngroup.com/articles/errors-forms-design-guidelines/) |
| FRM-15 | Long forms also have an error summary at top | Summary repeats field messages and links | AI: error state | Minor | missing | [GOV.UK error summary](https://design-system.service.gov.uk/components/error-summary/) |
| FRM-16 | Review step before legal, payment or irreversible data submit | Check-answers or confirm or undo present | AI: walk flow | Major | partly | [WCAG 3.3.4](https://www.w3.org/WAI/WCAG22/Understanding/error-prevention-legal-financial-data.html), [GOV.UK check answers](https://design-system.service.gov.uk/patterns/check-answers/) |
| FRM-17 | Submit label names the action; double submit prevented | No "Submit"; loading state on button | SCRIPT: button text list; loading variant exists | Minor | partly | [Carbon forms](https://carbondesignsystem.com/patterns/forms-pattern/), [GOV.UK button](https://design-system.service.gov.uk/components/button/), [HIG writing](https://developer.apple.com/design/human-interface-guidelines/writing) |
| FRM-18 | No Reset or Clear-all button | 0 | SCRIPT: button labels | Minor | missing | [NN/g web forms](https://www.nngroup.com/articles/web-form-design/) |
| FRM-19 | Name fields work internationally | One full-name field or neutral labels; family name not required | AI: sign-up form | Minor | missing | [W3C personal names](https://www.w3.org/International/questions/qa-personal-names), [Baymard checkout fields](https://baymard.com/blog/checkout-flow-average-form-fields) |
| FRM-20 | Checkout: guest first, optional fields collapsed, coupon behind link, billing same as shipping, delivery date shown | All five | AI: checkout screens | Major | missing | [Baymard checkout fields](https://baymard.com/blog/checkout-flow-average-form-fields), [Baymard checkout](https://baymard.com/blog/current-state-of-checkout-ux) |

### STA: Empty, loading, error, offline, success and permission states

| ID | Verify | Pass threshold | Method and how | Severity | Status | Source |
|---|---|---|---|---|---|---|
| STA-01 | State matrix is complete | Loading, empty, filled, error, offline, permission, success and confirm for every screen that needs them | AI: plan vs file | Blocker | covered | [NN/g heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/), [AI-generated UI checklist](https://21st.dev/blog/ai-generated-ui-review-checklist) |
| STA-02 | State keeps header, navigation and surrounding controls | Only the affected region changes | AI: compare state with source frame | Major | covered | [Carbon empty states](https://carbondesignsystem.com/patterns/empty-states-pattern/) |
| STA-03 | State frames match the current source screen | 0 structural differences outside the state region | SCRIPT: diff node trees of state vs source | Major | partly | house |
| STA-04 | No contradictions inside a state (counts, charts, totals next to "nothing yet" or skeletons) | 0 non-zero numbers in empty/error/loading | SCRIPT: digits and chart layers in frames named Empty/Loading/Error | Major | partly | [NN/g empty states](https://www.nngroup.com/articles/empty-state-interface-design/), house |
| STA-05 | Actions that cannot work are disabled or hidden while loading, offline or errored | 0 active primary over skeletons | SCRIPT: Primary variant in Loading/Offline frames | Major | partly | [web.dev offline UX](https://web.dev/articles/offline-ux-design-guidelines), [Carbon loading](https://carbondesignsystem.com/patterns/loading-pattern/) |
| STA-06 | Empty state says what goes here and offers one next step | Message + one action | AI: screenshot | Major | covered | [NN/g empty states](https://www.nngroup.com/articles/empty-state-interface-design/), [Carbon empty states](https://carbondesignsystem.com/patterns/empty-states-pattern/), [HIG writing](https://developer.apple.com/design/human-interface-guidelines/writing) |
| STA-07 | No results: says so clearly, keeps query editable, suggests a fix | Search field with query still visible | AI: search state | Minor | partly | [NN/g no results](https://www.nngroup.com/articles/search-no-results-serp/), [Carbon empty states](https://carbondesignsystem.com/patterns/empty-states-pattern/) |
| STA-08 | Loading feedback matches duration | <1s none; 2 to 10s spinner or skeleton; >10s progress with estimate | AI: spec per loading state | Minor | missing | [NN/g progress indicators](https://www.nngroup.com/articles/progress-indicators/), [NN/g skeleton screens](https://www.nngroup.com/articles/skeleton-screens/), [NN/g response times](https://www.nngroup.com/articles/response-times-3-important-limits/) |
| STA-09 | Skeletons match the real layout; none on modals, toasts or menus | Same blocks and positions | SCRIPT: skeleton boxes vs source boxes | Minor | partly | [Carbon loading](https://carbondesignsystem.com/patterns/loading-pattern/), [NN/g skeleton screens](https://www.nngroup.com/articles/skeleton-screens/) |
| STA-10 | Offline: say so, what still works, what is queued; keep typed data | Banner plus kept content | AI: offline frames | Major | partly | [web.dev offline UX](https://web.dev/articles/offline-ux-design-guidelines) |
| STA-11 | Error page gives cause in plain words and recovery (retry, back, contact) | No codes, at least one action | AI: error frames | Major | covered | [NN/g heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/), [Carbon empty states](https://carbondesignsystem.com/patterns/empty-states-pattern/) |
| STA-12 | Permission denied keeps the app usable and offers settings or manual path | Alternative shown | AI: permission frames | Major | partly | [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/), [Android core app quality](https://developer.android.com/docs/quality-guidelines/core-app-quality) |
| STA-13 | Success confirms what happened and what is next | Facts, next step, reference if any | AI: success frames | Minor | partly | [GOV.UK confirmation pages](https://design-system.service.gov.uk/patterns/confirmation-pages/), [NN/g heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/) |
| STA-14 | Extremes designed: zero, one, many, very long name, huge number, missing image or avatar | Stress variants of lists, cards, headers render without breakage | SCRIPT: clone and inject long strings / big numbers, rerun overlap and clipping | Major | missing | [W3C text size in translation](https://www.w3.org/International/articles/article-text-size), [W3C personal names](https://www.w3.org/International/questions/qa-personal-names) |
| STA-15 | Session expiry, timeouts and unsaved-changes prompts | Present where relevant; time limits adjustable | AI: flow review | Minor | missing | [WCAG quickref](https://www.w3.org/WAI/WCAG22/quickref/), [HIG modality](https://developer.apple.com/design/human-interface-guidelines/modality) |

### OVL: Dialogs, sheets, toasts and feedback

| ID | Verify | Pass threshold | Method and how | Severity | Status | Source |
|---|---|---|---|---|---|---|
| OVL-01 | Dialog, sheet and drawer are opaque over a scrim over the current screen | Fill opacity 1; scrim present | SCRIPT: fill opacity and opacity of overlay; scrim size | Blocker | partly | [NN/g modals](https://www.nngroup.com/articles/modal-nonmodal-dialog/), house |
| OVL-02 | Background behind scrim is a fresh copy of the source | 0 differences | SCRIPT: tree diff against source screen | Major | partly | house |
| OVL-03 | Destructive or costly action is confirmed or undoable; routine ones are not | As stated | AI: flow review | Major | partly | [NN/g confirmation dialogs](https://www.nngroup.com/articles/confirmation-dialog/), [WCAG 3.3.4](https://www.w3.org/WAI/WCAG22/Understanding/error-prevention-legal-financial-data.html), [Scientific American, Hawaii alert](https://www.scientificamerican.com/article/hawaiis-missile-alert-gaffe-why-good-human-machine-design-is-critical/) |
| OVL-04 | Dialog names the item and consequence; buttons are verbs of the outcome | No Yes/No/OK for actions; title <= 2 lines | SCRIPT: button labels and title line count in Dialog instances | Major | partly | [NN/g confirmation dialogs](https://www.nngroup.com/articles/confirmation-dialog/), [HIG alerts](https://developer.apple.com/design/human-interface-guidelines/alerts) |
| OVL-05 | Dialog has Cancel, at most 3 buttons, destructive not the default | <= 3; Cancel present | SCRIPT: Dialog instance children | Major | partly | [HIG alerts](https://developer.apple.com/design/human-interface-guidelines/alerts), [HIG buttons](https://developer.apple.com/design/human-interface-guidelines/buttons) |
| OVL-06 | Button order follows one platform convention | Same order in every dialog | SCRIPT: x/y order of roles | Minor | missing | [NN/g OK-Cancel](https://www.nngroup.com/articles/ok-cancel-or-cancel-ok/), [HIG alerts](https://developer.apple.com/design/human-interface-guidelines/alerts) |
| OVL-07 | Modal has an obvious way out; never stacked | Close/cancel present; 1 modal at a time | SCRIPT: close control in Sheet/Drawer; count of scrims | Major | missing | [HIG modality](https://developer.apple.com/design/human-interface-guidelines/modality), [NN/g modals](https://www.nngroup.com/articles/modal-nonmodal-dialog/) |
| OVL-08 | No modal for upsell or nonessential content mid-task | 0 | AI: flow review | Major | missing | [NN/g modals](https://www.nngroup.com/articles/modal-nonmodal-dialog/), [Deceptive patterns types](https://www.deceptive.design/types) |
| OVL-09 | Toasts are for non-critical confirmation; errors and critical info stay visible | No error in a toast; undo offered where apt | AI: state frames | Major | partly | [NN/g indicators](https://www.nngroup.com/articles/indicators-validations-notifications/), [Android snackbar](https://developer.android.com/develop/ui/compose/components/snackbar) |
| OVL-10 | Feedback exists for every action | Each action has a visible result state | AI: walk flows | Major | partly | [NN/g heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/), [NN/g response times](https://www.nngroup.com/articles/response-times-3-important-limits/) |
| OVL-11 | Dangerous options are not look-alikes next to each other (test vs live, delete vs archive) | Distinct labels, grouping, style | AI: menus and action lists | Major | missing | [NN/g error prevention](https://www.nngroup.com/articles/error-prevention/), [Scientific American, Hawaii alert](https://www.scientificamerican.com/article/hawaiis-missile-alert-gaffe-why-good-human-machine-design-is-critical/) |

### CNT: Content and microcopy

| ID | Verify | Pass threshold | Method and how | Severity | Status | Source |
|---|---|---|---|---|---|---|
| CNT-01 | No placeholder, lorem, TODO, [brackets] or default component text | 0 in all design pages, instances included | SCRIPT: characters regex incl. [..], xx, "Company name", Label | Major | partly | [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) |
| CNT-02 | No duplicate sample rows, names or images in a list | 0 identical rows | SCRIPT: hash row text and imageHash | Major | partly | house |
| CNT-03 | Dates agree with the calendar and with each other | Weekday matches date; no future history; join date before activity | SCRIPT: parse dates in characters and verify weekday | Major | partly | [GOV.UK style guide](https://guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/style-guides/a-to-z-style-guide/), house |
| CNT-04 | Numbers agree across screens (totals, counts, progress) | Sums equal; same entity same values | AI: extract all text by screen and cross-check | Major | covered | [NN/g heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/), house |
| CNT-05 | Date, time, number, currency and unit formats are consistent | One format per type | SCRIPT: regex families across all text | Minor | missing | [GOV.UK style guide](https://guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/style-guides/a-to-z-style-guide/), [NN/g date input](https://www.nngroup.com/articles/date-input/) |
| CNT-06 | One term per concept; one casing style per element type | Sentence or title case, not mixed, per role | SCRIPT: button/title casing by role; synonym list | Minor | partly | [HIG writing](https://developer.apple.com/design/human-interface-guidelines/writing), [NN/g application mistakes](https://www.nngroup.com/articles/top-10-application-design-mistakes/), [GOV.UK button](https://design-system.service.gov.uk/components/button/) |
| CNT-07 | Buttons start with a verb and say the result | No "OK", "Submit", "Click here" | SCRIPT: button and link labels | Minor | missing | [HIG writing](https://developer.apple.com/design/human-interface-guidelines/writing), [GOV.UK button](https://design-system.service.gov.uk/components/button/), [Carbon forms](https://carbondesignsystem.com/patterns/forms-pattern/) |
| CNT-08 | Plain language, short sentences | 15 to 20 words; reading grade 6 to 8 for consumers | SCRIPT: word count and readability on text layers | Minor | partly | [NN/g plain language](https://www.nngroup.com/articles/plain-language-experts/) |
| CNT-09 | Spelling, grammar, one English variant | 0 errors | AI: proofread extracted strings | Major | covered | [HIG writing](https://developer.apple.com/design/human-interface-guidelines/writing) |
| CNT-10 | Tap vs click matches the device | No "click" on touch screens | SCRIPT: characters regex per platform page | Minor | missing | [HIG writing](https://developer.apple.com/design/human-interface-guidelines/writing), [GOV.UK style guide](https://guidance.publishing.service.gov.uk/writing-to-gov-uk-standards/style-guides/a-to-z-style-guide/) |
| CNT-11 | Words match the user, not internal jargon or IDs | Human-readable names first | AI: screenshot | Major | covered | [NN/g heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/), [NN/g application mistakes](https://www.nngroup.com/articles/top-10-application-design-mistakes/) |
| CNT-12 | Help available in context for hard steps | Hint or help link where reviewer hesitates | AI: walk flows | Minor | missing | [NN/g heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/), [HIG writing](https://developer.apple.com/design/human-interface-guidelines/writing) |
| CNT-13 | No invented claims, testimonials, figures, logos; legal text marked draft | 0 | AI: marketing and legal screens | Major | covered | [Deceptive patterns types](https://www.deceptive.design/types), [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) |
| CNT-14 | Headings and labels describe content; unique page titles | No duplicate or generic titles | SCRIPT: title text per screen | Minor | missing | [WCAG quickref](https://www.w3.org/WAI/WCAG22/quickref/), [GOV.UK question pages](https://design-system.service.gov.uk/patterns/question-pages/) |
| CNT-15 | Icon-only controls only for universal meanings | Navigation icons labelled; others have a label or annotation | SCRIPT: icon button without text sibling or annotation | Major | missing | [NN/g icons](https://www.nngroup.com/articles/icon-usability/), [NN/g application mistakes](https://www.nngroup.com/articles/top-10-application-design-mistakes/) |

### DAT: Tables, dashboards and charts

| ID | Verify | Pass threshold | Method and how | Severity | Status | Source |
|---|---|---|---|---|---|---|
| DAT-01 | First column is a human-readable identifier; columns by importance | No raw ID first | AI: screenshot | Minor | partly | [NN/g data tables](https://www.nngroup.com/articles/data-tables/) |
| DAT-02 | Column alignment: numbers right, text left, header matches cells | 0 mismatches | SCRIPT: textAlignHorizontal / x of cell text per column | Minor | missing | house |
| DAT-03 | Row height consistent and from the set | One of 24/32/40/48/64 (Carbon) or house 48 to 64 | SCRIPT: heights of Table row instances | Minor | partly | [Carbon data table](https://carbondesignsystem.com/components/data-table/usage/), house |
| DAT-04 | Header, search, filters, sort and active-filter indication on long lists | Present when over about 10 rows [U] | AI: list screens | Major | partly | [NN/g data tables](https://www.nngroup.com/articles/data-tables/), [Carbon data table](https://carbondesignsystem.com/components/data-table/usage/) |
| DAT-05 | Pagination or load-more defined, with totals; bulk selection where batch actions exist | Present; footer reachable | AI: list screens | Major | partly | [Carbon data table](https://carbondesignsystem.com/components/data-table/usage/), [NN/g infinite scroll](https://www.nngroup.com/articles/infinite-scrolling-tips/), [NN/g data tables](https://www.nngroup.com/articles/data-tables/) |
| DAT-06 | Sticky header/first column for tables larger than view | Noted or numberOfFixedChildren set | SCRIPT: numberOfFixedChildren, annotation | Minor | missing | [NN/g data tables](https://www.nngroup.com/articles/data-tables/), [NN/g mobile tables](https://www.nngroup.com/articles/mobile-tables/) |
| DAT-07 | Row actions: 1 or 2 inline, rest in labelled menu; not hover-only | <= 2 inline icons | SCRIPT: icon count in row instance | Minor | missing | [NN/g data tables](https://www.nngroup.com/articles/data-tables/), [Carbon data table](https://carbondesignsystem.com/components/data-table/usage/) |
| DAT-08 | Wide tables have a phone plan (scroll cue, fixed first column, priority columns) | 390 frame shows it | AI: narrow frame | Major | missing | [NN/g mobile tables](https://www.nngroup.com/articles/mobile-tables/), [WCAG 1.4.10](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) |
| DAT-09 | Charts have title, axes with units, legend or direct labels | All present; legend names match series colours | SCRIPT: Chart layer has title, axis text, legend nodes; colour match | Major | partly | [Carbon chart anatomy](https://carbondesignsystem.com/data-visualization/chart-anatomy/), [HIG charts](https://developer.apple.com/design/human-interface-guidelines/charts) |
| DAT-10 | Bar charts start at zero; sensible tick steps | Baseline 0; ticks like 0,5,10 | AI: chart screenshot; bar heights vs labels | Major | missing | [HIG charts](https://developer.apple.com/design/human-interface-guidelines/charts) |
| DAT-11 | Chart type fits the question; drawn data matches the numbers | Line for time, bar for compare; few slices | AI: screenshot vs values | Major | partly | [HIG charts](https://developer.apple.com/design/human-interface-guidelines/charts), [Carbon chart anatomy](https://carbondesignsystem.com/data-visualization/chart-anatomy/) |
| DAT-12 | Chart has a text summary and does not require hover or tap for key values | Headline value visible | AI: screenshot | Minor | missing | [HIG charts](https://developer.apple.com/design/human-interface-guidelines/charts) |
| DAT-13 | Dashboard answers a decision: key numbers first, with comparison and period | Each metric has unit, period and trend or target [U] | AI: screenshot | Minor | partly | [NN/g visual design](https://www.nngroup.com/articles/principles-visual-design/), house |
| DAT-14 | Editing happens beside the list, not in a modal that hides context | Side panel or page for deep edits | AI: admin flows | Minor | partly | [NN/g data tables](https://www.nngroup.com/articles/data-tables/) |

### IMG: Images, icons, logos

| ID | Verify | Pass threshold | Method and how | Severity | Status | Source |
|---|---|---|---|---|---|---|
| IMG-01 | Image resolution enough for the box | Source pixels >= 2x box on mobile [U] | SCRIPT: figma.getImageByHash(hash).getSizeAsync() | Major | missing | [Plugin API Image](https://developers.figma.com/docs/plugins/api/Image/), [Android core app quality](https://developer.android.com/docs/quality-guidelines/core-app-quality) |
| IMG-02 | No missing image fills or grey boxes | Every image slot filled or a deliberate illustration | SCRIPT: frames named Image/Photo/Avatar without IMAGE paint | Major | missing | [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) |
| IMG-03 | Subjects and faces are not cropped off | Whole at every size used | AI: screenshot each placement | Major | covered | [HIG layout](https://developer.apple.com/design/human-interface-guidelines/layout) |
| IMG-04 | Image shows what its label says; one image per entity, consistent everywhere | 0 mismatches | AI: contact sheet (script: same imageHash on different labels) | Major | covered | house |
| IMG-05 | One icon set, one stroke weight and size grid | All icons are instances of the set | SCRIPT: icon nodes not from Icon/* components; strokeWeight | Minor | partly | house |
| IMG-06 | No typed characters or emoji used as icons | 0 | SCRIPT: text layers of 1 to 2 symbol characters | Minor | partly | house |
| IMG-07 | Icons recognisable and matched to meaning | Familiar symbol, not repurposed | AI: screenshot | Major | partly | [NN/g icons](https://www.nngroup.com/articles/icon-usability/) |
| IMG-08 | Sign in with Apple button rules | >= 140x30; black/white only; approved titles; not smaller than other sign-in buttons; margin 1/10 height | SCRIPT: size, fills, label of Social button | Major | partly | [HIG Sign in with Apple](https://developer.apple.com/design/human-interface-guidelines/sign-in-with-apple) |
| IMG-09 | Sign in with Google button rules | Unrecoloured G on light/dark/neutral; approved text; as prominent as others | SCRIPT: logo fills and label | Major | partly | [Google sign-in branding](https://developers.google.com/identity/branding-guidelines) |
| IMG-10 | Product and third-party logos official, visible in both themes, never mirrored or stretched | >= 1.5:1 floor (house), by eye otherwise | SCRIPT: logo contrast, uniform scale | Major | covered | [HIG right to left](https://developer.apple.com/design/human-interface-guidelines/right-to-left), [WCAG 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) |
| IMG-11 | App icon correct | 1024x1024 square, unmasked, no text clutter, light/dark/tinted considered | SCRIPT: icon frame size, radius 0, export settings | Minor | missing | [HIG app icons](https://developer.apple.com/design/human-interface-guidelines/app-icons) |
| IMG-12 | Assets licensed and recorded | Source listed for each | HUMAN: asset list and owner sign-off | Major | covered | house |

### THM: Light and dark themes

| ID | Verify | Pass threshold | Method and how | Severity | Status | Source |
|---|---|---|---|---|---|---|
| THM-01 | Every colour bound to a variable, including effects, strokes and inside instances | 0 raw colours except official logos | SCRIPT: boundVariables on fills, strokes, effects; do not skip instances | Major | partly | [HIG dark mode](https://developer.apple.com/design/human-interface-guidelines/dark-mode), [AI-generated UI checklist](https://21st.dev/blog/ai-generated-ui-review-checklist) |
| THM-02 | Bound to the right role (text to text tokens, surface to surface) | 0 cross-role bindings | SCRIPT: bound variable name/scopes vs layer type | Major | missing | [Plugin API Variable](https://developers.figma.com/docs/plugins/api/Variable/), [HIG color](https://developer.apple.com/design/human-interface-guidelines/color) |
| THM-03 | Every variable has a value in both modes; all contrast checks run in each mode | 0 gaps; audit both | SCRIPT: valuesByMode, explicitVariableModes on theme pages | Blocker | partly | [Plugin API Variable](https://developers.figma.com/docs/plugins/api/Variable/), [HIG dark mode](https://developer.apple.com/design/human-interface-guidelines/dark-mode) |
| THM-04 | Theme copy is complete: same frames, same structure | 1:1 frame and layer match | SCRIPT: compare trees of page and its theme copy | Major | missing | [Android core app quality](https://developer.android.com/docs/quality-guidelines/core-app-quality) |
| THM-05 | No leftover surfaces from the other theme | 0 dark fills on light page unless on photo | SCRIPT: resolved luminance of large fills per mode | Major | missing | [HIG dark mode](https://developer.apple.com/design/human-interface-guidelines/dark-mode) |
| THM-06 | Dark surfaces are layered: higher = lighter | Card and sheet lighter than background | SCRIPT: resolved luminance of surface tokens | Minor | missing | [Material dark theme codelab](https://codelabs.developers.google.com/codelabs/design-material-darktheme), [NN/g dark mode](https://www.nngroup.com/articles/dark-mode-users-issues/), [HIG dark mode](https://developer.apple.com/design/human-interface-guidelines/dark-mode) |
| THM-07 | No pure white body text or vibrating saturated colour on dark | Text emphasis about 87/60/38% white (M2); desaturate accents | SCRIPT: resolved colours, saturation | Minor | missing | [Material dark theme codelab](https://codelabs.developers.google.com/codelabs/design-material-darktheme), [NN/g dark mode](https://www.nngroup.com/articles/dark-mode-users-issues/) |
| THM-08 | Edges, dividers, scrims and shadows still read in each theme | Visible separation between card and background | SCRIPT: card vs parent contrast or border present (>= 1.1:1 [U]) | Major | partly | [NN/g dark mode](https://www.nngroup.com/articles/dark-mode-users-issues/) |
| THM-09 | Images, illustrations, logos and QR codes work in both themes | No white boxes; QR stays dark-on-light | AI: screenshots | Major | partly | [HIG dark mode](https://developer.apple.com/design/human-interface-guidelines/dark-mode), [NN/g dark mode](https://www.nngroup.com/articles/dark-mode-users-issues/) |
| THM-10 | Theme follows the system; no surprise app-only switch | Default = system | AI: settings screen | Minor | missing | [HIG dark mode](https://developer.apple.com/design/human-interface-guidelines/dark-mode), [NN/g dark mode](https://www.nngroup.com/articles/dark-mode-users-issues/) |

### RSP: Responsive, tablet and platform

| ID | Verify | Pass threshold | Method and how | Severity | Status | Source |
|---|---|---|---|---|---|---|
| RSP-01 | Layouts exist for each size class in scope | Compact <600dp, medium 600 to 839, expanded 840 to 1199, large 1200+ | SCRIPT: frame widths per platform vs plan | Major | partly | [Android window size classes](https://developer.android.com/develop/ui/compose/layouts/adaptive/use-window-size-classes), [HIG layout](https://developer.apple.com/design/human-interface-guidelines/layout) |
| RSP-02 | Public web reflows at 320px with no two-way scrolling | 320 wide frame or constraint proof (house draws 390 only) | SCRIPT: resize clone to 320, rerun clipping | Major | missing | [WCAG 1.4.10](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) |
| RSP-03 | Frames resize correctly | Stretch test +/-20% width without overlap or gaps | SCRIPT: clone, resize, rerun; layoutSizing, constraints | Major | missing | [Android layout basics](https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-basics), [Figma auto layout guide](https://help.figma.com/hc/en-us/articles/360040451373-Guide-to-auto-layout) |
| RSP-04 | Tablet is not a stretched phone | Two panes or columns; line length and form width capped | AI: tablet screenshots | Major | covered | [Android window size classes](https://developer.android.com/develop/ui/compose/layouts/adaptive/use-window-size-classes), [Android adaptive quality](https://developer.android.com/docs/quality-guidelines/large-screen-app-quality) |
| RSP-05 | Landscape and orientation are supported or the lock justified | Main tasks drawn both ways | AI: file review | Minor | partly | [WCAG quickref](https://www.w3.org/WAI/WCAG22/quickref/), [Android core app quality](https://developer.android.com/docs/quality-guidelines/core-app-quality), [Android layout basics](https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-basics) |
| RSP-06 | Same features available at every size | 0 features lost on phone | AI: compare breakpoints | Major | missing | [HIG layout](https://developer.apple.com/design/human-interface-guidelines/layout), [Android core app quality](https://developer.android.com/docs/quality-guidelines/core-app-quality), [WCAG 1.4.10](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) |
| RSP-07 | Platform conventions respected (iOS vs Android back, controls, sheets) | No iOS-only pattern in Android set | AI: per platform | Minor | partly | [NN/g heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/), [HIG layout](https://developer.apple.com/design/human-interface-guidelines/layout) |
| RSP-08 | Android edge-to-edge drawn | Bars extend behind system bars, content inset | AI: Android frames | Minor | missing | [Android edge-to-edge](https://developer.android.com/develop/ui/views/layout/edge-to-edge) |
| RSP-09 | Min and max widths on fluid containers | Content max width set on wide web | SCRIPT: maxWidth, layoutGrids | Minor | missing | [Plugin API TextNode](https://developers.figma.com/docs/plugins/api/TextNode/), [Plugin API FrameNode](https://developers.figma.com/docs/plugins/api/FrameNode/), [Baymard line length](https://baymard.com/blog/line-length-readability) |
| RSP-10 | Keyboard, mouse and hover behaviour defined for large screens | Hover and focus states; logical order note | SCRIPT: variants and annotations | Minor | missing | [Android adaptive quality](https://developer.android.com/docs/quality-guidelines/large-screen-app-quality), [WCAG quickref](https://www.w3.org/WAI/WCAG22/quickref/) |

### I18N: Internationalisation and right-to-left

| ID | Verify | Pass threshold | Method and how | Severity | Status | Source |
|---|---|---|---|---|---|---|
| I18N-01 | Long translations fit | Short strings can grow 200 to 300%, 11 to 20 chars 180 to 200%, >70 chars 130%: pseudo-localise and re-audit | SCRIPT: clone, pad strings by table, rerun overlap/clipping | Major | partly | [W3C text size in translation](https://www.w3.org/International/articles/article-text-size) |
| I18N-02 | No fixed-width containers for labels | Buttons, tabs, chips hug or fill | SCRIPT: layoutSizingHorizontal FIXED around text | Minor | missing | [W3C text size in translation](https://www.w3.org/International/articles/article-text-size) |
| I18N-03 | RTL mirrored correctly when an RTL language is listed | Layout, back arrow, progress mirrored; logos, photos, clocks, numbers not | AI: RTL page screenshots | Major | partly | [HIG right to left](https://developer.apple.com/design/human-interface-guidelines/right-to-left) |
| I18N-04 | RTL text alignment and size | Right-aligned; 3+ line paragraphs by their language; +2pt for Arabic/Hebrew next to caps Latin | SCRIPT: textAlignHorizontal, fontSize on RTL page | Minor | missing | [HIG right to left](https://developer.apple.com/design/human-interface-guidelines/right-to-left) |
| I18N-05 | Font covers the scripts; tall scripts have room | No missing glyphs; line height adequate | AI: screenshot in target language | Major | missing | [W3C text size in translation](https://www.w3.org/International/articles/article-text-size) |
| I18N-06 | No text baked into images or vectors | 0 | AI: image review | Minor | missing | [W3C text size in translation](https://www.w3.org/International/articles/article-text-size) |
| I18N-07 | Locale formats: date, number, currency, address, phone, name order | Flexible fields, spelled months where ambiguous | AI: forms and data | Minor | missing | [NN/g date input](https://www.nngroup.com/articles/date-input/), [W3C personal names](https://www.w3.org/International/questions/qa-personal-names), [Play subscriptions policy](https://support.google.com/googleplay/android-developer/answer/9900533?hl=en) |
| I18N-08 | Colours and symbols checked for target culture | Reviewed | HUMAN: native user or owner | Minor | missing | [HIG color](https://developer.apple.com/design/human-interface-guidelines/color) |
| I18N-09 | Translation quality | Native review | HUMAN: native speaker | Major | missing | [W3C text size in translation](https://www.w3.org/International/articles/article-text-size) |

### ETH: Honesty, consent and privacy

| ID | Verify | Pass threshold | Method and how | Severity | Status | Source |
|---|---|---|---|---|---|---|
| ETH-01 | No preselected paid option, consent or marketing box | 0 checked by default | SCRIPT: checkbox/toggle variant = On in consent and checkout frames | Blocker | missing | [Deceptive patterns types](https://www.deceptive.design/types), [ICO consent in practice](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/how-do-we-manage-consent-in-practice/), [NN/g checkboxes vs radios](https://www.nngroup.com/articles/checkboxes-vs-radio-buttons/) |
| ETH-02 | Reject as easy and prominent as accept | Same screen, same size and weight | SCRIPT: compare the two buttons variants and size | Blocker | missing | [ICO consent in practice](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/how-do-we-manage-consent-in-practice/), [Deceptive patterns types](https://www.deceptive.design/types) |
| ETH-03 | Consent is separate, specific and withdrawable; no scroll-equals-consent | Per purpose toggles; settings entry to change | AI: consent flow | Major | missing | [ICO consent in practice](https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/how-do-we-manage-consent-in-practice/), [Play prominent disclosure](https://support.google.com/googleplay/android-developer/answer/11150561) |
| ETH-04 | No confirmshaming or trick wording | Decline option neutral; no double negatives | AI: read every decline link | Major | missing | [Deceptive patterns types](https://www.deceptive.design/types) |
| ETH-05 | Full price, fees, period and renewal shown before commitment | Visible on the paywall without extra taps; annual price not shown only per month | AI: paywall and checkout | Blocker | missing | [Play subscriptions policy](https://support.google.com/googleplay/android-developer/answer/9900533?hl=en), [Deceptive patterns types](https://www.deceptive.design/types), [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) |
| ETH-06 | Paywall has a clear close or skip; trial terms stated | Visible dismiss; duration, then price, how to cancel | AI: paywall | Blocker | missing | [Play subscriptions policy](https://support.google.com/googleplay/android-developer/answer/9900533?hl=en) |
| ETH-07 | Cancel and account deletion are as easy as sign-up | Manage/cancel link in account settings | AI: settings flow | Blocker | partly | [Play subscriptions policy](https://support.google.com/googleplay/android-developer/answer/9900533?hl=en), [Deceptive patterns types](https://www.deceptive.design/types) |
| ETH-08 | No fake urgency, scarcity, social proof, disguised ads, nagging, hidden costs, obstruction | 0 of the listed patterns | AI: full flow review against the 18 types | Major | missing | [Deceptive patterns types](https://www.deceptive.design/types), [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) |
| ETH-09 | No stacked screens with the buy button in the same spot as Continue | 0 | SCRIPT: compare CTA position of paywall with preceding screen | Major | missing | [Play subscriptions policy](https://support.google.com/googleplay/android-developer/answer/9900533?hl=en) |
| ETH-10 | Permission asked in context with a specific reason; pre-prompt has one Continue button and no fake system dialog | As stated | AI: permission screens | Major | partly | [HIG privacy](https://developer.apple.com/design/human-interface-guidelines/privacy), [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/), [HIG onboarding](https://developer.apple.com/design/human-interface-guidelines/onboarding) |
| ETH-11 | Prominent disclosure and affirmative consent before sensitive data (Android) | Agree and decline both present | AI: disclosure screens | Major | missing | [Play prominent disclosure](https://support.google.com/googleplay/android-developer/answer/11150561) |
| ETH-12 | Sensitive data not exposed (lock screen, notifications, full card or health data) | Masked by default | AI: screens and notification mocks | Major | missing | [HIG notifications](https://developer.apple.com/design/human-interface-guidelines/notifications), [Android core app quality](https://developer.android.com/docs/quality-guidelines/core-app-quality) |

### STR: App store and release readiness

| ID | Verify | Pass threshold | Method and how | Severity | Status | Source |
|---|---|---|---|---|---|---|
| STR-01 | Account deletion inside the app, plus web request page for Play | Both designed | SCRIPT: screens named delete account; web page in scope | Blocker | partly | [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/), [Play account deletion](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en) |
| STR-02 | Third-party login has a private equivalent (Sign in with Apple or similar) | Present on iOS auth screens | SCRIPT: social buttons on auth frames | Blocker | partly | [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) |
| STR-03 | Privacy policy reachable in app; terms before and after sign-up | Links on auth and settings | SCRIPT: text/link search on auth and profile | Blocker | partly | [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) |
| STR-04 | User content has report, block, filter and contact | All four | AI: UGC screens | Blocker | missing | [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) |
| STR-05 | Restore purchases present; digital goods use store billing | Restore control on paywall | SCRIPT: button label search | Blocker | missing | [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) |
| STR-06 | No forced rating, custom rating prompt, or forced push/tracking permission | 0 | AI: prompts | Major | missing | [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/), [HIG onboarding](https://developer.apple.com/design/human-interface-guidelines/onboarding) |
| STR-07 | App is more than a website wrapper or link list; no unfinished sections or "coming soon" | 0 stubs | AI: whole file | Blocker | partly | [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) |
| STR-08 | Demo account or demo mode planned if login required | Noted in handoff | HUMAN: owner | Major | missing | [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) |
| STR-09 | Store screenshots correct size and truthful | iPhone 1179x2556 or 1206x2622; iPad 13in 2064x2752 or 2048x2732; no alpha | SCRIPT: frame sizes and export settings | Minor | partly | [App Store screenshot specs](https://developer.apple.com/help/app-store-connect/reference/screenshot-specifications/) |
| STR-10 | Notifications are relevant, private, not ads, badge = unread only | As stated | AI: notification designs | Minor | missing | [HIG notifications](https://developer.apple.com/design/human-interface-guidelines/notifications), [Android core app quality](https://developer.android.com/docs/quality-guidelines/core-app-quality) |

### A11Y: Accessibility beyond visuals, and motion

| ID | Verify | Pass threshold | Method and how | Severity | Status | Source |
|---|---|---|---|---|---|---|
| A11Y-01 | Screen-reader names for icons and images; decorative marked | Annotation on each icon-only control and meaningful image | SCRIPT: annotations on icon buttons and image nodes | Major | missing | [WCAG quickref](https://www.w3.org/WAI/WCAG22/quickref/), [Android accessibility](https://developer.android.com/design/ui/mobile/guides/foundations/accessibility) |
| A11Y-02 | Heading structure and reading/focus order annotated; layer order follows visual order | Auto-layout order = reading order | SCRIPT: children order vs y/x; annotations | Major | missing | [WCAG quickref](https://www.w3.org/WAI/WCAG22/quickref/), [HIG text fields](https://developer.apple.com/design/human-interface-guidelines/text-fields) |
| A11Y-03 | Accessible name contains the visible label | Annotation text includes label | SCRIPT: annotation vs characters | Minor | missing | [WCAG quickref](https://www.w3.org/WAI/WCAG22/quickref/) |
| A11Y-04 | Instructions do not rely on position, colour or shape | No "the button on the right", "the white line" | SCRIPT: regex on copy | Minor | partly | [WCAG quickref](https://www.w3.org/WAI/WCAG22/quickref/), [WCAG 1.4.1](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html) |
| A11Y-05 | Everything operable by keyboard; skip link and Esc on web | Noted in handoff | HUMAN: built product | Major | missing | [WCAG quickref](https://www.w3.org/WAI/WCAG22/quickref/), [AI-generated UI checklist](https://21st.dev/blog/ai-generated-ui-review-checklist) |
| A11Y-06 | Moving content can be paused; no flashing | Pause for >5s motion; <= 3 flashes per second | AI: prototype and spec | Major | missing | [WCAG 2.2.2](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html) |
| A11Y-07 | Reduced-motion behaviour specified; motion purposeful and brief | Note per animation | AI: prototype and handoff | Minor | missing | [HIG motion](https://developer.apple.com/design/human-interface-guidelines/motion), [AI-generated UI checklist](https://21st.dev/blog/ai-generated-ui-review-checklist) |
| A11Y-08 | No automatic context change on focus or input | Submit or continue required | AI: flow review | Minor | missing | [WCAG quickref](https://www.w3.org/WAI/WCAG22/quickref/) |
| A11Y-09 | Works with a screen reader, zoom and switch access | Pass on device | HUMAN: TalkBack and VoiceOver test | Major | missing | [Android accessibility](https://developer.android.com/design/ui/mobile/guides/foundations/accessibility), [HIG dark mode](https://developer.apple.com/design/human-interface-guidelines/dark-mode) |

### FIG: Figma file hygiene and handoff

| ID | Verify | Pass threshold | Method and how | Severity | Status | Source |
|---|---|---|---|---|---|---|
| FIG-01 | Layers, frames and variants named meaningfully | 0 names like Frame 12, Rectangle 8, Group 1 | SCRIPT: name regex | Minor | partly | [Figma handoff handbook](https://www.figma.com/blog/the-designers-handbook-for-developer-handoff/), [Smashing handoff file](https://www.smashingmagazine.com/2023/05/designing-better-design-handoff-file-figma/) |
| FIG-02 | No hidden, zero-size, fully transparent or off-canvas leftovers | 0 | SCRIPT: visible, opacity, width, height, bounds | Minor | missing | [Figma handoff handbook](https://www.figma.com/blog/the-designers-handbook-for-developer-handoff/) |
| FIG-03 | Auto layout on containers | 0 multi-child frames without layoutMode, except illustration | SCRIPT: layoutMode | Minor | partly | [Figma auto layout guide](https://help.figma.com/hc/en-us/articles/360040451373-Guide-to-auto-layout), [Figma handoff handbook](https://www.figma.com/blog/the-designers-handbook-for-developer-handoff/) |
| FIG-04 | Spacing, radius and type bound to variables or styles | Bound, not typed numbers | SCRIPT: boundVariables, textStyleId, effectStyleId | Minor | missing | [Figma handoff handbook](https://www.figma.com/blog/the-designers-handbook-for-developer-handoff/), [Plugin API Variable](https://developers.figma.com/docs/plugins/api/Variable/) |
| FIG-05 | Old versions and scratch frames are off the live pages | 0 extra screens not in plan | SCRIPT: screen names vs plan (extras, not only missing) | Major | missing | [Smashing handoff file](https://www.smashingmagazine.com/2023/05/designing-better-design-handoff-file-figma/) |
| FIG-06 | Flows connected, numbered or sectioned, with start frame | flowStartingPoints set | SCRIPT: flowStartingPoints, reactions | Minor | partly | [Smashing handoff file](https://www.smashingmagazine.com/2023/05/designing-better-design-handoff-file-figma/), [Plugin API reactions](https://developers.figma.com/docs/plugins/api/properties/nodes-reactions/) |
| FIG-07 | Behaviour documented: validation rules, scroll, sticky, limits, sort, data source | Annotation on each non-obvious element | AI: Dev Mode review | Major | missing | [Figma handoff handbook](https://www.figma.com/blog/the-designers-handbook-for-developer-handoff/), [Smashing handoff file](https://www.smashingmagazine.com/2023/05/designing-better-design-handoff-file-figma/) |
| FIG-08 | Export settings on icons and images; sections marked ready | exportSettings set; devStatus set | SCRIPT: exportSettings, devStatus | Minor | missing | [Figma handoff handbook](https://www.figma.com/blog/the-designers-handbook-for-developer-handoff/), [Plugin API FrameNode](https://developers.figma.com/docs/plugins/api/FrameNode/) |
| FIG-09 | Cover, components page and changelog present | Present | SCRIPT: page names, file thumbnail | Minor | partly | [Smashing handoff file](https://www.smashingmagazine.com/2023/05/designing-better-design-handoff-file-figma/) |
| FIG-10 | Design is buildable with platform components | Unusual controls flagged | HUMAN: developer review | Major | missing | [Eleken design QA checklist](https://www.eleken.co/blog-posts/design-qa-checklist-to-test-ui-and-prepare-for-design-handoff), [Figma handoff handbook](https://www.figma.com/blog/the-designers-handbook-for-developer-handoff/) |

### QA: Process checks on the checker

| ID | Verify | Pass threshold | Method and how | Severity | Status | Source |
|---|---|---|---|---|---|---|
| QA-01 | Audit covers every design page, both themes and states | 0 pages skipped; unknown page types flagged | SCRIPT: compare figma.root.children with CFG.pages | Blocker | missing | house |
| QA-02 | Audit self-test with planted defects after every script change | Each check fires once on a test page | SCRIPT: fixture page | Major | partly | house |
| QA-03 | Every screen viewed at readable size by an independent reviewer | 100%; unviewed listed | AI: reviewer contract | Blocker | covered | house |
| QA-04 | Fixes re-verified; no unchecked last edit | Re-audit and re-review | AI: pipeline | Major | covered | house |
| QA-05 | Task walk-through by persona: first time, returning, offline or bad input, each role | All complete | AI: prototype | Major | covered | [Eleken design QA checklist](https://www.eleken.co/blog-posts/design-qa-checklist-to-test-ui-and-prepare-for-design-handoff) |
| QA-06 | Real users complete the main tasks | About 5 to 10 people [source suggests 5 to 10 per focus group] | HUMAN: usability test | Major | missing | [Eleken design QA checklist](https://www.eleken.co/blog-posts/design-qa-checklist-to-test-ui-and-prepare-for-design-handoff), [NN/g icons](https://www.nngroup.com/articles/icon-usability/) |

### VIS: Visual quality and console composition (added 15 December 2026)

Not included in the counts above. Judged per references/visual-rubric.md and measured where geometry allows. Thresholds are house values.

| ID | Verify | Pass threshold | Method and how | Severity | Status | Source |
|---|---|---|---|---|---|---|
| VIS-01 | Table or label-value rows not stretched | No blank run over 30% of row width on desktop | SCRIPT: audit.js consoleChecks | Major | covered | house |
| VIS-02 | Records are not copies | No two rows with identical numbers; no photo on 3 or more rows | SCRIPT: audit.js | Major | covered | house |
| VIS-03 | Sub-pages show a way back | Layer named Breadcrumb or back on detail and editor screens | SCRIPT: audit.js (by name) | Major | covered | [Cloudscape details page](https://cloudscape.design/patterns/resource-management/details/details-page/) |
| VIS-04 | Destructive action is not the loud one | No solid red button outside a dialog, desktop | SCRIPT: audit.js | Major | covered | house |
| VIS-05 | Panels are not mostly blank | No blank band over 40% in panels 300 or taller | SCRIPT: audit.js, warning | Major | partly | house |
| VIS-06 | Charts can be read | Title, period, scale, labels | SCRIPT by name plus visual judge | Major | partly | [Carbon dashboards](https://carbondesignsystem.com/data-visualization/dashboards/) |
| VIS-07 | One focal point matching the screen's job | Rubric D1 at least 3 and DESIGN average 3.7 | AI: visual judge | Major | covered | [NN/g visual design](https://www.nngroup.com/articles/principles-visual-design/) |
| VIS-08 | Screens with different jobs look different | No shared template with words swapped | AI: visual judge (set level) | Major | covered | house |
| VIS-09 | Console has an overview leading into work | Attention queue, numbers with comparison | AI: verifier, UX judge | Major | covered | [PatternFly dashboard](https://www.patternfly.org/patterns/dashboard/design-guidelines) |
| VIS-10 | Meets the market bar beside references | Rubric D8 at least 3 and DESIGN average 3.7 | AI: visual judge | Major | partly (pass level not calibrated) | house |
| VIS-11 | Controls look like what they are | Selects with chevrons; editable fields not greyed | AI: visual judge | Major | covered | [NN/g heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/) |

## Missing SCRIPT checks, ranked by value

Value = how often the past reviews or the sources show the defect, how much it hurts, and whether only a script will catch it reliably. False-alarm risk is an estimate; none of these has been built or run.

| Rank | ID | Check | Severity | False-alarm risk |
|---|---|---|---|---|
| 1 | TXT-12 | Truncation is deliberate and recoverable | Major | Medium (list previews truncate on purpose) |
| 2 | STA-14 | Extremes designed: zero, one, many, very long name, huge number, missing image or avatar | Major | Medium (some clipping is by design) |
| 3 | TXT-14 | Survives 200% text size | Major | Medium to high on dense desktop screens |
| 4 | ETH-01 | No preselected paid option, consent or marketing box | Blocker | Low |
| 5 | ETH-02 | Reject as easy and prominent as accept | Blocker | Very low |
| 6 | QA-01 | Audit covers every design page, both themes and states | Blocker | Very low |
| 7 | THM-04 | Theme copy is complete: same frames, same structure | Major | Low |
| 8 | THM-05 | No leftover surfaces from the other theme | Major | Medium (brand panels and photos) |
| 9 | LAY-17 | Images and media not stretched | Major | Very low |
| 10 | THM-02 | Bound to the right role (text to text tokens, surface to surface) | Major | Low if tokens are named by role |
| 11 | IMG-01 | Image resolution enough for the box | Major | Low |
| 12 | IMG-02 | No missing image fills or grey boxes | Major | Medium (depends on layer naming) |
| 13 | FIG-05 | Old versions and scratch frames are off the live pages | Major | Low |
| 14 | NAV-04 | No orphan screens; all reachable from the start frame | Major | Low after wiring, noisy before |
| 15 | CLR-14 | Focus indicator exists and is visible (web, admin, tablet keyboard) | Major | Low |
| 16 | RSP-02 | Public web reflows at 320px with no two-way scrolling | Major | Medium |
| 17 | RSP-03 | Frames resize correctly | Major | Medium |
| 18 | FRM-13 | Error wording has no blame, codes or vague phrases | Minor | Low |
| 19 | CNT-07 | Buttons start with a verb and say the result | Minor | Low to medium |
| 20 | CNT-05 | Date, time, number, currency and unit formats are consistent | Minor | Medium |
| 21 | OVL-07 | Modal has an obvious way out; never stacked | Major | Low |
| 22 | STR-05 | Restore purchases present; digital goods use store billing | Blocker | Low (only with a paywall) |
| 23 | ETH-09 | No stacked screens with the buy button in the same spot as Continue | Major | Medium |
| 24 | LAY-13 | Label closer to its own field than to any other | Major | Low |
| 25 | TXT-08 | Line length | Minor | Low to medium |
| 26 | TXT-02 | Style belongs to the platform | Major | Low |
| 27 | LAY-12 | No fractional positions or sizes | Minor | Low (exempt vectors) |
| 28 | TXT-16 | Single word or widow lines in headings and buttons | Minor | Low for buttons, high for body |
| 29 | CNT-15 | Icon-only controls only for universal meanings | Major | High (universal is a judgement) |
| 30 | A11Y-01 | Screen-reader names for icons and images; decorative marked | Major | Low, but noisy until annotations are generated |
| 31 | A11Y-02 | Heading structure and reading/focus order annotated; layer order follows visual order | Major | Medium (absolute layers) |

Lower value (mostly Minor or narrow; build when the above are stable). Expected risk low to medium:

| ID | Check | Severity |
|---|---|---|
| TAP-06 | Destructive control separated from the frequent one | Major |
| CMP-03 | Instance overrides do not break the component | Major |
| CMP-06 | Component sets have the needed states | Major |
| TXT-05 | Thin weights avoided | Minor |
| TXT-06 | Type scale is small and deliberate | Minor |
| TXT-07 | Line height for body text | Minor |
| TXT-09 | No justified body text | Minor |
| TXT-10 | No long all-caps blocks | Minor |
| TXT-15 | Survives WCAG text spacing | Minor |
| LAY-16 | Elements look tappable and aligned in rows: equal heights | Minor |
| TAP-08 | No controls on system gesture edges | Minor |
| CMP-05 | Same function has the same label and icon everywhere | Minor |
| CMP-08 | Shadows consistent: one light direction, from effect styles | Minor |
| NAV-09 | Desktop web shows navigation, not a hamburger | Minor |
| NAV-11 | Repeated navigation and help stay in the same order and place | Minor |
| FRM-06 | Correct keyboard and input type is annotated | Minor |
| FRM-18 | No Reset or Clear-all button | Minor |
| OVL-06 | Button order follows one platform convention | Minor |
| CNT-10 | Tap vs click matches the device | Minor |
| CNT-14 | Headings and labels describe content; unique page titles | Minor |
| DAT-02 | Column alignment: numbers right, text left, header matches cells | Minor |
| DAT-06 | Sticky header/first column for tables larger than view | Minor |
| DAT-07 | Row actions: 1 or 2 inline, rest in labelled menu; not hover-only | Minor |
| IMG-11 | App icon correct | Minor |
| THM-06 | Dark surfaces are layered: higher = lighter | Minor |
| THM-07 | No pure white body text or vibrating saturated colour on dark | Minor |
| RSP-09 | Min and max widths on fluid containers | Minor |
| RSP-10 | Keyboard, mouse and hover behaviour defined for large screens | Minor |
| I18N-02 | No fixed-width containers for labels | Minor |
| I18N-04 | RTL text alignment and size | Minor |
| A11Y-03 | Accessible name contains the visible label | Minor |
| FIG-02 | No hidden, zero-size, fully transparent or off-canvas leftovers | Minor |
| FIG-04 | Spacing, radius and type bound to variables or styles | Minor |
| FIG-08 | Export settings on icons and images; sections marked ready | Minor |

## SCRIPT checks the skill states as rules but does not measure, ranked

Status "partly". Several matter more than most of the fully missing ones.

| Rank | ID | Check | Severity | False-alarm risk |
|---|---|---|---|---|
| 1 | CLR-02 | Effective contrast includes layer and ancestor opacity | Blocker | Low |
| 2 | LAY-03 | Overlay, toast, banner or bar never covers a control | Blocker | Low (exclude controls under a scrim) |
| 3 | TAP-02 | Every interactive element is checked, not only named buttons | Major | Medium (inline links are exempt) |
| 4 | STA-05 | Actions that cannot work are disabled or hidden while loading, offline or errored | Major | Low |
| 5 | LAY-10 | Left edges align | Major | Medium (skip centred blocks) |
| 6 | CLR-06 | Control boundaries (input, checkbox, radio, toggle track, outline button without label) | Major | Medium (boundary not always required) |
| 7 | CNT-02 | No duplicate sample rows, names or images in a list | Major | Low |
| 8 | FRM-01 | Visible persistent label on every field | Major | Low |
| 9 | LAY-18 | Content inside safe areas | Major | Low |
| 10 | TAP-03 | Targets spaced or large enough | Major | Low to medium |
| 11 | LAY-09 | Same padding and gap for same role | Major | Low to medium |
| 12 | CLR-07 | State indicators (selected tab, chip, toggle on, current page) | Major | Medium |
| 13 | CMP-02 | No detached instances | Minor | Low |
| 14 | CMP-01 | Repeated elements are instances of one component | Major | Medium |
| 15 | IMG-06 | No typed characters or emoji used as icons | Minor | Low |
| 16 | NAV-08 | Current location is shown | Major | Medium (needs naming discipline) |
| 17 | CLR-11 | Inline links distinguishable from body text | Major | Medium |

Other partly covered SCRIPT checks:

| ID | Check | Severity |
|---|---|---|
| LAY-02 | Text and components do not collide, across any depth | Blocker |
| NAV-02 | No dead ends | Blocker |
| OVL-01 | Dialog, sheet and drawer are opaque over a scrim over the current screen | Blocker |
| THM-03 | Every variable has a value in both modes; all contrast checks run in each mode | Blocker |
| STR-01 | Account deletion inside the app, plus web request page for Play | Blocker |
| STR-02 | Third-party login has a private equivalent (Sign in with Apple or similar) | Blocker |
| STR-03 | Privacy policy reachable in app; terms before and after sign-up | Blocker |
| CLR-08 | Placeholder text contrast | Major |
| CLR-09 | Chart lines, bars and segments distinguishable | Major |
| TXT-01 | One type system: every text uses a style | Major |
| TXT-03 | Only approved families; no missing font | Major |
| TXT-13 | Text boxes grow with content | Major |
| LAY-05 | Bottom bar and tab bar sit at the same place on every screen | Major |
| LAY-07 | Header consistency | Major |
| LAY-15 | No large dead area, nothing bunched at top | Major |
| TAP-01 | Target size per platform | Major |
| NAV-03 | Every control leads somewhere, including links, rows, tabs, icons | Major |
| NAV-07 | Tab bar: 3 to 5 labelled destinations, never used for actions, never hidden between sections | Major |
| STA-03 | State frames match the current source screen | Major |
| STA-04 | No contradictions inside a state (counts, charts, totals next to "nothing yet" or skeletons) | Major |
| OVL-02 | Background behind scrim is a fresh copy of the source | Major |
| OVL-04 | Dialog names the item and consequence; buttons are verbs of the outcome | Major |
| OVL-05 | Dialog has Cancel, at most 3 buttons, destructive not the default | Major |
| CNT-01 | No placeholder, lorem, TODO, [brackets] or default component text | Major |
| CNT-03 | Dates agree with the calendar and with each other | Major |
| DAT-09 | Charts have title, axes with units, legend or direct labels | Major |
| IMG-08 | Sign in with Apple button rules | Major |
| IMG-09 | Sign in with Google button rules | Major |
| THM-01 | Every colour bound to a variable, including effects, strokes and inside instances | Major |
| THM-08 | Edges, dividers, scrims and shadows still read in each theme | Major |
| RSP-01 | Layouts exist for each size class in scope | Major |
| I18N-01 | Long translations fit | Major |
| QA-02 | Audit self-test with planted defects after every script change | Major |
| CLR-03 | No tolerance band on thresholds | Minor |
| CLR-13 | Custom dark-mode pairs for small text reach the higher bar | Minor |
| LAY-08 | Spacing on scale | Minor |
| CMP-07 | Radius and elevation from tokens, one per component type | Minor |
| NAV-06 | Top tasks are short | Minor |
| FRM-04 | Single column; logical order | Minor |
| FRM-17 | Submit label names the action; double submit prevented | Minor |
| STA-09 | Skeletons match the real layout; none on modals, toasts or menus | Minor |
| CNT-06 | One term per concept; one casing style per element type | Minor |
| CNT-08 | Plain language, short sentences | Minor |
| DAT-03 | Row height consistent and from the set | Minor |
| IMG-05 | One icon set, one stroke weight and size grid | Minor |
| STR-09 | Store screenshots correct size and truthful | Minor |
| A11Y-04 | Instructions do not rely on position, colour or shape | Minor |
| FIG-01 | Layers, frames and variants named meaningfully | Minor |
| FIG-03 | Auto layout on containers | Minor |
| FIG-06 | Flows connected, numbered or sectioned, with start frame | Minor |
| FIG-09 | Cover, components page and changelog present | Minor |

## Missing AI checks

Add these to the reviewer agent (and the planner where the decision is made earlier). A checklist per screen type (auth, form, list, dashboard, paywall, consent, settings) will be followed better than one long list.

| ID | Check | Severity |
|---|---|---|
| ETH-05 | Full price, fees, period and renewal shown before commitment | Blocker |
| ETH-06 | Paywall has a clear close or skip; trial terms stated | Blocker |
| STR-04 | User content has report, block, filter and contact | Blocker |
| LAY-19 | Keyboard open keeps the focused field and action visible | Major |
| TAP-07 | Gesture-only actions have a visible alternative (swipe, drag, pinch, long press) | Major |
| FRM-07 | Right control for the choice | Major |
| FRM-10 | No cognitive test to sign in (CAPTCHA puzzle, recall) without alternative | Major |
| FRM-20 | Checkout: guest first, optional fields collapsed, coupon behind link, billing same as shipping, delivery date shown | Major |
| OVL-08 | No modal for upsell or nonessential content mid-task | Major |
| OVL-11 | Dangerous options are not look-alikes next to each other (test vs live, delete vs archive) | Major |
| DAT-08 | Wide tables have a phone plan (scroll cue, fixed first column, priority columns) | Major |
| DAT-10 | Bar charts start at zero; sensible tick steps | Major |
| RSP-06 | Same features available at every size | Major |
| I18N-05 | Font covers the scripts; tall scripts have room | Major |
| ETH-03 | Consent is separate, specific and withdrawable; no scroll-equals-consent | Major |
| ETH-04 | No confirmshaming or trick wording | Major |
| ETH-08 | No fake urgency, scarcity, social proof, disguised ads, nagging, hidden costs, obstruction | Major |
| ETH-11 | Prominent disclosure and affirmative consent before sensitive data (Android) | Major |
| ETH-12 | Sensitive data not exposed (lock screen, notifications, full card or health data) | Major |
| STR-06 | No forced rating, custom rating prompt, or forced push/tracking permission | Major |
| A11Y-06 | Moving content can be paused; no flashing | Major |
| FIG-07 | Behaviour documented: validation rules, scroll, sticky, limits, sort, data source | Major |
| TXT-17 | Text is real text, not flattened image or outlines | Minor |
| NAV-10 | Breadcrumbs where hierarchy is 3+ levels (web, admin) | Minor |
| NAV-12 | More than one way to find content on larger sites | Minor |
| FRM-02 | Required or optional marked consistently | Minor |
| FRM-05 | Field width hints at expected length | Minor |
| FRM-08 | Dates: typing for far dates, picker for near; no three dropdowns | Minor |
| FRM-11 | Do not ask twice for the same information | Minor |
| FRM-14 | Errors not shown before input is complete | Minor |
| FRM-15 | Long forms also have an error summary at top | Minor |
| FRM-19 | Name fields work internationally | Minor |
| STA-08 | Loading feedback matches duration | Minor |
| STA-15 | Session expiry, timeouts and unsaved-changes prompts | Minor |
| CNT-12 | Help available in context for hard steps | Minor |
| DAT-12 | Chart has a text summary and does not require hover or tap for key values | Minor |
| THM-10 | Theme follows the system; no surprise app-only switch | Minor |
| RSP-08 | Android edge-to-edge drawn | Minor |
| I18N-06 | No text baked into images or vectors | Minor |
| I18N-07 | Locale formats: date, number, currency, address, phone, name order | Minor |
| STR-10 | Notifications are relevant, private, not ads, badge = unread only | Minor |
| A11Y-07 | Reduced-motion behaviour specified; motion purposeful and brief | Minor |
| A11Y-08 | No automatic context change on focus or input | Minor |

## What no check can catch

- Whether the product solves the right problem, and whether guessed features are wanted.
- Whether real users find, understand and finish tasks. Icon meaning, wording and order need testing with people.
- Taste, brand fit and whether the client will like it.
- Behaviour that exists only in a build: performance, animation smoothness, real keyboards, screen readers, system text scaling, gestures, offline sync, double submits, glare and one-handed use.
- Truth of content: real prices, legal and privacy text, claims, medical or financial correctness, licences of assets.
- Legal compliance. Consent, subscription and accessibility law differ by country and change; a lawyer decides.
- Store approval. Reviewers apply judgement, and the rules change.
- Translation quality and cultural fit without a native reader.
- Data the design never imagined: real records that are longer, emptier, older or stranger than the samples.
- Defects a reviewer model simply misses. Screenshot review is not exhaustive and two runs differ, so "zero mistakes" cannot be promised. The closest practical target: zero script errors, two independent review passes, then one human look and a short user test.

## Limits of this research

- Sources seen only as search-result snippets are not cited.
- Pages were read through a fetch tool that returns a model-written summary of each page. Numbers are as that summary reported them; re-check any number against the source before making it a hard Blocker.
- Long pages were read only in part: HIG typography and color, the WCAG quickref (last part not read) and App Review Guidelines (all but a short tail).
- Apple HIG pages were read through their JSON data feed; links point to the matching public pages.
- Material Design 3 (m3.material.io) needs JavaScript and was not read; Material numbers come from Android developer pages and the Material 2 based dark theme codelab. Android window and quality guidance may have newer pages (the large-screen guidance has been replaced by adaptive quality tiers, whose detailed lists were not opened).
- Could not open or got no content: FTC dark patterns report, EDPB deceptive design guidelines (landing page only), UK ICO/CMA joint release, NN/g toast and disabled-button articles, a UI edge-case reference, a Citibank case study, Baymard keyboard article. Nothing is cited from them. Toast duration therefore has no threshold here.
- The Hawaii alert is the only failure case study cited from a page that was opened. Practitioner design-QA sources are vendor blogs, weaker than standards.
- Not covered in depth: European Accessibility Act and national laws, children's design codes, TV, watch, car and XR, email design, games.
- Plugin API property names were checked for TextNode, FrameNode, Image, Variable and reactions pages; others (instance overrides, componentPropertyDefinitions, flowStartingPoints, getImageByHash) are from general knowledge and should be confirmed when coded.
- No check was run against any Figma file.
