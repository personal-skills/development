# STACK stage (right after PLAN, before REQUIREMENTS)

Goal: pick the best tech stack and architecture for THIS product from the PRD, write it down with reasons, and hand it to REQUIREMENTS (which keys to ask for) and the Architect (what to scaffold and which contracts to write). Decide on your own; do not ask the owner. Record every choice and its reason in `<run>/stack.md`.

## 1. Read the product signals
From `prd.md` + `plan.md`, score each signal yes / no / unclear:

| Signal | Look for |
|---|---|
| Platforms | "app", "Play Store", "App Store", "iOS/Android" → mobile; "website", "dashboard", "admin panel", "SEO" → web; both |
| Client named a stack | PRD or brief names Flutter, FlutterFlow, React Native, Next.js, Firebase, Supabase, etc. → **use it, it overrides everything below** |
| Realtime | chat, live tracking, live orders, presence, notifications in-app |
| Offline | works without internet, field use, sync later |
| AI | chat with AI, summaries, image/voice generation, RAG over documents, recommendations |
| Data shape | many relations, reports, money, inventory → relational; loose documents, feeds → document store |
| Roles / multi-tenant | admin + user + vendor, organisations, SaaS tenants |
| Payments | Razorpay (India), Stripe (global), subscriptions vs one-off |
| SEO / public pages | marketing pages, listings that must rank |
| Heavy native | camera/AR, BLE, background location, health data, widgets |
| Scale & budget | MVP / prototype vs large production; small team maintenance |

## 2. Choose (first matching rule wins per layer)

**Mobile app**
- Client says FlutterFlow, or it is a simple CRUD MVP the client wants to edit visually → **FlutterFlow + Firebase**.
- Mobile only, or mobile + simple web, offline or heavy native, polished UI → **Flutter** (Riverpod, go_router, Dio/Freezed).
- Team or client is JS-only, or code sharing with a React web app matters most → **React Native (Expo)**.

**Web**
- Any web app, dashboard, admin panel, SaaS, or SEO pages → **Next.js (App Router, TypeScript, Tailwind)**. Default template: `templates/next-postgres`.
- Pure marketing site with no backend → Next.js static export.

**Backend + database**
- Relational data, money, reports, multi-tenant SaaS, or complex permissions → **PostgreSQL + Prisma**; API as Next.js route handlers, or a separate **Node.js (Fastify/Express) service** if mobile and web both use it heavily.
- Mobile-first MVP, realtime chat/feeds, simple per-user data, fastest time to market → **Firebase** (Auth, Firestore, Cloud Functions, FCM, Storage).
- Wants Postgres + realtime + auth in one hosted service, or row-level security per tenant → **Supabase**.
- Local default for building and testing is always local Postgres (Docker) or the Firebase/Supabase local emulator, so the E0 build never needs production.

**Realtime:** Firestore listeners / Supabase Realtime if already chosen; else WebSockets (Socket.IO) on the Node service.
**AI:** a server-side AI service module (never call LLM keys from the client). Provider by need: OpenAI / Anthropic / Gemini for chat and summaries; embeddings + **pgvector** (Postgres) or Supabase vector for RAG; queue long jobs (BullMQ + Redis) when a call can take > 10 s.
**Auth:** Firebase Auth or Supabase Auth if that backend is chosen; else Auth.js (NextAuth) / JWT on the Node service. Phone OTP for Indian consumer apps.
**Payments:** Razorpay for India, Stripe otherwise; webhooks verified server-side; test mode only.
**Storage:** Firebase Storage / Supabase Storage if chosen; else S3-compatible (S3, R2) or Cloudinary for images.
**Notifications:** FCM for push; Resend or SendGrid for email; MSG91 or Twilio for SMS.
**Testing:** web → Vitest + Playwright; Flutter → `flutter test` + integration_test; React Native → Jest + Detox/Maestro; API → contract tests against `contracts/openapi.yaml`.

Prefer the smallest stack that covers every requirement (Reuse-First Ladder): fewer services, fewer keys, fewer moving parts. Never add a service no requirement needs.

## 3. Architecture shape
Pick one and say why in `stack.md`:
- **A. Web monolith:** Next.js (UI + API routes) + Postgres. Default for web-only.
- **B. Mobile + BaaS:** Flutter/RN + Firebase or Supabase (+ Cloud Functions for server logic, payments, AI).
- **C. Mobile + web + shared API:** Flutter/RN app + Next.js web/admin + one Node API service + Postgres. Use when two clients share business logic.
- **D. Any of the above + AI service:** add an AI module/worker with queue when AI calls are long or many.

## 4. Write the outputs
`<run>/stack.json`:
```json
{
  "shape": "C",
  "platforms": ["android", "ios", "web-admin"],
  "layers": {
    "mobile": "flutter", "web": "nextjs", "api": "node-fastify",
    "db": "postgres-prisma", "auth": "jwt-phone-otp", "realtime": "socketio",
    "ai": "openai+pgvector", "payments": "razorpay", "storage": "s3", "push": "fcm"
  },
  "templates": { "web": "templates/next-postgres", "mobile": "scaffold: flutter create" },
  "test_cmds": { "web": "npm test && npx playwright test", "mobile": "flutter test" },
  "services_needing_keys": ["OPENAI_API_KEY", "RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "FCM_SERVER_KEY"],
  "client_override": false,
  "reasons": { "mobile": "R1-R3 need offline cart + camera; Flutter", "db": "orders, payments, reports are relational" }
}
```
`<run>/stack.md`: one short paragraph per layer: choice, reason tied to requirement IDs, and the main alternative rejected.

Run `python3 -I gates/gate_stack.py <run>/stack.json` and fix until it passes.

## 5. Hand-offs
- **REQUIREMENTS** builds `requirements.json` from `stack.json.services_needing_keys` plus anything else the layers need.
- **Architect** scaffolds `repo/` per `stack.json.templates`: copy the template if it exists in `templates/`, otherwise scaffold with the stack's official CLI (`flutter create`, `npx create-expo-app`, `npx create-next-app`, `firebase init emulators`, `supabase init`) and commit. Contracts: `contracts/openapi.yaml` for every API the clients call (REST routes or Cloud Functions), and the data model in `contracts/schema.prisma` (Postgres) or `contracts/schema.sql` (Firestore/Supabase: one table block per collection/table with fields, types and rules).
- **Dev agents** use `stack.json.test_cmds` in their task reports so `gate_task.py` re-runs the right tests; the Integrator passes them to `gate_build.py --test-cmd`.
