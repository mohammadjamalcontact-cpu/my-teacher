# StudentHub — deployment checklist

This file lists what the backend and the app need before real students use them.
It covers the notification work (P0 #5) and the general server setup.

Nothing here is set up yet. No production server exists in this workspace.

---

## 1. Backend environment variables

The API reads these at start. It stops if a required one is missing.

| Name | Required | What it is |
| --- | --- | --- |
| `MONGO_URL` | yes | MongoDB connection string. Use a user and a password. |
| `DB_NAME` | yes | Database name, for example `studenthub`. |
| `JWT_SECRET` | yes | Signs the student tokens. A new value signs out every student. |
| `EMERGENT_LLM_KEY` | yes | Key for the AI tutor and the speech-to-text service. |
| `CRON_SECRET` | for reminders | Shared secret for the daily reminder endpoint. Leave it unset and the endpoint answers 503. |
| `EXPO_PUSH_URL` | no | Push address. **Leave it unset in production.** |

Notes:

- `EXPO_PUSH_URL` exists for tests only. Unset, the code uses the real Expo address `https://exp.host/--/api/v2/push/send`. A wrong value sends no push at all.
- The API loads `backend/.env` if the file exists. On a server, set the variables in the host panel instead. Never commit `.env`.

## 2. Create `CRON_SECRET`

```bash
openssl rand -hex 32
```

- Save the value in the server environment settings.
- Save the same value as a GitHub repository secret (see section 6).
- To change it, update both places in the same hour, or the 18:00 run fails with 401.

Do not put the secret in a file, a commit, a chat or a log.

## 3. MongoDB

- Use a database user with a password, not an open port.
- Allow connections from the server only. Do not open port 27017 to the internet.
- Use a hosted MongoDB or a server with a TLS certificate.
- The API creates its indexes at start (`INDEXES` in `backend/server.py`). This includes the unique indexes on `push_tokens.token`, `notifications.notif_id` and `reminder_log (user_id, kind, day)`. The duplicate guard depends on them, so check that start-up logs no index error.
- Turn on daily backups. Student work, photos and the reminder log live here.

## 4. HTTPS

- The API must answer on a public HTTPS address. GitHub Actions refuses a plain `http://` URL in the reminder workflow on purpose.
- Put the API behind a reverse proxy (Caddy, Nginx, or the host platform) that ends TLS.
- The phone app also needs this address at build time (section 8).

## 5. Public backend URL

Example shape: `https://api.studenthub.example`

- Health check: `GET /health` answers `{"status":"ok"}` with 200.
- The reminder endpoint is `POST /api/admin/notifications/run-reminders`.
- The push token endpoints are `POST` and `DELETE /api/users/me/push-token`.

## 6. GitHub repository secrets

In the repository: Settings → Secrets and variables → Actions.

| Secret | Value |
| --- | --- |
| `API_BASE_URL` | The public HTTPS address, for example `https://api.studenthub.example`. No `/api` at the end. |
| `CRON_SECRET` | The same value as the server variable. |

The workflow is `.github/workflows/daily-reminders.yml` (PR #2). It runs at 15:00 UTC, which is 18:00 in Amman.

**GitHub runs a scheduled workflow only from the default branch.** The file must be on `main` before the daily run starts. You can also start it by hand: Actions → "Daily study reminders" → Run workflow.

## 7. Check the reminder endpoint

Wrong secret (must fail):

```bash
curl -i -X POST "$API_BASE_URL/api/admin/notifications/run-reminders" \
  -H "X-Cron-Secret: wrong"
# expect HTTP 401
```

Right secret:

```bash
curl -s -X POST "$API_BASE_URL/api/admin/notifications/run-reminders" \
  -H "X-Cron-Secret: $CRON_SECRET"
```

Expected answer: a JSON summary with `students`, `sent`, `failed` and the `skipped_*` counts. It never returns tokens or message text.

Run it twice on the same day: the second run must answer `skipped_duplicate` at least 1 and send nothing.

If `CRON_SECRET` is unset on the server, the endpoint answers 503. That is the correct answer, not a fault.

## 8. App build variables

The app reads its API address at build time:

```
EXPO_PUBLIC_BACKEND_URL=https://api.studenthub.example
```

- `frontend/src/api.ts` uses `process.env.EXPO_PUBLIC_BACKEND_URL` and adds `/api`.
- Without it the app calls relative paths. That works in the web proxy preview and fails on a phone.
- For EAS builds, add this to each `build` profile in `frontend/eas.json` as an `env` block, or set it as an EAS environment variable for the profile.

## 9. Security and deployment risks

- **Shared secret, no allow-list.** The reminder endpoint opens with `CRON_SECRET` only. Use a long random value. If it leaks, rotate it at once.
- **Sequential reminders.** `run_daily_reminders` reads students one by one, with several database reads each. At thousands of students one run can pass the 5 minute job timeout. Raise `timeout-minutes` or batch the work before the list gets large.
- **No CORS setting.** `CORSMiddleware` is imported but never added. The web build must be served from the same origin as the API (reverse proxy), or the API needs a CORS allow-list for the web address.
- **Push tokens are stored in plain text** in `push_tokens`, because Expo needs the exact value. Protect the database. The code logs token ids and user ids only.
- **`JWT_SECRET` rotation** signs out every student on every device.
- **No rate limits** on sign-in, register or the tutor endpoints. Add them at the proxy or in the app before a public launch.
- **No admin 2FA.** An admin password alone can broadcast to every student.
- **Push cannot be proved from CI.** A real device build and a real phone test are still needed (see TODO item 5).
