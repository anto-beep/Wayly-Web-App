# Wayly — Production Security Forensics (READ-ONLY RCA)

**Deployment:** aged-care-os (wayly.com.au) · active run `bbfaf20f-6af5-4a98-b18a-eab8ce5d3c56`
**Investigated:** production logs (Loki, ~last 24h) + production MongoDB (read-only) + source code (sandbox).
**Report time context:** "now" ≈ 2026-12-12 02:3x UTC. The reported signups occurred 2026-12-11 00:03–00:06 UTC (~26h ago) — **just outside the 24h log-retention window**, so direct request logs for the incident moment are unavailable. Findings for that moment are reconstructed from durable DB state + code and are flagged as INFERRED vs CONFIRMED below.

---

## TL;DR — the real root cause
**The production app is running in non-production mode.** `_IS_PROD = (WAYLY_ENV == "production")`, and `WAYLY_ENV` is **unset** in the production runtime. CONFIRMED independently: `GET /api/health` returns `"version":"preview"` (that field is `WAYLY_VERSION` defaulting to "preview"), and `WAYLY_ENV` is absent from the deployment Secrets, the Dockerfile, and entrypoint.sh.

Because `_IS_PROD = False`, the app's debug paths are **live in production**:
- `POST /api/auth/magic-link/request` returns **`debug_link` + `debug_token` in the HTTP response body** (server.py:695-697) for ANY existing account. This is an **account-takeover primitive**: a caller does not need inbox access — the sign-in token is handed back in the API response.
- `POST /api/auth/send-verification-email` and `GET /api/auth/verification-status` return **`debug_code`** (email_verification.py:200-248) → email-verification bypass.
- The unverified-account grace-period soft block is disabled (server.py:575).

This single misconfiguration explains BOTH reported facts.

---

## A) Did any magic-link VERIFY succeed / was any session actually created?

- **In the last 24h of logs: NO successful magic-link verify.** The only two `AUTH_LOGIN_SUCCESS` events are from `127.0.0.1` (internal/localhost) via `POST /api/auth/login` (password, ~1.2s) for test account `samburke@test.com` (user `d24fd6b1…`). Neither is a magic-link, neither is a Wq account, neither is external. No `/api/auth/magic-link/verify` lines at all in the window.
- **Sessions are stateless JWTs** (access + refresh) — there is NO server-side session table; `user_sessions` is empty for the Wq IDs, which is expected and is NOT the signal. The authoritative signal is the `AUTH_LOGIN_SUCCESS` security event.
- **INFERRED (strong): the two Wq `@example.org` accounts DID complete a magic-link verify ~26h ago** (log retention expired, so not directly in logs). Evidence: both are `email_verified:true` — a flag the `magic_link_verify` path sets (server.py:739-741); the separate email-verification **code for `ab67c30e` is still `consumed:false`** (so verification did NOT come from the code flow); `admin_audit_log` shows **no admin action** verifying them; and `@example.org` is undeliverable so they could not have clicked an emailed link. The only remaining path is the leaked `debug_token`. These accounts have **no TOTP**, so a verify would have minted a full session.
- **The owner's two accounts are protected.** `a.chiware2@gmail.com` (Antony) and `hello@techglove.com.au` (Iggy) both have **`totp_enabled:true`**. `magic_link_verify` returns `requires_mfa` for TOTP accounts and will NOT issue a session without a valid TOTP code (server.py:737). Both show `user_failed_login_count:0` and no lockout. **No session could have been created for the owner's accounts via the magic link / leaked token.**

## B) Source IPs + timestamps
- Signups (CONFIRMED from DB): `wq9463.7f3a@example.org` ("Wq Test 9463", id `ab67c30e…`) created **2026-12-11T00:03:57Z**; `wq9463.b71d@example.org` ("Wq Second 9463", id `03a322a4…`) created **2026-12-11T00:06:25Z** (~2.5 min apart). Both `plan:free`, `role:caregiver`.
- **Source IPs / user-agents for the signups and magic-link requests are NOT available.** Those requests fall outside the 24h Loki window, and rate-limit state is kept in Redis (the Mongo `rate_limits` collection is empty) — no persisted IP/UA. **I therefore cannot confirm whether the signups and the magic-link requests share an IP/UA.** (Gap — would need a longer log window or Redis inspection captured at the time.)
- IPs observed in-window: `136.110.164.121` = the app owner investigating (admin login + 2FA at 02:21, then profile reads of both Wq users). `127.0.0.1` = internal smoke test.

## C) Did either Wq account act beyond signup?
**NO.** Zero `participants` owned/created; zero `free_tool_usage` (DECODER_RUN) rows for either ID (collection has 38 rows total, none theirs); no `FILE_UPLOAD` / `PARTICIPANT_ACCESS` events; no admin endpoint calls; no activity at all in the 24h window. They signed up and (inferred) verified — and did nothing else. No data was read or created.

## D) Admin login activity
One admin sequence, all from `136.110.164.121` (the owner): `GET /api/admin/auth/me` 401 (02:20, pre-login) → `POST /api/admin/auth/login` 200 (02:21:09) → `POST /api/admin/auth/2fa/verify` **200 (02:21:38) — 2FA COMPLETED** → `GET /api/admin/auth/me` 200, then admin reads of both Wq user profiles. This is the owner's own investigation. **Legitimate, TOTP enforced and completed. No unexpected admin login, no admin 2FA failures.**

## E) Anomalies
- No `AUTH_LOGIN_FAILURE`, no `AUTH_LOCKOUT`, no `AUTH_MFA_FAILURE` in 24h.
- 401s (8): owner's pre-login `admin/auth/me` + 7× unauthenticated `POST /api/persona/resolve` (benign client-before-auth). No 403s. No 429 rate-limit spikes. No single-IP request flood in the window.
- Only **2** new accounts since 12-10 (the two Wq accounts) — no broader signup spike.

---

## What actually happened (reconstruction)
1. Someone exercised the signup + magic-link + verification flow against production. They created two `@example.org` accounts (names "Wq Test 9463" / "Wq Second 9463" — test-harness-style).
2. Because `_IS_PROD=False`, `/api/auth/magic-link/request` returned the sign-in `debug_token` directly in the response, letting them verify/sign in to the (non-TOTP) Wq accounts without inbox access. This is why both are `email_verified:true` with the verification code left unconsumed.
3. They also POSTed the owner's two real addresses to `/api/auth/magic-link/request` (~2 min apart) → Wayly emailed the real owner the two "unrequested" sign-in links (anti-enumeration only sends for existing accounts, confirming those accounts exist). The attacker would also have received `debug_token` for those in the response — **but both owner accounts have TOTP, so the token alone cannot complete sign-in.** No takeover of the owner's accounts occurred (0 failed logins, no lockout, no session signal).

## Blast radius
- Owner accounts (TOTP): protected. No evidence of compromise.
- Any **non-TOTP** account: exposed to full takeover for as long as `_IS_PROD=False`, because its sign-in token can be fetched from the magic-link request response by email alone. The two Wq accounts are the only accounts created in this window; they accessed/created no data.

---

## Recommended fixes
1. **[User · Secrets] Root-cause fix:** Add **`WAYLY_ENV=production`** in Deployment Panel → Secrets and redeploy. This flips `_IS_PROD=True` and immediately closes the `debug_link`/`debug_token`/`debug_code` leaks and re-enables the unverified-account soft block. (Recommend also setting `WAYLY_VERSION` to a real build value.) This env var is unset because it was never seeded from preview — preview also runs without it.
2. **[User · Secrets] Invalidate leaked sessions:** Stateless JWTs already issued survive the env fix. Rotate **`JWT_SECRET`** (and `ADMIN_JWT_SECRET` if desired) to force-expire every outstanding token, including any minted for the Wq accounts. Then delete/disable the two Wq accounts (`ab67c30e…`, `03a322a4…`).
3. **[Code · E1] Defense-in-depth:** Do not gate an account-takeover-grade debug field on a single env var. Harden `magic_link_request` / email-verification so `debug_link`/`debug_token`/`debug_code` are never serialized when served on a public host (e.g. require an explicit dev build flag AND a non-public request host), so a missing/renamed env var can never re-expose this.

## Confidence
- CONFIRMED: `_IS_PROD=False` in prod (health `version:preview` + WAYLY_ENV absent from secrets/Dockerfile/entrypoint); debug-leak code paths; both owner accounts TOTP-protected; no in-window successful magic-link verify; Wq accounts did nothing beyond signup; owner's admin 2FA login legitimate.
- INFERRED (no direct log, out of retention): the Wq accounts completed a magic-link verify via the leaked token (basis: email_verified set with code unconsumed, no admin action, undeliverable domain). The attacker's source IP/UA for signups and magic-link requests could not be recovered.
