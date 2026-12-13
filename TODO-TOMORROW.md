# StudentHub — verified to-do list

Checked against the code and GitHub on 13 Dec 2026. A task counts as done only
when the code is on a branch and its tests pass.

## Repository state

- `main` = `7eb2981`. It holds the timed quizzes + mistake review and the
  profile picture work.
- `feature/studenthub-complete-development` (this branch, from `main`): student
  data on the server, real support form, Google account handling, spaced
  flashcards, CORS, and no "Not ready yet" button left. **Not merged.**
- `feature/real-notifications` = `6f2a0a1`. Push notifications and daily
  reminders. **Not merged.** Blocked on an EAS project and a real phone.
- PR #2 `chore/daily-reminders-workflow`, PR #3 `chore/eas-config`,
  PR #4 `docs/deployment-and-todo`: open, not merged.
- PR #1 (profile notification preferences): merged on 13 Dec.

---

## Done on `feature/studenthub-complete-development`

### Student data on the server
Saved lessons, personal glossary terms and flashcard review state now live in
MongoDB, so they follow the student to a new phone.

- Endpoints: `GET/PUT/DELETE /api/me/saved-lessons`,
  `GET/POST/PATCH/DELETE /api/glossary/terms`,
  `GET /api/flashcards/progress`, `POST /api/flashcards/review`.
- Every query filters on the `user_id` from the JWT. A second student gets 404
  or an empty list on another student's data.
- Unique indexes stop duplicate rows: `saved_lessons (user_id, lesson_id)` and
  `flashcard_reviews (user_id, card_id)`.
- Screens: Library → Saved, the course bookmark, the glossary list (personal
  terms) and the flashcards screen read and write the server. The device copy
  is only a cache.
- Account deletion removes saved lessons, glossary terms, flashcard reviews and
  support requests with the account.

### Spaced repetition for flashcards
- SM-2 style schedule on the server: Again = 1 minute, Good = 1 day then
  ×ease, Easy = 4 days then ×ease×1.3. Ease stays between 1.3 and 3.0.
- Stored per card: ease, interval, reps, lapses, review count, last rating, last
  review date and next review date.
- Due cards come first, and the screen shows the next review date after each
  rating.

### Help Center
- A real form (category + message) saves the message with
  `POST /api/support/requests`.
- A student reads only their own messages (`GET /api/support/requests`). An
  admin reads the queue at `GET /api/admin/support/requests`.
- Limit: 5 messages per student per hour. Message length 10–2000 characters.
- The two troubleshooting rows open real guidance text.

### Google accounts in Security
- "Change password" now explains that Google manages the password and opens the
  Google account security page.
- A Google student can delete the account. The Bearer token and the confirmation
  dialog prove the request; there is no password to type.

### CORS
- `CORSMiddleware` is added. `CORS_ORIGINS` holds a comma-separated list of
  allowed web origins. Unset means any origin (the phone app sends no Origin
  header). Set it before a public launch.

### No "Not ready yet" button left
- Tutor tools: My Notes → `/notes`, Saved Lessons → `/library?tab=saved`,
  mic → `/voice-tutor`.
- Personal Details: the shelf buttons open the Library and the Saved tab.
- The attach and photo buttons and the unused calculator switch were taken off
  the screens. The app cannot read a photo of a question yet, and a calculator
  shortcut is not built, so the buttons do not pretend.

### Tests run
- New file `backend/tests/test_student_data_and_support.py`: 7 tests (saved
  lessons, glossary ownership, flashcard scheduling, support privacy, Google
  account deletion, password account deletion).
- Full backend suite: **29 passed**.
- `npx tsc --noEmit`: exit 0.
- Checked in the web preview as a real student: the Help support form sent a
  message (row in `support_requests` with the student's email), one Good rating
  saved a flashcard row due tomorrow and the screen showed "Next review", the
  course bookmark saved both Math lessons, and Library → Saved listed them.
- Not run: any test on a real phone, and the glossary form was not clicked
  through (its endpoints are covered by the backend tests).

---

## Still open

### P0
1. **Real voice in the Voice Tutor.** The screen sends text to the tutor and
   reads the reply as text. There is no speech-to-text or text-to-speech in the
   session. `expo-audio` is installed and the pronunciation screen already uses
   server speech-to-text, so the same service can be reused — but it needs
   `EMERGENT_LLM_KEY` and a real device test.
2. **Data still on the phone only:** notes, learned platform terms, custom
   glossary categories, collections, study groups, planner blocks, study goals,
   recent searches, appearance choices. Add server tables and endpoints next.
3. **Push notifications.** Built on `feature/real-notifications`, not merged.
   Needs an EAS project id and a real Android/iPhone test (see item 5 below).
4. **Server deployment.** No production server. See `DEPLOYMENT.md`.

### Notifications (branch `feature/real-notifications`)
- Devices: `POST/DELETE /api/users/me/push-token`, many devices per student,
  timezone default `Asia/Amman`.
- Daily run: `POST /api/admin/notifications/run-reminders` with `X-Cron-Secret`.
  One reminder per student per local day. "Studied today" means a finished
  lesson, a quiz attempt or a pronunciation attempt.
- Blocked: EAS project + development build + a real phone. GitHub secrets
  `API_BASE_URL` and `CRON_SECRET` are also needed.

### P1
5. **Lesson and quiz pushes.** Only broadcasts and streak reminders send a push.
   No code creates a lesson or quiz notification yet.
6. **Email.** The app sends no email. `notif_email` is stored but unused.
7. **Streak and badge rules.** "7-Day Streak" and "30-Day Mastery" never unlock;
   the streak counts any active day.
8. **Glossary PDF export.** The download is a text file with a "PDF" label.
9. **Copy preferences on phones.** Works on web only; needs `expo-clipboard`.
10. **Photo question for the tutor.** Needs a camera package plus OCR or a
    vision model key.
11. **Admin screen for support requests.** The queue is readable through the
    admin API only.

### P2
12. Community posts and real study groups. Today the cards are lessons and Join
    is a local switch.
13. More lessons and quizzes (today 7 lessons and 4 quizzes).
14. App store basics: real icon and splash, privacy page, real-phone test of
    sign-in, tutor, dark mode and Arabic RTL.

---

## Order of work

1. Merge the pending PRs after review; resolve the `yarn.lock` and TODO
   conflicts on `feature/real-notifications`.
2. EAS project + development build + phone test of push.
3. Notes and planner blocks to the server (the rest of item 2).
4. Real voice (item 1).
5. Streak rules and lesson/quiz pushes.

Rule: a button must never show "Not ready yet". Build it, link it to a real
page, or take it off the screen.
