# EduSmart AI

All-in-one intelligent education platform built with **React**, **TypeScript**, **Tailwind CSS**, **Express**, **Firebase Authentication & Firestore**, **Recharts**, **Monaco Editor**, and the **Google Gemini API** (server-side).

## Modules Included

1. **Dashboard** — Daily study goal, timetable, upcoming tasks, recent activity, data-driven recommendations, streak, quiz average, and earned badges.
2. **AI Personal Tutor** — Multilingual, education-level aware Gemini tutoring with step-by-step, simple, worked-example, and practice formats plus saved Firestore history.
3. **Smart Notes AI** — Real PDF text extraction (`pdf-parse`) and text paste input generating grounded chapter summaries, revision notes, flashcards, key definitions, and exam questions. Rejects unreadable or image-only PDFs rather than fabricating summaries.
4. **Exam Preparation** — Subject/topic MCQ generation, Practice and Timed Mock Exam modes, grading, explanations, history, and Recharts subject breakdown.
5. **Coding Academy** — Monaco Editor workspace across C, C++, Java, Python, JavaScript, HTML, CSS, and SQL with tutorials, challenges, static sandboxed HTML/CSS preview, and AI code review (never executes untrusted student code on the server).
6. **Study Planner** — Weekly strip, reminders, task CRUD, deadlines, priority levels, and completion tracking.
7. **Career Guidance AI** — Educational roadmaps, skill gap analysis, resume guidance, and interview preparation saved to Firestore.
8. **Study Community** — Public/private subject groups, discussions, resource links, atomic likes, comments, and moderation reports.
9. **Virtual Classroom** — Legitimate open educational courses (MIT OpenCourseWare, Khan Academy, OpenStax, MDN, PostgreSQL Docs) plus custom admin-published courses with tracked enrollment progress.
10. **Virtual Labs** — Interactive simulations for Physics (projectile motion), Chemistry (pH titration), Mathematics (trigonometric waves), Electronics (series/parallel Ohm's Law), and CS (sorting visualizer).
11. **Language Learning** — Grammar, vocabulary, sentence formation, reading comprehension, and writing feedback with multilingual support notes.
12. **Student Analytics** — Live Recharts charts derived from real Firestore records.
13. **Gamification & Achievements** — Points, streaks, criteria-backed badges, and live community leaderboard.
14. **Admin Console** — Role-based access control for managing users, subjects, custom courses, and moderation reports.

## Architecture & Security

- **Authentication**: Firebase Google Sign-In (`signInWithPopup`) with ID tokens verified server-side via `firebase-admin/auth` (`verifyIdToken`) on every `/api/*` AI endpoint.
- **Database**: Firebase Firestore (`firebase-applet-config.json`), schema documented in `firebase-blueprint.json`, hardened access rules in `firestore.rules`.
- **AI Integration**: All Gemini API calls run exclusively on the Express backend (`server.ts`) via `@google/genai` Interactions API using `process.env.GEMINI_API_KEY`.
- **Note on Database Backend**: Because the project reached its Cloud SQL Developer Edition instance quota (maximum 2 apps per project), EduSmart AI uses Firebase Firestore and Firebase Authentication instead of Supabase PostgreSQL.

## Environment Variables

Configure in `.env` (or Settings > Secrets):

```env
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
APP_URL="YOUR_APP_URL"
```

## Scripts

- `npm run dev` — Starts the Express + Vite development server on port 3000.
- `npm run build` — Compiles the frontend bundle into `dist/`.
- `npm run lint` — Runs TypeScript type-checking (`tsc --noEmit`).
- `npm start` — Runs the Express production server via `tsx server.ts`.
