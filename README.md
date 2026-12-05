# TecQCertify LMS — Trainer Portal (Next.js 15)

Production-grade enterprise portal for TecQCertify instructors, training coordinators, and administrators.

## Features
- **Trainer Dashboard:** Live analytics, upcoming schedules, cohort summaries.
- **Courses & Curriculum:** Assigned courses, modules, learning documents.
- **Batches & Cohorts:** Student rosters, attendance tracking, session logs.
- **Assessments & Quizzes:** Creation, editing, submission grading, performance analytics.
- **Attendance Management:** Date-based marking, multi-batch support, composite key safety.
- **Calendar & Schedule:** Live class sessions, interactive agenda, meeting links.
- **Reports & Export:** Detailed progress metrics and CSV/Excel exports.

## Tech Stack
- **Framework:** Next.js 15 (App Router)
- **Language:** TypeScript 5.6
- **State Management:** Redux Toolkit
- **Styling:** Tailwind CSS + Radix UI Primitives
- **Icons:** Lucide React
- **HTTP Client:** Axios with JWT & httpOnly cookie auth

## Getting Started
```bash
npm install
npm run dev
```
Runs at `http://localhost:3000`.

## Production Build & Quality Gates
```bash
npm run type-check
npm run lint
npm run build
```
