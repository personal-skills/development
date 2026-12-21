# DEPLOY (after RELEASE, only when the owner asks)

The pipeline ends at a tested local build. Deploying reaches real users, servers and stores, so it never runs on its own: do it only when the owner says to deploy, and name the target, what will go live and whether it can be rolled back before you start. Default target is **staging / preview**, never production, unless the owner names production.

## Before any deploy
- `RELEASE` reached with verdict READY, and `qa/report.pdf` exists.
- Nothing in "Not live yet (mocked)" is needed for the target; if it is, list it to the owner.
- Secrets go into the host's secret store (Vercel env, Firebase config, GitHub Actions secrets), never into the repo.
- CLI signed in by the owner: `vercel whoami`, `firebase login:list`, `supabase projects list`, `gh auth status`, `eas whoami`. If not, tell the owner which login is needed and stop that target.

## Targets by stack (from `stack.json`)
| Layer | Staging / preview | Production (owner names it) |
|---|---|---|
| Next.js | `vercel deploy` (preview URL) | `vercel deploy --prod` |
| Node API | Render/Railway/Fly preview service, or `docker build` + the owner's host | same host, prod service |
| Postgres | managed DB staging branch (Neon/Supabase branch); run `prisma migrate deploy` | prod DB: migrations only after a backup |
| Firebase | `firebase hosting:channel:deploy preview`, functions to the staging project (`firebase use staging`) | `firebase deploy` on the prod project |
| Supabase | `supabase db push` to the staging project | prod project after backup |
| Flutter Android | `flutter build appbundle` + upload to Play **internal testing** | promote to production in Play Console (owner does it) |
| Flutter / RN iOS | build + upload to **TestFlight** (`flutter build ipa`, or `eas build` + `eas submit`) | App Store submission (owner does it) |

## After deploy
Smoke-test the deployed URL / build with the autotest module in read-only mode (E3 rules for production), write `deploy.json` {target, url, commit, time, rollback_steps}, and send the `release_ready` notification with the URL. Store submissions and production promotions stay with the owner.
