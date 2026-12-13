# StudentHub — To-Do List for Tomorrow

App today: every design page is in the app, in light and dark mode. Most features work with real data. All work is saved in GitHub (commit `21be8f5`, branch `main`).

Goal for tomorrow: finish the parts that show "Not ready yet", and fix the parts that are not good for real students yet.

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
- DONE (13 Dec, verified): the two cards on Practice now open real screens.
  - Timed quiz: the server sets the deadline (`POST /api/quizzes/{id}/start`). The app shows a countdown and submits at zero. A late submit is saved as timed out with 0 points. `main` is not touched; the work is on branch `feature/timed-quizzes-mistakes`.
  - Every answer is saved in `quiz_attempts` (`answers`, `mode`, `timed_out`).
  - Wrong answers become `mistakes` rows: `new` → `needs_practice` → `mastered`.
  - New screen `/mistakes` with filters, the reason for each answer, and a retry button.
  - Backend tests: `backend/tests/test_timed_quiz_mistakes.py` (12 passed) and `backend/tests/test_quiz_races_and_recovery.py` (4 passed). Full suite: 16 passed.
  - Safety checks (13 Dec): a student cannot submit another student's session (404). Four fast submits of one session give one attempt and one mistake (1 × 200, 3 × 409). A refresh gets the same session and the time left on the server. Reviewing one mistake 3 times keeps one record and sets `review_count` to 3.
- Still missing: a timed quiz always opens the first quiz. Add a quiz picker later if students want another subject. Also, a refresh keeps the countdown but clears the answers picked so far.
  - Note: only these two test files exist in `backend/tests`, so the full suite is 16 tests. Other endpoints have no tests; a manual smoke check of `/api/auth/me`, `/api/lessons`, `/api/quizzes`, `/api/users/me/progress`, `/api/mistakes` and `/api/notifications` returned 200.

### 4. Profile picture
- DONE (13 Dec, checked in the web preview): the student picks a photo, it saves on the server, and it shows on Home, Library, Tutor, Profile and My Account.
  - Backend: `POST /api/users/me/avatar` (multipart, JPEG/PNG/WebP, 2 MB limit, bytes checked, not the file name), `DELETE /api/users/me/avatar`, and `GET /api/avatars/{id}`. The bytes live in the `user_avatars` collection, so a new phone still shows the photo. One picture per student. The URL has a random id, so a new photo is never an old cache. Account deletion removes the photo.
  - Frontend: `expo-image-picker` opens the phone gallery (`allowsEditing`, 1:1, quality 0.6). The upload uses `uploadForm` with the token. `src/components/Avatar.tsx` shows the photo on every screen and the empty circle when there is none. Personal Info has "Change photo" and "Remove photo".
  - Tests: `backend/tests/test_profile_picture.py` (6 passed) — save and show, bad file refused, 2 MB limit, replace deletes the old bytes, remove clears it, sign-in needed. Full backend suite: 22 passed.
  - Preview check: signed in, uploaded a 128×128 PNG, saw it in Personal Info, Profile, Home and Library. "Remove photo" cleared it and showed the toast. A second upload replaced it.
- Still missing: the photo has no separate crop screen and the app does not shrink very large photos on the phone before upload; the 2 MB server limit does the check.
- Follow-up checklist (needs a real phone):
  - [ ] Test gallery permissions and uploads on a real Android phone and a real iPhone.
  - [ ] Check the Arabic RTL layout on the photo screens.
  - [ ] Check the photo shows after signing in on another device.
- Security note: `GET /api/avatars/{id}` sends only the photo bytes. The type comes from the bytes (JPEG, PNG, WebP) and never from the file name. It sends no MongoDB document and no other user data. It adds `X-Content-Type-Options: nosniff`, so the browser cannot treat the bytes as HTML or SVG. A guessed id gives a plain 404.

### 5. Real notifications for students
- DONE (13 Dec, backend tests + web check): the server now sends push notifications through the Expo Push Service.
  - Devices: `POST /api/users/me/push-token` saves one device with the student's timezone (default `Asia/Amman`). A student can have many devices. A device has one owner: a new sign-in moves it. `DELETE /api/users/me/push-token` removes one device on sign-out and leaves the others alone.
  - Delivery: batches of 100. A dead token (`DeviceNotRegistered`) is deleted. A failure is logged with the token id and user id, never the token. `notif_email` is separate and never blocks push.
  - Preferences: lesson → `notif_learning`, quiz/assignment → `notif_assignments`, material → `notif_materials`, tutor → `notif_tutor`, streak → `notif_streak`, broadcast → `notif_announcements`.
  - Daily reminder: `POST /api/admin/notifications/run-reminders` with header `X-Cron-Secret` (server env `CRON_SECRET`). One reminder per student per local day, even if cron runs twice (unique `reminder_log`). "Studied today" means a finished lesson, a quiz attempt or a pronunciation attempt since local midnight — opening the app does not count.
  - Duplicate send: each notification row is claimed before the send, so a retry sends nothing.
  - App: `expo-notifications` asks for permission after sign-in, saves the token, refreshes it when Expo changes it, and opens `data.route` on a tap. The in-app center is unchanged.
  - Tests: `backend/tests/test_push_notifications.py` (12 passed, fake Expo server, no Expo account). Full backend suite: 34 passed. `tsc --noEmit`: 0 errors.
- Still missing: push needs a real phone build (EAS or prebuild). The web preview and Expo Go cannot receive it. Email is still not sent. There is no student-facing screen for the reminder time or timezone; the phone sends its own timezone.
- To send the daily reminder, call the endpoint once a day from outside. Example: `curl -X POST https://<server>/api/admin/notifications/run-reminders -H "X-Cron-Secret: $CRON_SECRET"`. Set `CRON_SECRET` on the server and `EXPO_PUSH_URL` only for tests.

---

## P1 — Finish "Not ready yet" buttons

### 6. Tutor page tools
- Today: 4 of the tutor tools show "Not ready yet" (camera/photo question, saved lessons tool, and 2 more in `tutor.tsx`).
- Add: photo question — the student takes a photo of a question, the app reads the text, the tutor answers. Needs a camera/image package + OCR or vision AI.
- Link the tools that already exist (saved lessons → Library Saved tab).

### 7. Personal Details page
- Today: "Upload book", "Create course", and the calculator switch show "Not ready yet".
- Decide: build or remove. A book upload is real work (file picker + server upload + lesson from file). The calculator can be a simple on-screen tool that works offline. If we do not build them this week, take the buttons off the page.

### 8. Course page bookmark
- Today: the bookmark button shows "Not ready yet".
- Fix: make it save the course subject like Saved Lessons, and show the saved state.

### 9. Help Center
- Today: "Contact support" shows "Not ready yet". Two troubleshooting rows (Sync, Voice) also show it.
- Add: a real support form that saves the message on the server, or a real email link (`mailto:`). Students must have a way to ask for help.

### 10. Google accounts in Security
- Today: a Google student taps "Change password" or "Delete account" and gets a plain message.
- Fix: show a clear text: "You sign in with Google. Manage your password in your Google account." — and link to Google account help.

---

## P1 — Make the core study loop stronger

### 11. Flashcards with memory
- Today: rating a card only moves to the next card. Nothing is saved.
- Add: save the rating on the server. Show "due today" cards first. This makes flashcards a real daily habit.

### 12. Study Planner reminders
- Today: planner blocks save only on the device (see item 2). No reminder sounds.
- Add: a reminder 5 minutes before each block (needs push notifications, item 5).

### 13. Streak and points honesty
- Today: "7-Day Streak" and "30-Day Mastery" badges never unlock. The streak counts days with any study.
- Add: real streak rules on the server (one study day = one lesson, quiz, or flashcard set finished). Show the student how many days are left for the next badge.

### 14. Search recent words — save on Enter too
- Today: in the web preview, Enter does not save the word. A tap on a result does.
- Fix/test on a real phone. If Enter fails there too, save the word on submit + when the box loses focus.

---

## P2 — Good to have

### 15. Community and Study Groups go real
- Today: Community cards are lessons (no student posts). Study Groups: Join is a local switch, member count is 1.
- Later: real posts, real members, group chat. Big work — do after P0/P1.

### 16. Glossary PDF export
- Today: the download is a text file with a "PDF ready" label (web only).
- Fix: make a real PDF file, or change the label to "Text list" so it does not promise PDF.

### 17. Copy preferences on phones
- Today: "Copy preferences" works on web. On a phone it shows a message only (no clipboard package).
- Add: `expo-clipboard`, then copy on phone too.

### 18. More lessons and quizzes
- Today: 7 lessons, 4 quizzes. Students will finish them fast.
- Add content per subject: more lessons, more questions, Arabic lessons especially. Content is the reason students stay.

### 19. App store basics (before release)
- [ ] Real app icon and splash screen (today: default images).
- [ ] App name, bundle id, and privacy policy page (needed for Google Play / App Store).
- [ ] Test on a real Android phone and a real iPhone: sign-in, tutor, voice, dark mode, Arabic RTL.
- [ ] Check the small icons on a phone. In the web preview they show as empty boxes — that is a preview problem, but confirm on the phone.

---

## Suggested order for tomorrow

1. Item 5 fix (Profile switches → server) — small, 30 min.
2. Item 3 (mistakes review + timed quiz) — students feel this fast.
3. Item 2, part 1 (notes + saved lessons to server) — protects student data.
4. Item 1 (real voice) — the wow feature.
5. Item 4 (profile picture) — small and visible.
6. Items 6–10 (clear every "Not ready yet").

Rule for the day: a button must never show "Not ready yet" to a student. Build it, link it to a real page, or take it off the screen.
