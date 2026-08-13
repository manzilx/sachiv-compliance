# Sachiv — AI Statutory Compliance (Companies Act, 2013)

Single Next.js 15 (App Router, React 19) app in TypeScript. Embedded SQLite via
`better-sqlite3`. No separate backend or external database. Local dev does not
need Docker; `Dockerfile` + `fly.toml` are only for Fly.io.

See `README.md` and `package.json` scripts for the canonical command list.

## Cursor Cloud specific instructions

The update script runs `npm install`, so dependencies (including the native
`better-sqlite3` build) are already in place when a session starts.

- Dev server runs on the non-standard port **3459** (not 3000). `npm run dev`
  kills whatever is on 3459, deletes `.next`, then starts `next dev -p 3459`.
  That stops a leftover process from an old `main` checkout serving the
  Portfolio grid. Open http://localhost:3459/. The top-right kicker must say
  **Playbook**. If it says Portfolio / Reference, the running server is old
  code — stop it and run `npm run dev` from this branch.
- The database and uploads live under `./data/` (gitignored) and are created on
  first access — they do **not** persist on a fresh VM. Run `npm run seed` to
  load three demo companies for end-to-end exploration (`seed` only inserts when
  the DB is empty; use `npm run seed:reset` to wipe and reseed). Test Pvt. Ltd. /
  Test Private Limited rows are not part of the official seed — remove them with
  `npm run seed:purge-tests` without wiping real files. The update
  script intentionally does not seed, so seed manually when you need demo data.
- There is no ESLint. The "lint" gate is `npm run check` (`tsc --noEmit`).
  Tests are `npm test` (Vitest). `npm run verify` = check + test + build.
- `npm run build` writes to `.next-build` while `npm run dev` uses `.next`
  (separate dirs via `NEXT_DIST_DIR`), so building does not disturb a running
  dev server.
- AI advisor/drafting are optional. Without `DEEPSEEK_API_KEY` (set in `.env`,
  see `.env.example`) every AI surface falls back to deterministic rule-engine
  output, so the app is fully usable with no key.
- The playbook is the app shell: the left rail is on every page (company file,
  Reference, and new-company). `/` redirects to the worst company file.
  `/companies/new` is onboarding, not a file. Switch companies in the rail;
  `?view=` selects a chapter, file, or desk surface. Calendar sits under Today
  (`?view=calendar`) as an Outlook-style day / week / month grid; filings are
  all-day events on their due date. Sample forms live on each obligation
  (attachments + Draft …), not on a separate Forms page. Reference is `/reference`.
- Fly.io: `fly deploy --ha=false` from the repo root (needs `flyctl` +
  `FLY_API_TOKEN`). SQLite lives on volume `sachiv_data` at `/data`
  (`SACHIV_DATA_DIR`). **Never scale above one Machine** — two processes will
  corrupt the file. The container listens on **8080** (not 3459). First boot
  runs `npm run seed` against the volume. Optional:
  `fly secrets set DEEPSEEK_API_KEY=...`. Health check is `GET /api/health`.
  The public `*.fly.dev` URL is unauthenticated (same as local); treat a Fly
  deploy as a demo, not a multi-user host.
