# Deployment (Cloudflare Workers Static Assets)

The frontend is a Vite + React single-page application served from `dist/` via Cloudflare Workers Static Assets (`wrangler.jsonc`). Backend data, authentication, and Edge Functions run on Supabase.

## Required Environment Variables

Set these build-time variables in `.env` (for local CLI builds) or in your Cloudflare Workers Builds environment:

- `VITE_SUPABASE_URL` — Supabase project URL.
- `VITE_SUPABASE_ANON_KEY` — Supabase anon / publishable key.
- `VITE_LOGIN_EMAIL_DOMAIN` — Optional; defaults to `sjc-hall.local`.

Do **not** set `RESEND_API_KEY` or `SUPABASE_SERVICE_ROLE_KEY` in Cloudflare build variables. Those belong exclusively in **Supabase Secrets** for the Edge Functions (`send-booking-email` and `manage-department`).

## Pre-Deploy Checklist

```powershell
npm test
npm run lint
npm run build
npx wrangler deploy --dry-run
```

## Deploy

Authenticate once with Cloudflare if needed, then deploy:

```powershell
npx wrangler login
npx wrangler deploy
```

After deploying:
1. Confirm the `SetupBanner` is hidden on `/`.
2. Hard-refresh deep routes (`/halls`, `/about`, `/login`) and confirm HTTP 200.
3. Add the deployed URL to **Supabase Dashboard → Authentication → URL Configuration** (Site URL and Redirect URLs).
4. Confirm migrations `001`–`009` and Edge Functions (`manage-department`, `send-booking-email`) are live on the target Supabase project.

## Rollback

```powershell
npx wrangler deployments list
npx wrangler rollback
```

Note: `wrangler rollback` reverts Worker/static assets only; Supabase database migrations and Edge Functions are independent.
