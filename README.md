# SkillBridge — Attendance Management System

## Live URLs
- **Frontend:** https://skillbridgedb-frontend.onrender.com
- **Backend:** https://skillbridgedb.onrender.com
- **API Base URL:** https://skillbridgedb.onrender.com/api

---

## Test Accounts

| Role | Email | Password |
|------|-------|----------|
| Student | alladivya32+student@gmail.com | SkillBridge@2026 |
| Trainer | alladivya32+trainer@gmail.com | SkillBridge@2026 |
| Institution | alladivya32+institution@gmail.com | SkillBridge@2026 |
| Programme Manager | alladivya32+pm@gmail.com | SkillBridge@2026 |
| Monitoring Officer | alladivya32+monitor@gmail.com | SkillBridge@2026 |

---

## Setup — Run Locally

### Backend
```bash
cd backend
npm install
# create .env file with your DATABASE_URL
node server.js
```

### Frontend
```bash
cd frontend
npm install
# create .env.local file with your VITE_CLERK_PUBLISHABLE_KEY
npm run dev
```

---

## Schema Decisions

- **users** table stores `clerk_user_id` to link Clerk auth with our database records
- **batch_trainers** and **batch_students** are junction tables to support many-to-many relationships
- **attendance** has a unique constraint on `(session_id, student_id)` to prevent duplicate entries — uses `ON CONFLICT DO UPDATE` so students can update their status
- **invite_code** on batches is a random 8-character uppercase string — reusable so trainer can share with multiple students
- **is_attendance_open** boolean on sessions controls whether students can mark attendance — trainer opens it manually, closing it auto-marks absent for all students who didn't attend

---

## Stack Choices

| Layer | Choice | Reason |
|-------|--------|--------|
| Frontend | React.js + Vite | Fast development, component-based UI |
| Backend | Node.js + Express | Lightweight REST API, easy PostgreSQL integration |
| Database | Neon (PostgreSQL) | Free hosted PostgreSQL, serverless |
| Auth | Clerk | Handles sign up, sign in, sessions out of the box |
| Deployment | Render | Free tier supports both frontend and backend |

---

## What is Fully Working

- All 5 roles can sign up, select role, and log in
- Role-based dashboard routing — each role sees only their permitted views
- Trainer creates batches with auto-generated invite codes
- Students join batches via invite code
- Trainer creates sessions with title, date, start time, end time
- Trainer opens and closes attendance per session
- Students mark attendance only when trainer has opened it
- When trainer closes attendance — system automatically marks absent for all students who did not mark present
- Student dashboard shows overall attendance percentage with warning if below 75%
- Institution views all batches with trainer names and attendance summary per batch
- Programme Manager sees programme-wide stats with drill-down into individual student attendance per batch
- Monitoring Officer has read-only dashboard with clear read-only banner — no create, edit or delete actions anywhere

## What is Partially Done

- No pagination on large data sets
- Batch invite code is reusable — a one-time use invite link would be more secure in production

## What is Skipped

- Real-time attendance updates via WebSockets
- Email notifications when attendance is marked or session is created
- Dark mode

---

## What I'd Do Differently With More Time

I would add real-time attendance tracking using WebSockets so trainers can see students marking attendance live on their dashboard — similar to how Google Forms shows responses in real time. I would also add role verification middleware on every backend route to return proper 403 responses instead of relying only on frontend role-gating.
