# The fix loop

Every finding from the audit, the defect reviewer, the visual judge or the UX judge is fixed without asking the user. A DESIGN fail (average under 3.7, or the rest of the DESIGN bar missed) is a finding: apply the judge's redesign brief and climb this ladder until it passes. There is no round limit; there is a ladder, and each failure moves up it.

## Register
Keep `openFindings` in `state.json`: `{id, screen, from, severity or hardFail, text, rootCause, level, attempts:[{level, change, result}]}`. Group by root cause first: one data, token, component or recipe fault shows up on many screens and is fixed once.

| Root cause | Fix at |
|---|---|
| Copied or wrong values, repeated photos | `sample-data.json`, then rebuild the blocks that use it |
| Colour, type, spacing, radius | tokens |
| A control, card, table, chart | component or `scripts/admin.js` helper |
| Voids, hierarchy, weak composition | the screen's layout recipe |
| Missing screen, step or content; confusing flow | the plan, then build |

## Ladder
1. **Repair** at the source named above; regenerate copies, states, themes and frames; re-audit.
2. **Component:** the same finding survives, or appears on two screens: change the component or helper.
3. **Rebuild** the screen from empty with a structurally different recipe from the layout references (not a re-arrangement of the same blocks). A screen that fails DESIGN twice, or has a layout hard fail (H3, H4, H10, H11) twice, comes straight here.
4. **System:** pilots or several screens still fail: change that platform's style recipe (shell, density, surfaces, component styling), rebuild its pilots, pass the gate again, then rebuild the rest.
5. **Structure:** still failing: change the information architecture (split or merge screens, different navigation or primary object), update and re-verify the plan, rebuild.

After each step, a fresh judge sees the changed screens with no earlier verdicts. Re-check neighbours that share the changed component.

Keep the previous version of a rebuilt screen on a `Rejected` page until the new one passes. Never touch layers this run did not create.

## Not allowed
- Re-running a judge on an unchanged screen hoping for a better verdict.
- Lowering a threshold, editing the rubric or an agent file, or telling a judge what an earlier one said.
- Passing by removing required content, shrinking text, or deleting the screen from scope.
- The builder marking its own screen as passed.

## When to stop
A finding stops only when levels 1 to 5 have been tried with at least three structurally different layouts, or something outside your control blocks it (permission, missing input, rate or credit limit, tool outage). Also stop if a whole pass over the ladder leaves no fewer open hard fails and no higher DESIGN average than before. Then finish everything else and head the handoff **NOT FINAL**: for each open item the screenshot, which judge failed it and why, what was tried at each level, and what a person would need to decide or supply.

## Resume
At the start of every session read `state.json` and `openFindings` before anything else. Check that the node ids still exist. Status goes `planned → built → audited → judged → passed`; any edit to a screen or to a component it uses sends it back to `built`. On a rate limit, save state and continue when it lifts.
