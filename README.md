# LetsSplit

LetsSplit is a Next.js app for sharing expenses and tracking bills with a group. Supabase stores accounts, memberships, the ledger and receipt files.

## Run locally

Use Node.js 24 and npm. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in `.env.local` for a separate development project with the LetsSplit schema. Leave `LETSSPLIT_EMAIL_SIGNUP_ENABLED` off until the [email login runbook](supabase/EMAIL_AUTH.md) checks pass. It covers Gmail SMTP, Turnstile, server-only credentials and existing sessions.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). For testing, use sample groups and receipts. Files in `supabase/` include historical patches that can overlap. Check the existing schema before applying any SQL.

## How bills work

- New groups start with one monthly Rent bill unless the creator deselects it. Existing groups keep their own bills.
- In **Bills → Manage bills**, the owner can change a bill’s name, type, amount and schedule. A variable bill stores zero as its scheduled amount. Each recorded payment has a positive amount.
- The bill calendar uses the billing month. The spending report uses the payment date. A payment counts once in group spending and appears in Bills. Settlements only affect balances.
- Payments reference bill IDs. Splits, payers and settlements reference membership IDs. Keep these separate from account IDs and display names.

## Checks

```sh
npm test
npm run lint
npm run build
```

The Node tests cover bill setup, monthly status, split presets, spending and balances without connecting to Supabase. The SQL tests require a separate test database.
