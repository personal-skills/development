# Example Prompts — Test `abould-autopilot`

Copy and paste any prompt below into your AI (Antigravity, Claude Code, etc.) to test `abould-autopilot` across **Web**, **Flutter**, **React Native**, **Backend APIs**, and **Video-Match Design & Motion**.

> **Tip:** If you attach a reference video (`.mp4`/`.mov`/`.webm`), `abould-autopilot` will automatically extract PNG keyframes via `gates/extract_video_frames.py` and compare built screenshots via `gates/check_uimatch.py --strict-images --min-similarity 0.55`.

---

## 1. Web — Multi-Tenant SaaS Expense Tracker (`Next.js · Prisma · Postgres`)

```text
Use abould-autopilot to build a Multi-Tenant SaaS Expense Tracker (Next.js + Prisma + Postgres).

Requirements:
- R1: Auth with role guard (owner, member) and strict tenant scoping on every query
- R2: Create, edit, and delete expenses with Zod validation bounds (title max 120 chars, amount > 0)
- R3: Paginated expense list using SQL COUNT(*), debounced search, and category filters
- R4: Monthly spend summary chart with empty, error, and layout-matched loading skeletons (matching card heights, columns, and border radii — no random shimmer boxes)
- R5: Light & dark themes from design/tokens.json with WCAG 4.5:1 contrast, smooth compositor-only animations, and prefers-reduced-motion support
- R6: Playwright E2E + negative RBAC/IDOR tests, plus clean committed git tree
```

---

## 2. Mobile — Offline Daily Notes & Habits App (`Flutter · SQLite`)

```text
Use abould-autopilot to build an Offline Daily Notes & Habits app in Flutter with local SQLite (sqflite).

Requirements:
- R1: Local SQLite schema (notes, users) with parameterized queries and SQL CHECK for non-empty title
- R2: Auth screen with demo account seeding strictly behind kDebugMode and PBKDF2/HMAC hashing inside Isolate.run
- R3: Notes CRUD with pin toggle, maxLength bounds, try/catch error handling, and checking return values before pop()
- R4: Debounced search with request-sequence guard and single-query "Clear filters"
- R5: Profile screen using SQL COUNT(*) (never fetch all rows just to count) and explicit light/dark chipTheme colors
- R6: Layout-matched AppSkeletonBox shimmer loaders respecting MediaQuery.disableAnimations (use pump(Duration(...)) in widget tests, never pumpAndSettle on infinite animations)
- R7: Real UI-interaction widget tests (tap, enterText, submit across CRUD, empty, and error states) and pass flutter analyze
```

---

## 3. Mobile — Field Service Checklist App (`React Native · Expo SQLite`)

```text
Use abould-autopilot to build an offline-first Field Service Checklist app in React Native with expo-sqlite.

Requirements:
- R1: Local expo-sqlite schema and CRUD for field jobs & checklist items with legal status transitions (pending -> in_progress -> done)
- R2: Search and status filter chips with clear empty-state CTA
- R3: Job detail screen with notes, input length bounds, and error recovery
- R4: Layout-matched Skeleton placeholders respecting AccessibilityInfo.isReduceMotionEnabled
- R5: Real UI-interaction tests covering create, toggle, filter, and empty states
```

---

## 4. Backend — Multi-Tenant API Service (`FastAPI · SQLAlchemy · Postgres`)

```text
Use abould-autopilot to build a multi-tenant Backend API service in FastAPI + SQLAlchemy + Postgres.

Requirements:
- R1: Auth context middleware rejecting missing credentials with HTTP 401
- R2: Tenant-scoped CRUD (/api/items) with composite index and SQL CHECK length bounds (1..120)
- R3: Paginated list endpoint returning SQL COUNT(*) total with bounded limit/offset
- R4: Role-guarded DELETE returning 404 cross-tenant (IDOR protection) and 403 for non-owner member
- R5: GET /api/health verifying DB connectivity (SELECT 1) plus pytest negative RBAC/IDOR tests
- R6: Pass gates/check_native_tools.py --strict and gates/check_heavy_qa.py --strict (concurrent load smoke + malformed JSON/encoding DAST probes)
```

---

## 5. Full-Stack — Clinic Appointment & Admin Portal (`NestJS · Postgres · Next.js`)

```text
Use abould-autopilot to build a Clinic Appointment & Admin Portal (NestJS + Postgres + Next.js).

Requirements:
- R1: Patient & doctor auth with strict role guards and tenant scoping
- R2: Doctor availability calendar and atomic slot booking (transaction/TOCTOU safe so double-booking is impossible)
- R3: Patient booking flow with layout-matched loading skeletons, error recovery, and toast feedback
- R4: Doctor daily schedule board with legal state-machine transitions
- R5: Automated concurrency & RBAC tests plus k6 load smoke test (templates/qa/k6-smoke.js)
```

---

## 6. Design & Motion — AI Voice Assistant UI (`Flutter · Video-Match Craft`)

```text
Use abould-autopilot to build a 3-screen AI Voice Assistant UI in Flutter matching the attached reference video.

Requirements:
- R1: First run gates/extract_video_frames.py to extract PNG keyframes from the reference video and sample exact colors from those frames
- R2: Three screens — Home composer, Voice listening orb, and Chat with glowing 4-edge perimeter aura
- R3: Preserve fine film-grain noise texture over the gradient background and match exact edge aura & cavity masking (never flatten to plain smooth gradients)
- R4: Match exact icons & custom geometric brand mark, plus pure GPU CustomPaint 3D orb lighting and crisp rim stroke
- R5: Use blur-to-sharp word reveal (ImageFiltered) on the live transcript
- R6: Every repeating AnimationController must check MediaQuery.disableAnimations and dispose cleanly
- R7: Verify real built PNG screenshots against extracted reference frames with gates/check_uimatch.py --strict-images --min-similarity 0.55
```

---

## 7. Quick Non-REST Contract Test (`GraphQL` / `gRPC` / `tRPC`)

```text
Use abould-autopilot to build a small Team Tasks service using GraphQL (or gRPC / tRPC).

Requirements:
- R1: Define the full schema/router contract in contracts/ and pass gates/gate_contract.py (--graphql / --proto / --trpc) with 100% task.api operation mapping
- R2: Create, list (paginated), update status, and delete tasks with input validation bounds
- R3: Add unit + negative auth tests and pass gates/gate_build.py on a clean committed git tree
```
