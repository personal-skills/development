# Product planning rules

Used by the planner and the verifier. The goal is a product that is simple to use and fit to launch.

## Simplicity rules

1. One main job per screen, with one primary button. State the job in one sentence; if you need "and", consider splitting.
2. The most used task is reachable from Home in 1 tap, and finishes in 3 taps or fewer where possible.
3. Bottom navigation: 3–5 visible items for the things used most. Do not hide main destinations in a hamburger menu on mobile.
4. Show the essential first; move rare or advanced options one level down, with a visible way to find them.
5. No screen is a dead end. Every screen has a way back or forward.
6. Ask for as little as possible. Each form field needs a reason. Collect the rest later, when it is needed.
7. Let people see value before sign-up if the product allows it (guest mode). If sign-up is required, keep it short.
8. Onboarding is at most 3 screens and skippable. Ask for a permission (notifications, camera, location) only when the user reaches the feature that needs it.
9. Plain words users already know. No internal or technical terms.
10. Touch targets at least 44 px (48 on Android); primary actions within thumb reach.

## Priority

Give every feature one level, with the reason:

- **P1 Core**: why the product exists; used often. On Home or in the bottom navigation, visually highlighted.
- **P2 Supporting**: used sometimes. One level down.
- **P3 Utility**: rare (settings, legal, account). Under Profile or a side menu.

On each screen, order content by priority. Mark every list as primary (main content) or secondary (can sit lower, collapsed, in a side panel on web).

## Screen order

Splash → Onboarding → Authentication (sign up, log in, forgot password, verify) → First-time setup → Home → core flows in priority order → supporting flows → Notifications → Profile → Settings → Legal and account. Admin and other roles follow as separate sets.

## States to plan for every screen that needs them

Loading, empty (first use), filled, error with a way to recover, offline, permission denied, success confirmation. Empty and error states say what to do next. Destructive actions ask to confirm.

## Rules that reviews often find broken

- Every route into a task collects the data the task needs, not only the first-visit route.
- A change waiting for approval keeps the old record valid, and the other role can accept or decline it.
- Deadlines that wait for staff count opening hours, not clock hours, and both sides are told in time.
- Every status has a way for someone to act on it, and every message has a channel that reaches the person.
- Every screen named anywhere is in the screen list with its own entry.

## Role tasks
For each role, list the 3 to 6 most frequent tasks and the riskiest one, each with its start screen, steps and click count. The UX judge walks exactly these.

## Consoles (admin panel, signed-in web app)
A console opens on an overview: what needs attention, a few numbers with period and comparison, recent activity, all from data the product already holds. A requirement that only names the role still needs this; list it as an assumption. It adds no new feature; anything that would need new data or a new feature goes under Suggestions. Give every queue item and number somewhere to go. Plan each list's columns, filters, bulk and row actions, and what each role decides there.

## State matrix

List each state once as a row: screen, state, how it is shown (dialog, sheet, toast, banner, empty, loading), what changes, which button is disabled, text used. Give a state its own frame once per pattern and screen where it differs; do not multiply every screen by every state.

## Accessibility and language

Record the UI language and direction, and any audience needs (older users, outdoor use, low vision).

## Store requirements (check the current official rules before relying on these)

- If an account can be created, it can be deleted inside the app. Google Play also expects a web page for deletion requests.
- If the app offers third-party sign-in such as Google, Apple expects an equivalent private option such as Sign in with Apple.
- Privacy Policy and Terms are reachable before and after sign-up.

## Common things requirements forget

Forgot password, email verification, logout, delete account, edit and delete for anything the user can add, search and filter for long lists, notification list and preferences, payment failure and refunds where money is involved, admin screens to manage whatever users see, first-time empty states, help or contact.

A forgotten item that the product cannot work or ship without gets added. A new feature nobody asked for is only listed under "Suggestions" and not built.
