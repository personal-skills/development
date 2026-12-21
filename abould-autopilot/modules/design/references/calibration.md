# Calibrating the judges

Run this after any change to the visual or UX rubric, the judge agent files or the model, and before trusting a new kind of screen.

## Sets
- **Known weak:** screens a person rejected. Every one must FAIL, with hard fails that can be checked on the screen.
- **Known good:** screens a person approved as ready to ship. Most should pass, or fail only on faults the person agrees are real.
The team's own sets and past results are in `house/calibration-set.md`, if present.

## Method
1. Start fresh agents from the judge files. Give only what the agent files allow: never say which set a screen is from.
2. Mix weak and good screens in one run at least once, and ask for a ranking. The weak ones should rank at the bottom.
3. Record per screen: verdict, hard fails, D1 to D8, average, and the model used.
4. Spot-check hard fails by zooming in. A wrong one is a rubric fault: tighten the wording.
5. If a weak screen passes, the judge is too kind: add the missed fault as a hard fail or anchor. If an approved screen fails on matters the person disputes, the judge is too harsh: narrow that rule. Re-run both sets after any change.

## Standing result (15 December 2026, final rubric unless stated)
- **Strict:** a previously passed, rejected-by-owner console failed on all 8 screens in the first run (averages 2.3 to 3.1; first rubric wording), and on the 3 re-run on the final wording (2.75 to 3.25). The UX judge failed it too.
- **Weak at ranking:** approved team console screens also failed (6 of 6 across two runs, 2.5 to 3.5), and one rejected screen ranked above two approved ones. One screen scored 2.6 in one run and 3.25 in the next.
- **Not shown:** that any screen can pass. Treat a PASS and a FAIL-by-score with care; hard fails are the dependable signal because they can be checked.
- **Then needed:** approved screens to set the bar against. They arrived; see the run below.

## Blind run with an owner-approved level (15 December 2026)
8 console screens mixed: 5 owner-approved, 3 owner-rejected, with 2 other approved screens as references.
- DESIGN averages: approved 2.88, 3.00, 3.38, 3.50, 3.63; rejected 2.75, 3.13, 3.63. All 8 failed. No threshold separates the two groups.
- DEFECTS: all 8 had hard fails, approved ones included, and the ones spot-checked were real (a clipped row, counts that disagree).
- What this means: hard fails and redesign briefs are dependable; the DESIGN score does not yet track the owner's taste.
- Owner's decision after this run: the bar is DESIGN average 3.7 or more with no dimension under 3 (set to 4.0 first, then 3.7). On the run above, 0 of 5 approved and 0 of 3 rejected screens reach 3.7. Expect long fix loops and possibly NOT FINAL. Re-run this calibration after any rubric or model change.
