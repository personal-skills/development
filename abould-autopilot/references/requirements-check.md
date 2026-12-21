# REQUIREMENTS stage (right after STACK, the only time the owner is asked)

Goal: find out, once, everything the build needs from the owner (API keys, accounts, services, files), get it all in one go, then run the rest of the pipeline without stopping.

## 1. Build the list
Start from `stack.json.services_needing_keys` (written by the STACK stage), then read `prd.md`, `plan.md` and `tasks.json` and list every other outside thing the app needs to build, run and be tested locally. Look for:
- **AI / LLM keys:** OpenAI, Anthropic, Gemini, ElevenLabs, Replicate, etc.
- **Backend services:** Firebase / Supabase project + keys, database URL (local Postgres is the default, so no key needed), Redis.
- **Auth:** Google / Apple / OAuth client IDs, OTP or SMS provider (Twilio, MSG91).
- **Payments:** Razorpay / Stripe **test-mode** keys only.
- **Maps, storage, email, push:** Google Maps key, S3 or Cloudinary, SendGrid or Resend, FCM.
- **Access:** GitHub repo + `gh auth status` (only if a PR is wanted), test accounts for any third-party dashboard, client assets (logo, brand colour, copy).

Write `<run>/requirements.json` (one entry per item):
```json
{ "items": [
  { "id": "OPENAI_API_KEY", "kind": "env", "why": "R4 chat replies", "required": true,
    "fallback": "mock", "how_to_get": "platform.openai.com > API keys" }
] }
```
`kind`: `env` (environment variable), `file` (path that must exist), `cli` (command that must succeed, e.g. `gh auth status`). `fallback`: `mock` (build against a stub and flag it in the report) or `none` (cannot build that part without it).

## 2. Check what is already there
Run `python3 -I gates/check_requirements.py <run>/requirements.json --env .env`. It reads the shell env and `.env`, never prints secret values, and writes `<run>/requirements-status.json` plus a short list of what is missing.

## 3. Ask once, all together
If anything `required` is missing, send ONE message (chat/terminal, plus the `human_wait` notification) listing every missing item with why it is needed and where to get it. Tell the owner to put keys in the project's `.env` file (or the shell env), **never paste keys in chat or any message**. Also say which items can be skipped and will be mocked. Set `state.awaiting_human = "requirements"` and wait.

When the owner says done (or "skip X"): re-run the check. Items still missing with `fallback: mock` are mocked and listed under "Not live yet" in the final report; items with `fallback: none` that are still missing are dropped from scope with a note. Then clear `awaiting_human` and continue to DESIGN || CONTRACT without asking anything else.

If nothing is missing, do not ask at all; go straight on.

## Rules
- Test / sandbox keys only. If a key looks live (`sk_live_`, `rzp_live_`), stop and ask for a test key.
- Never write key values into code, logs, `state.json`, reports or git. Code reads them from env; `.env` must be in `.gitignore` and a `.env.example` with empty values is committed.
- After this stage, a missing key is never a reason to stop: use the mock and flag it.
