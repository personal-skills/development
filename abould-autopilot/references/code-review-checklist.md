# 12-Area Code Review Checklist (modules/code-review)

Executed by the Integrator on the merged diff (`main..integration`) before `TEST`:

1. **Contract Alignment:** Endpoints, payloads, status codes, and types match `contracts/openapi.yaml` and `contracts/schema.prisma`.
2. **Authentication & Session:** Every protected route validates session/token; no client-trusted role headers.
3. **Authorization & IDOR:** Resource queries scope by authenticated user/role (`where: { userId }`).
4. **Input Validation:** Request bodies, query params, and params validated cleanly; 400 on malformed input.
5. **Error Handling:** No swallowed errors, unhandled promise rejections, or stack traces leaked in responses.
6. **Database & Transactions:** Multi-step state/money writes use transactions; no N+1 queries on primary lists.
7. **Secrets & PII:** Zero hardcoded secrets, keys, passwords, or sensitive logs.
8. **Injection & XSS:** Parameterized Prisma/SQL queries; sanitized HTML/URLs.
9. **Frontend State & Tokens:** Loading, empty, error states implemented; uses `design/tokens.json` tokens (no arbitrary magic colors).
10. **Test Integrity:** Unit and contract tests exist for business rules; zero `.skip`, `.only`, or weakened assertions.
11. **Dependencies & Config:** Lockfiles clean, no unrequested packages, local env defaults safe for E0.
12. **Health & Seed:** `/api/health` returns 200 with DB connectivity check; seed script is idempotent.
