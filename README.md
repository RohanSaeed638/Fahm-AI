# Fahm AI

Adaptive learning platform: learner model (Bayesian Knowledge Tracing), misconception detection,
adaptive next-activity selection, AI tutor, instructor analytics. Next.js + PostgreSQL.

## Setup

```bash
npm install
cp .env.example .env.local      # then set DATABASE_URL
npm run migrate                 # creates/updates tables
npm run dev
```

Optional demo data: `npm run seed` (instructor@demo.test / demo-pass-1, class code DEMO01).
Promote an admin: `npm run make-admin -- you@example.com`.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run migrate` | Apply `migrations/*.sql` (tracked in `schema_migrations`) |
| `npm test` | Engine + repository tests (repository tests run on in-process Postgres, no server needed) |
| `npm run e2e` | Browser walkthrough (needs a running dev server; see `scripts/e2e.mjs`) |

## Architecture

- `src/lib/engine/*` — pure learning logic (mastery, misconceptions, adaptive selection, analytics).
- `src/lib/store.ts` — Postgres repository. Each request loads only the rows the caller may see
  (one learner, or one instructor's class), runs the engine, and persists the changes.
- `src/lib/grading.ts` — deterministic grading; LLM output never decides correctness.
- `migrations/` — SQL migrations.

## End-to-end test

The walkthrough creates throwaway accounts (`*@t.test`) in whatever database `DATABASE_URL` points to, so prefer a dev/staging database.

```bash
npx next dev -p 3060     # in another terminal
npm run e2e
npm run e2e:cleanup      # deletes only the *@t.test accounts and their data
```
