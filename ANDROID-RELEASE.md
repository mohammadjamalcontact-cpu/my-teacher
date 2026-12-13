# StudentHub Android release

The Android app is built from `frontend/` using Expo EAS Build. The release branch is `release/android-studenthub`; `main` is intentionally unchanged.

## Backend deployment

Deploy the FastAPI service from `backend/` with a persistent MongoDB database. Set the variables listed in `backend/.env.example` in the hosting provider's secret/environment settings. Do not commit real credentials. The API must be publicly reachable over HTTPS before producing a distributable APK.

## EAS project setup (one-time)

1. Install Node.js LTS and Yarn 1.22.22.
2. Run `cd frontend && yarn install --frozen-lockfile`.
3. Run `npx eas-cli login` using the release owner's Expo account.
4. Run `npx eas-cli init` and link this Expo project. Keep the generated EAS project ID in Expo app config under `expo.extra.eas.projectId` (do not commit access tokens).
5. In EAS project environment variables, create `EXPO_PUBLIC_BACKEND_URL` for the production environment. Its value must be the deployed HTTPS API base URL, without a trailing `/api`.

## Build an installable APK

From `frontend/`:

```bash
yarn build:android:apk
```

Or use the preview profile:

```bash
yarn build:android:preview
```

EAS builds remotely and provides the APK download URL when the build finishes. Install the APK on a physical Android device and verify sign-in, session persistence, lessons, quizzes, tutor streaming, pronunciation/microphone permission, avatar upload, and notification permission.

## GitHub Actions (manual)

The `Android APK` workflow can be started from the Actions tab. Add repository secrets `EXPO_TOKEN` and `EXPO_PUBLIC_BACKEND_URL` first. EAS must already be linked to the project as described above.

## Release gates

- A production HTTPS backend and MongoDB database are required; the APK does not contain the backend or database.
- Configure the LLM provider key and validate AI tutor and speech-to-text calls on the deployed service.
- Push notifications require Expo project credentials and Android device testing. Scheduled reminders additionally require `CRON_SECRET` and a configured scheduler.
- Google OAuth must be tested using the installed app's redirect/deep-link configuration; a blank native redirect is not a valid production OAuth setup.
- Do not describe the APK as production-ready until the device test checklist passes.
