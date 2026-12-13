# StudentHub — To-Do List for Tomorrow

App today: every design page is in the app, in light and dark mode. Most features work with real data.

State on 13 Dec 2026:

- `main` = `7eb2981`. It holds the timed quizzes + mistakes work and the profile picture work.
- `feature/real-notifications` = `6f2a0a1`. It holds the push notification work. **Not merged.**
- `chore/daily-reminders-workflow` = `43f2e72` (PR #2). Daily reminder workflow. **Not merged.**
- `chore/eas-config` = `d8504b0` (PR #3). Build profiles and dev client. **Not merged.**
- `docs/deployment-and-todo`: this file plus `DEPLOYMENT.md`. **Not merged.**

Goal: finish the parts that show "Not ready yet", and finish the steps that need an account, a server or a phone.

---

## P0 — Do first (students will hit these)

### 1. Real voice in the Voice Tutor
- Today: the voice, speed, mute, and camera buttons show "Not ready yet". The tutor chat is text only.
- Add: microphone recording (`expo-audio` is already in the app), speech-to-text, and voice playback.
- Students can talk to the AI Tutor with their voice. This is the biggest missing feature.

### 2. Move student data from the phone to the server
- Today, these stay only on one device:
  - Notes (`notes_<user_id>`)
  - Glossary terms the student adds (`glossary_<user_id>`)
  - Learned words, custom categories, collections
  - Study groups the student creates
  - Planner blocks (`planner_sessions_<user_id>`)
  - Study goals (`study_goals_<user_id>`)
  - Saved lessons (`saved_lessons_<user_id>`)
  - Recent searches (`search_recent_<user_id>`)
  - Appearance choices (theme, large font, reduced motion)
- Problem: a student changes phone, loses the phone, or reinstalls the app → all of this is lost.
- Add server tables + endpoints for: notes, glossary terms, saved lessons, planner, goals. Move the data there. Keep the phone copy as a cache only.

### 3. Learn from mistakes + timed quizzes (Practice page)
- DONE and merged into `main` (`9f8c961`): the two cards on Practice open real screens.
  - Timed quiz: the server sets the deadline (`POST /api/quizzes/{id}/start`). The app shows a countdown and submits at zero. A late submit is saved as timed out with 0 points.
  - Every answer is saved in `quiz_attempts` (`answers`, `mode`, `timed_out`).
  - Wrong answers become `mistakes` rows: `new` → `needs_practice` → `mastered`.
  - New screen `/mistakes` with filters, the reason for each answer, and a retry button.
  - Backend tests: `backend/tests/test_timed_quiz_mistakes.py` and `backend/tests/test_quiz_races_and_recovery.py`.
  - Safety checks: a student cannot submit another student's session (404). Four fast submits of one session give one attempt and one mistake. A refresh gets the same session and the time left on the server.
- Known limits (not fixed yet):
  - A refresh keeps the countdown but clears the answers picked so far. The quiz answer sheet is not saved on the server.
  - A timed quiz always opens the first quiz. There is no subject or quiz picker.

### 4. Profile picture
- DONE and merged into `main` (`7eb2981`), checked in the web preview: the student picks a photo, it saves on the server, and it shows on Home, Library, Tutor, Profile and My Account.
  - Backend: `POST /api/users/me/avatar` (multipart, JPEG/PNG/WebP, 2 MB limit, bytes checked, not the file name), `DELETE /api/users/me/avatar`, and `GET /api/avatars/{id}`. The bytes live in `user_avatars`, so a new phone still shows the photo. One picture per student. The URL has a random id.
  - Frontend: `expo-image-picker` opens the phone gallery. `src/components/Avatar.tsx` shows the photo on every screen.
  - Tests: `backend/tests/test_profile_picture.py` (6 tests, header and 404 checks included).
- Still missing: no separate crop screen, and the app does not shrink very large photos before upload.
- Follow-up checklist (needs a real phone):
  - [ ] Test gallery permissions and uploads on a real Android phone and a real iPhone.
  - [ ] Check the Arabic RTL layout on the photo screens.
  - [ ] Check the photo shows after signing in on another device.

### 5. Real notifications for students
- BUILT on `feature/real-notifications` (`b85d00e`, fixes in `6f2a0a1`). **Not merged.** Tests pass. No phone has received a push yet.
  - Devices: `POST /api/users/me/push-token` saves one device with the student's timezone (default `Asia/Amman`). A student can have many devices. A device has one owner: a new sign-in moves it. `DELETE /api/users/me/push-token` removes one device on sign-out and leaves the others alone.
  - Delivery: batches of 100. A dead token (`DeviceNotRegistered`) is deleted. A failure is logged with the token id and user id, never the token. `notif_email` is separate and never blocks push.
  - Preferences: lesson → `notif_learning`, quiz/assignment → `notif_assignments`, material → `notif_materials`, tutor → `notif_tutor`, streak → `notif_streak`, broadcast → `notif_announcements`.
  - Daily reminder: `POST /api/admin/notifications/run-reminders` with header `X-Cron-Secret` (server env `CRON_SECRET`). One reminder per student per local day, even if cron runs twice (unique `reminder_log`). "Studied today" means a finished lesson, a quiz attempt or a pronunciation attempt since local midnight — opening the app does not count.
  - Duplicate send: each notification row is claimed before the send, so a retry sends nothing.
  - App: `expo-notifications` asks for permission after sign-in, saves the token, refreshes it when Expo changes it, and opens `data.route` on a tap. The in-app center is unchanged.
  - Tests: `backend/tests/test_push_notifications.py` (15 tests, fake Expo server, no Expo account). Full backend suite: 37 passed. `tsc --noEmit`: 0 errors. This was checked on 13 Dec after the fixes.
- Blocked on you, before merge:
  - [ ] Create the EAS project (`npx eas-cli login`, then `npx eas-cli init`) and add the real `extra.eas.projectId` to `frontend/app.json`. Without it the app cannot get a push token.
  - [ ] Build a development client: `npx eas-cli build --profile development --platform android`.
  - [ ] Test on a real Android phone: permission prompt, token saved, push arrives, tap opens the right screen, sign-out stops push, a second device still gets push.
  - [ ] Do the same on a real iPhone.
  - [ ] Set `CRON_SECRET` and `API_BASE_URL` as GitHub secrets and let the workflow run once (PR #2, `DEPLOYMENT.md`).
- Still missing after merge:
  - No student-facing screen for the reminder time or the timezone. The phone sends its own timezone.
  - Email is still not sent. The app has no email sending.
  - Only broadcasts and streak reminders send a push. Lesson and quiz pushes have a route and a switch, but no code creates such notifications yet.
  - The reminder run reads students one by one. At thousands of students it can pass the 5 minute job timeout.

### 6. Server deployment
- Not done. There is no production server.
- Needed: MongoDB with a password and TLS, `JWT_SECRET`, `EMERGENT_LLM_KEY`, `CRON_SECRET`, HTTPS, and `EXPO_PUBLIC_BACKEND_URL` in the app build. Full list and checks: `DEPLOYMENT.md`.
- Known risk: `CORSMiddleware` is imported in `backend/server.py` but never added. Web and API must share one origin until this is fixed.

---

## P1 — Finish "Not ready yet" buttons

These are still on `main` today: `security.tsx`, `course.tsx`, `voice-tutor.tsx`, `help.tsx`, `account.tsx`, `(tabs)/tutor.tsx`, `personal-details.tsx` (18 buttons call `t("not_ready")`).

### 7. Tutor page tools
- Today: 4 tutor tools show "Not ready yet" (camera/photo question, saved lessons tool, and 2 more in `tutor.tsx`).
- Add: photo question — the student takes a photo of a question, the app reads the text, the tutor answers. Needs a camera package plus OCR or vision AI.
- Link the tools that already exist (saved lessons → Library Saved tab).

### 8. Personal Details page
- Today: "Upload book", "Create course", and the calculator switch show "Not ready yet".
- Decide: build or remove. A book upload needs a file picker, a server upload and a lesson from the file. A calculator can work offline. If these are not built this week, take the buttons off the page.

### 9. Course page bookmark
- Today: the bookmark button shows "Not ready yet".
- Fix: save the course subject like Saved Lessons, and show the saved state.

### 10. Help Center
- Today: "Contact support" shows "Not ready yet". Two troubleshooting rows (Sync, Voice) also show it.
- Add: a real support form that saves the message on the server, or a real `mailto:` link. Students must have a way to ask for help.

### 11. Google accounts in Security
- Today: a Google student taps "Change password" or "Delete account" and gets "Not ready yet".
- Fix: show a clear text: "You sign in with Google. Manage your password in your Google account." and link to Google account help.

---

## P1 — Make the core study loop stronger

### 12. Flashcards with memory
- Today: rating a card only moves to the next card. Nothing is saved.
- Add: save the rating on the server. Show "due today" cards first.

### 13. Study Planner reminders
- Today: planner blocks save only on the device (see item 2). No reminder sounds.
- Add: a reminder 5 minutes before each block. The push transport exists on the feature branch, but the block data must move to the server first.

### 14. Streak and points honesty
- Today: "7-Day Streak" and "30-Day Mastery" badges never unlock. The streak counts days with any study.
- Add: real streak rules on the server (one study day = one lesson, quiz, or flashcard set finished). Show the student how many days are left for the next badge.

### 15. Search recent words — save on Enter too
- Today: in the web preview, Enter does not save the word. A tap on a result does.
- Fix/test on a real phone. If Enter fails there too, save the word on submit and when the box loses focus.

---

## P2 — Good to have

### 16. Community and Study Groups go real
- Today: Community cards are lessons (no student posts). Study Groups: Join is a local switch, member count is 1.
- Later: real posts, real members, group chat.

### 17. Glossary PDF export
- Today: the download is a text file with a "PDF ready" label (web only).
- Fix: make a real PDF file, or change the label to "Text list".

### 18. Copy preferences on phones
- Today: "Copy preferences" works on web. On a phone it shows a message only.
- Add: `expo-clipboard`, then copy on phone too.

### 19. More lessons and quizzes
- Today: 7 lessons, 4 quizzes. Students will finish them fast.
- Add content per subject: more lessons, more questions, Arabic lessons especially.

### 20. App store basics (before release)
- [ ] Real app icon and splash screen (today: default images).
- [ ] App name, bundle id, and privacy policy page (needed for Google Play / App Store).
- [ ] Test on a real Android phone and a real iPhone: sign-in, tutor, voice, dark mode, Arabic RTL.
- [ ] Confirm the small icons on a phone. In the web preview they show as empty boxes (preview problem).

---

## Suggested order

1. EAS project + development build + phone test of push (item 5). This closes the last gap in P0 #5.
2. Merge `feature/real-notifications`, then run the workflow once (item 5, `DEPLOYMENT.md`).
3. Item 2, part 1 (notes + saved lessons to the server). This protects student data.
4. Item 1 (real voice). This is the biggest missing feature.
5. Items 7–11. Clear every "Not ready yet" button.

Rule for the day: a button must never show "Not ready yet" to a student. Build it, link it to a real page, or take it off the screen.
