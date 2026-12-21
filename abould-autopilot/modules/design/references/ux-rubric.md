# UX walk-through rubric (used by abould-ux-judge)

Judges whether each role can do its real work, easily and with confidence, using only what is on the screens.

## Tasks

Take the role list and top tasks from the plan (`Role tasks` section). If missing, write them yourself from the requirement and say so. Each role needs:

- the 3 to 6 things it does most often,
- the riskiest thing it can do (delete, refund, publish, deactivate),
- first use with no data, and recovery from one mistake and one failed save.

Typical console tasks: see what needs attention today; find one record; change it; add a new one; act on several at once; undo or correct; answer "what happened to this?".

## Walking a task

Start where the role lands after sign in (or app open). At every step, look only at that screen and answer:

1. Would this user know what to do next?
2. Is the control visible without hunting?
3. Is its wording or icon what they would expect?
4. After acting, would they know it worked, and where they are now?

A "no" is a finding, with the screen and the control. Record clicks, screens, fields typed, and any point where the user must remember something from another screen.

## Also check

The ten Nielsen heuristics (system status; real-world language; control and undo; consistency; error prevention; recognition over recall; efficiency for experts; minimal design; error recovery; help). Plus, for consoles: filters and sort survive going into a record and back; bulk work does not need one-by-one repetition; long forms keep the save action reachable; every status has a next action; every notification or queue item leads to the thing itself.

## Severity (0 to 4)

4: task cannot be finished, or a destructive mistake is easy. 3: likely wrong turn, hunting or confusion for a typical user. 2: extra effort or doubt. 1: cosmetic. 0: not a problem.

## Fail conditions

- Any severity 4 or 3.
- A top task that takes more than 3 clicks from landing when 3 would do, or more than 1 click to reach its starting screen.
- A step with no screen or state for it.
- A console whose landing page does not lead into the day's work.
- A screen the role would call confusing, or would be embarrassed to use in front of their own customer. Say what causes it.

Severity 2 findings are fixed too before the final round; they do not block a pilot gate.

## Report

Per role and task: path taken (screen names), clicks, result (done / done with trouble / blocked), findings with severity and exact fix. Then verdict per role: PASS or FAIL. Then the tasks you could not walk, and why. Screens are static pictures: say which answers depend on behaviour you could not see (hover, keyboard, timing) and list those for a person to try.
