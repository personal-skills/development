# Where mistakes enter or slip through, and what guards each point

No process gives zero mistakes. The aim is the lowest rate, and an honest list of what is left.

## A case this skill learned from
A dark admin console passed several review rounds with a score of 7.5 out of 10 and no Blockers, and was not fit to sell. Causes:

| Cause | What it allowed | Guard now |
|---|---|---|
| Review was a defect checklist; the score was computed from defect counts | A screen with nothing broken scored well however weak it looked | Separate visual judge: anchored dimensions, hard fails, reference comparison |
| "Judge quality against leading apps" was one line with no anchor or reference; the category named was the mobile one | The console was never compared with a good console | Rubric anchors per screen type; reference screens per platform |
| One reviewer for the whole file, told to verify earlier findings, saw earlier scores | Attention went to fixes and state bugs; scores rose by habit | Fresh judges with no history; 8 screens per visual judge; minority veto |
| The key-screen gate used 3 mobile screens and was judged by the builder | The console was built in full before anyone judged it | Pilot gate per platform, judged independently |
| Layout recipe was 23 lines and asked for a stat strip and a table "filling the card" | Stretched rows, copied stat strips, one template for every list | Recipes with column, density and content rules; "never stretch" |
| No table, chart, KPI or header component | Every block hand-placed and plain | `scripts/admin.js` helpers that refuse stretched tables, copied rows and unlabelled charts |
| No overview screen, because the requirement did not ask | No work queue; the landing page was a list | Console rule in planning.md |
| Sample data had no rules beyond "realistic" | Copied nutrition, one photo on several items, clashing dates | sample-data.md, audit checks, judges read the values |
| Only Blockers and Majors had to be fixed | Cropped heads survived three rounds as Minor | All findings fixed before handoff |
| Audit measured legality (styles, contrast, size), not composition | Voids inside filled cards were invisible to it | Audit checks for stretched rows, copied data, repeated photos, blank panels, missing back, loud destructive buttons |

## Pipeline, stage by stage

| Stage | How a mistake enters or slips | Guard | What remains |
|---|---|---|---|
| Preflight | Missing access, agents not registered, review done by the builder | Step 1 checks; no independent judge means NOT FINAL | A connector failing mid-run |
| Intake | Part of the requirement unread; wrong guess | Save verbatim, list unread parts, ask once | Guesses the client would correct |
| Plan | Missing screen or step, thin console, confusing flow | Planner rules, separate verifier, role tasks | Real user needs nobody wrote down |
| Colour and style pick | Style chosen on phone screens only | Console shown at desktop size | A choice the client regrets |
| Foundations, tokens | Poor scale or contrast | Scripted contrast checks, both modes | Taste |
| Components and helpers | Plain or wrong component copied everywhere | Components gate, pilot gate, ladder level 2 | Components no pilot uses |
| Sample data | Fake or inconsistent values | sample-data.md, audit, judges | Domain errors only an expert sees |
| Pilot gate | Skipped, or judged by the builder | Required before other screens; independent judges | Judge error |
| Batch build | Drift from pilots; text overflow | Audit and judge per batch | |
| States, themes, frames | Stale copies; second theme unreadable | Generate from frozen sources; audit every page; defect review of both themes | Visual quality of the second theme is sampled by the visual judge |
| Audit | Check missing, false pass, layer names it relies on | New checks with planted tests; warnings read one by one | Anything not geometric |
| Defect review | Misses small faults, skips screens | Zoom, every screen, coverage table | Vision models miss a large share of fine differences |
| Visual judge | Too kind; too harsh so nothing passes; differs run to run | Hard fails, defect-first, veto, calibration | Taste is not measured; calibration is small |
| UX judge | Cannot see behaviour (hover, keyboard, motion) | Task walk from pictures; lists for a person | Real usability needs real users |
| Fix loop | Patches, verdict shopping, endless work | Ladder, no re-runs on unchanged screens, progress rule | NOT FINAL items |
| Resume | Old "passed" kept after edits | Status resets on edit | State file lost |
| Handoff | Claims beyond what was checked | Definition of done; NOT FINAL | |

## Still needs a person
Whether the client likes it; whether real users finish their tasks; truth of prices, legal, medical or financial content; licences; behaviour that exists only in a build; final accessibility testing.
