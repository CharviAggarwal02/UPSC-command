# UPSC Command — MVP starter

A monorepo starter for a personal UPSC revision tracker: React web app, Expo Android app, Express API, PostgreSQL and Prisma. Your existing workbook is included under `data/`; its topic trackers and 56-day planner are exported to `data/tracker-seed.json`.

## Project layout
- `frontend/` — React web app
- `backend/` — Express API, Prisma schema and seed scripts
- `mobile/` — Expo Android app
- `shared/` — reserved for shared code
- `data/` — workbook and seed data
- `google-apps-script/` — Google Sheets sync script

The `shared/` directory currently has no npm package manifest, so it is not an npm workspace.

## Prerequisites
- Node.js 20+
- npm 10+
- PostgreSQL 15+ (or Docker Desktop)

## Setup
1. Extract this folder and open it in VS Code.
2. Copy `backend/.env.example` to `backend/.env` and set `DATABASE_URL` to valid PostgreSQL credentials. For local PostgreSQL, create a database named `upsc_command` first. Alternatively run `docker compose up -d` (default DB password is `postgres`).
3. From the project root run `npm install`.
4. Run `npm run db:generate`, `npm run db:migrate`, then `npm run db:seed`.
5. In one terminal, start the API with `npm run dev:api` (port 4002 by default).
6. In another terminal, start the web app with `npm run dev:web` (port 5174 by default).
7. For mobile, run `npm run dev:mobile`; install Expo Go on Android and scan the QR. Set `EXPO_PUBLIC_API_URL` in `mobile/.env` to your computer's LAN IP, e.g. `http://192.168.1.10:4002/api` (not localhost on a physical phone).

Database commands require a PostgreSQL account with access to the configured database. If authentication or database permissions fail, fix those credentials/privileges before running migrations or database-backed signup.

## Import strategy
The provided workbook remains unchanged in `data/`. `tracker-seed.json` was generated from the actual `Polity Tracker`, `History Tracker` and `Daily Planner` tabs. The seed script imports topic rows and daily plan rows idempotently. Test & PYQ and Revision Log sheets are retained in the original workbook; dedicated app modules are planned for the next implementation phase.

## Authentication and account provisioning

The web and mobile apps support sign-in and public sign-up. Each account receives a private copy of the baseline topics and daily plan; tasks and connected Google Sheets are also scoped to that user. Passwords must be at least 12 characters and are stored as scrypt hashes. Web sessions use an HttpOnly cookie; the mobile app stores its bearer token with Expo SecureStore. Sign-up attempts are rate-limited in all environments. Failed sign-in attempts are rate-limited when `NODE_ENV=production`. Email verification and password recovery are not implemented, so keep this development server private.

Users can create an account from the sign-in page. Alternatively, provision an account from PowerShell at the repository root by entering an email and hidden password:

```powershell
$env:UPSC_USER_EMAIL = Read-Host "Account email"
$securePassword = Read-Host "Initial password (12+ characters)" -AsSecureString
$env:UPSC_USER_PASSWORD = [System.Net.NetworkCredential]::new("", $securePassword).Password
npm --workspace backend run db:create-user
Remove-Item Env:UPSC_USER_EMAIL, Env:UPSC_USER_PASSWORD
```

Sign in at the web app with that email and password. To provision more accounts, run the command again with a different email.

## MVP endpoints
- `GET /api/health`
- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`
- `GET /api/dashboard`
- `GET /api/subjects`, `POST /api/subjects`, `PATCH /api/subjects/:key` (private subject list; built-in names can also be changed)
- `GET /api/topics?subject=<subject-key>`
- `POST /api/topics` (add a topic to one of the account's subjects)
- `PATCH /api/topics/:id` (edit topic name, coverage, status, confidence and notes)
- `DELETE /api/topics/:id` (permanently remove an owned topic and delete its keyed row from connected Google Sheets)
- `GET /api/plans?from=YYYY-MM-DD&to=YYYY-MM-DD` (date range is inclusive; supported years 1998–3000)
- `PATCH /api/plans/:id` (status, notes)

## Current MVP scope
Dashboard, daily planner, topic tracker, account login, private subject management, seed import, a Pomodoro-style study timer, notes with saved revision history, and responsive web/mobile shells. Timer sessions can be paused or completed early, tagged to a subject, and saved to the signed-in user's study history. Notes can be created, edited, searched, and removed; each edit is retained in the note's history. Users can add and rename custom subjects; subject lists and topic records are stored per account. The shared date-range picker at the top filters daily plans and the overview/performance plan focus and completion totals; it accepts typed or calendar-selected dates from 1998 through 3000. Question bank, test engine, reminders, offline sync and production deployment are not yet implemented. Do not expose this development server publicly.


## Google Sheets live sync

Mobile task creation and task status updates are saved in PostgreSQL first, then sent by the API to Google Sheets. Topic and daily-plan updates are also sent to their matching tabs. Google Sheets sync is optional; without its webhook configuration, app data continues to save in PostgreSQL.

### Configure the Google Sheet webhook

1. Open **Extensions → Apps Script** from one of the Google Sheets you want to sync.
2. Copy `google-apps-script/Code.gs` into the Apps Script editor. Replace `REPLACE_WITH_THE_SAME_LONG_RANDOM_SECRET_AS_API_ENV` with a long random secret.
4. Deploy → **New deployment** → Select **Web app**. Execute as **Me**. Set access to **Anyone** (the secret protects the endpoint), then deploy and authorise it.
5. Copy the Web app URL ending in `/exec`.
6. Put that URL in `GOOGLE_SHEETS_WEBHOOK_URL` and the same secret in `GOOGLE_SHEETS_WEBHOOK_SECRET` in `backend/.env`. Never put this secret in the mobile app.
7. Restart the API. Check `GET /api/sync/status` returns `configured: true`.

Use the **Google Sheets** panel in the web app to add each spreadsheet by pasting its Google Sheets URL. Changes from the app are then sent to every spreadsheet in that list. The Apps Script deployment must have permission to edit each destination spreadsheet (share each one with the Google account that owns the deployment). Removing a spreadsheet stops future syncs to it; it does not delete spreadsheet contents.

The script creates an **App Tasks** tab automatically. It updates rows by a stable `Key`, so repeated edits update the same row instead of duplicating it. Topic changes go to **Polity Tracker** or **History Tracker**, and daily-plan changes go to **Daily Planner**. The script adds a Key column if one is missing.

Topic removals are permanent in the app and delete the matching keyed row from connected tracker tabs. If you already deployed the webhook, update it with the current `google-apps-script/Code.gs` and deploy a new version to enable sheet-row deletion.

### API endpoints added

- `GET /api/sheets`, `POST /api/sheets`, `DELETE /api/sheets/:id` (manage multiple Google Sheets destinations)
- `GET /api/tasks`
- `POST /api/tasks`
- `PATCH /api/tasks/:id`
- `DELETE /api/tasks/:id` (soft delete; Google Sheet row is marked `DELETED`)
- `GET /api/study-sessions` (latest 50 sessions for the signed-in user)
- `POST /api/study-sessions` (save a completed session with its duration and optional subject)
- `DELETE /api/study-sessions/:id` (remove one of the signed-in user's saved sessions)
- `GET /api/notes` (list the signed-in user's notes)
- `POST /api/notes`, `PATCH /api/notes/:id` (create or edit notes; edits are saved as revisions)
- `GET /api/notes/:id/history` (read saved note revisions)
- `DELETE /api/notes/:id` (remove a note and its saved revisions)
- `GET /api/sync/status`

### Important

PostgreSQL is the system of record. This implementation syncs app changes **to Google Sheets**. It does not yet import edits made manually in Google Sheets back into the app. If Google is temporarily unavailable, the database write remains saved and the API response reports the sync failure; retry/outbox delivery is a recommended next reliability improvement.
