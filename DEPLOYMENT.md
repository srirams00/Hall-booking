# Deployment (Cloudflare Workers Static Assets)

The frontend is a Vite + React single-page application served from `dist/` via Cloudflare Workers Static Assets (`wrangler.jsonc`, Worker name `hall-booking`, custom domain `https://sjchall.relooptech.in`). Backend data, authentication, and Edge Functions run on Supabase.

## Required Environment Variables

Set these build-time variables in `.env` (for local CLI builds) or in **Cloudflare Dashboard → `hall-booking` → Settings → Build → Variables and secrets** (as **Variable**, not Runtime):

- `VITE_SUPABASE_URL` — Supabase project URL (`https://<ref>.supabase.co`).
- `VITE_SUPABASE_ANON_KEY` — Supabase anon / publishable key (`sb_publishable_...`).
- `VITE_LOGIN_EMAIL_DOMAIN` — Optional; defaults to `sjc-hall.local`.

Do **not** set `RESEND_API_KEY` or `SUPABASE_SERVICE_ROLE_KEY` in Cloudflare build variables. Those belong exclusively in **Supabase Dashboard → Edge Functions → Secrets**.

Optional Supabase Secret for restricting Edge Function CORS:
- `ALLOWED_ORIGINS` — comma-separated list (e.g. `https://sjchall.relooptech.in,http://localhost:5173`). Defaults to `*` if unset.

## Pre-Deploy Checklist

```powershell
npm test
npm run lint
npm run build
npx wrangler deploy --dry-run
```

## Deploy

Frontend pushes to `srirams00/Hall-booking` (`main`) deploy automatically via Cloudflare Workers Builds. Manual CLI deploy:

```powershell
npx wrangler login
npx wrangler deploy
```

Redeploy Supabase Edge Functions separately after editing `supabase/functions/`:

```powershell
npx supabase functions deploy manage-department send-booking-email
```

## Post-Deploy Checklist

1. Confirm `SetupBanner` is hidden on `https://sjchall.relooptech.in/`.
2. Hard-refresh deep routes (`/halls`, `/about`, `/login`) and confirm HTTP 200 and security headers.
3. Add `https://sjchall.relooptech.in` (Site URL) and `https://sjchall.relooptech.in/**` (Redirect URLs) in **Supabase Dashboard → Authentication → URL Configuration**.
4. Confirm migrations `001`–`011` and Edge Functions (`manage-department`, `send-booking-email`) are live on production Supabase.
5. Enable **Leaked Password Protection** in **Supabase Dashboard → Authentication → Password Security**.
6. Set `ALLOWED_ORIGINS=https://sjchall.relooptech.in` and a verified custom domain `EMAIL_FROM` (Resend) in **Supabase Dashboard → Edge Functions → Secrets**.

## Rollout Decision Thresholds

| Metric | Advance (Green) | Hold (Yellow) | Roll Back (Red) |
| --- | --- | --- | --- |
| Edge Function error rate | Within 10% of baseline | 10–100% above baseline | > 2× baseline |
| P95 latency | Within 20% of baseline | 20–50% above baseline | > 50% above baseline |
| Client JS / console errors | No new error types | < 0.1% of sessions | > 0.1% of sessions |

## Rollback

```powershell
npx wrangler deployments list
npx wrangler rollback
```

Note: `wrangler rollback` reverts Worker/static assets only; Supabase database migrations and Edge Functions are independent.

## Quick Runbook

- **`Setup required` banner visible:** Check **Settings → Build → Variables and secrets** (not Runtime) for `VITE_SUPABASE_URL` (`supabase.co`, not `supabse.co`) and `VITE_SUPABASE_ANON_KEY`, then trigger a fresh build.
- **Email fails (503/502):** Check Supabase Edge Function logs by `x-request-id` for `email_request_rejected` (`missing_resend_api_key`) or `email_provider_failed` (`providerStatus`).
- **Auth redirect fails:** Verify `https://sjchall.relooptech.in` is saved in Supabase Auth → URL Configuration.
