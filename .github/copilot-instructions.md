# StudentHub — repository instructions

StudentHub is a study app for school and university students. It has an Expo +
React Native app and a FastAPI + MongoDB backend. The app is bilingual
(English / Arabic, RTL) and uses an AI tutor with a Socratic teaching style.

## Layout

- `frontend/` — Expo SDK 58, expo-router, strict TypeScript, TanStack Query.
  Screens live in `frontend/app/`, shared code in `frontend/src/`.
- `backend/` — `server.py` (FastAPI app and all routes), `models.py` (Pydantic
  documents), `seed.py`, `tests/` (pytest, real HTTP against port 8001).
- `TODO-TOMORROW.md` — verified task list. Keep it true.
- `DEPLOYMENT.md` (on the docs branch) — server checklist.

## Commands

Backend tests (the API must run on 127.0.0.1:8001 and MongoDB must be up):

```bash
cd backend && /tmp/venv/bin/python -m pytest tests -q -o addopts=""
```

Frontend checks:

```bash
cd frontend && npx tsc --noEmit
```

Run the app: `cd frontend && npx expo start --web` (or port 8081).
Run the API: `cd backend && uvicorn server:app --host 0.0.0.0 --port 8001`.

## Conventions

- All routes live under `/api`. Register them on the FastAPI `app` like the
  existing ones, with a Pydantic input model and a response dict.
- Ids are app-level `uuid4` strings (`user_`, `les_`, `trm_`, `sup_`, ...).
  Never return MongoDB `_id`.
- Read the student from the JWT with `Depends(get_current_user)`. Never accept
  a `user_id` from the client. Every query that touches student data filters on
  `user["user_id"]`.
- Add an index for every new query in `INDEXES` next to `db`.
- Store aware UTC datetimes (`utcnow()`); serialize before sending.
- Frontend: colors only from `src/theme.ts`; text in both languages in
  `src/i18n.tsx` (add the EN and AR keys together); data through `src/api.ts`
  and TanStack Query, not `fetch` in `useEffect`.
- Storage goes through `src/utils/storage`; token storage uses `secure*`.
- Never show "Not ready yet". Build the feature, link it to a real screen, or
  take the control off the screen.
- No fake success messages and no mock data that looks real.

## Security

- Never commit `.env` or any secret. `JWT_SECRET`, `EMERGENT_LLM_KEY`,
  `MONGO_URL`, `CRON_SECRET` and `CORS_ORIGINS` come from the environment.
- The reminder endpoint needs `X-Cron-Secret` compared with
  `hmac.compare_digest`.
- Account deletion removes every collection that holds the student's work.
- Do not log tokens, push tokens or message text.

## Git

- Work on a new branch from `main`; never commit to `main` directly.
- Do not touch `cleanup/hardening` or change an open PR branch.
- Use Conventional Commit messages. Do not merge a PR without the owner's
  approval. Do not force-push.
