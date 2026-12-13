# CareQueue Legacy Project Audit & Migration Plan

**Audit Date:** December 3, 2026  
**Target Presentation Date:** December 11, 2026 (8 days remaining)  
**Audited Source (Read-Only):** `legacy-php/CareQueue/`  
**Target Architecture:** React + Vite + TypeScript + Supabase (Auth & PostgreSQL with RLS)

---

## 1. Executive Summary

A complete read-only inspection of all 26 code/text files and 2 image assets inside `legacy-php/CareQueue/` reveals that the legacy project is a **partially migrated frontend prototype**. Originally built as a static HTML + `localStorage` demo (as confirmed by `README.txt`), it was later retrofitted with basic PHP + MySQL (`mysqli`) authentication and partial Administrator user management.

However, **none of the core clinic workflows** (appointments, queue generation/monitoring, walk-ins, services, schedules, doctor assignment, consultations, or reports) are connected to a database. Furthermore, legacy `localStorage` JavaScript scripts remain attached to PHP pages, causing **active runtime conflicts** that break Doctor login, Admin user creation, profile editing, and logout across multiple portals.

---

## 2. File & Architecture Inventory (Verified)

| Path | Role / Purpose | Backend / DB Connected? |
| :--- | :--- | :--- |
| `config/database.php` | Local MySQL (`mysqli`, `utf8mb4`) connection setup | Yes (DB connector only; no `.sql` schema file exists in repo) |
| `index.php` | Unified login page for all 4 roles | Yes (`users` table query + `password_verify` + PHP session) |
| `register.php` | Public Patient self-registration | Yes (`users` table insert, CSRF token, `password_hash`) |
| `logout.php` | Destroys PHP session and redirects to `index.php` | Yes (only linked by `admin-dashboard.php`) |
| `create_first_admin.php` | One-time bootstrap script for first Administrator | Yes (`users` table insert if no Admin exists) |
| `pages/patient-dashboard.php` | Patient portal UI | Session guard + name display only; all data/forms are static/demo |
| `pages/staff-dashboard.html` | Clinic Staff portal UI | **No** (plain `.html` file; zero server-side auth) |
| `pages/doctor-dashboard.php` | Doctor portal UI | Session + active-status DB check only; JS immediately redirects out |
| `pages/admin-dashboard.php` | Administrator portal UI | Partial (user list & count from DB; services/schedules/reports hardcoded) |
| `pages/create-user.php` | Admin endpoint to create Doctor / Clinic Staff | Yes (DB insert), **but bypassed** by `admin-dashboard.js` |
| `pages/update-user-status.php` | Admin endpoint to activate/deactivate users | Yes (CSRF + DB update; protects self and Admin accounts) |
| `script.js` | Legacy `localStorage` login handler | Dead/disabled (`<!script>` malformed tag in `index.php`) |
| `register.js` | Legacy `localStorage` registration handler | Unused (not loaded by `register.php`) |
| `pages/dashboard.js` | Patient profile (`localStorage`), booking alert, logout | Frontend-only / conflicts with PHP session |
| `pages/staff-dashboard.js` | Staff profile (`localStorage`), DOM-only appointment/queue/walk-in demo | Frontend-only |
| `pages/doctor-dashboard.js` | Doctor profile (`localStorage`), DOM-only consultation status demo | Frontend-only / breaks PHP Doctor login |
| `pages/admin-dashboard.js` | Legacy `localStorage` user/service/schedule DOM handlers | Frontend-only / hijacks `create-user.php` form |
| `style.css`, `register.css`, `pages/*.css` | Complete maroon-and-white responsive UI styling | Static CSS |
| `assets/image/clinic-background.jpg`, `puericulture-logo.jpg` | Clinic branding images | Unused in current markup |
| `README.txt` | Notes that the starter is a frontend prototype | Documentation |

**Verified Inferred Legacy Database Schema:** Only one table (`users`) is referenced anywhere in PHP:
- `users(user_id, fullname, username, email, password, role, status, created_at)`
- No SQL migration or dump file exists in `legacy-php/CareQueue/`.

---

## 3. Functional Audit by Module

### 3.1 Patient Registration & Login
- **Verified Working (Backend):**
  - `register.php`: Validates CSRF token, required fields, fullname length (<=100), username format/length (3–50, `[a-zA-Z0-9._-]`), email format, password length (>=6) & confirmation, duplicate username/email check, `password_hash(..., PASSWORD_DEFAULT)`, inserts with `role = 'Patient'` and `status = 'Active'`.
  - `index.php`: Authenticates by `email` + `role` + `status = 'Active'` + `password_verify()`, calls `session_regenerate_id(true)`, and redirects by role.
- **Defects / Incomplete:**
  - `register.php` enables `ini_set('display_errors', 1)` in source.
  - `index.php` has no CSRF protection, no rate limiting, a non-functional "Remember me" checkbox, a dead "Forgot password?" link, a mismatched closing tag (`</section>` closing `<div class="form-section">`), and a malformed `<!script src="script.js"></script>` tag.
  - `patient-dashboard.php` logout button triggers `dashboard.js`, which clears `localStorage` and redirects to `../index.html` (404) without calling `logout.php`.

### 3.2 Staff Login & Dashboard
- **Verified:** `index.php` authenticates `Clinic Staff` against `users` and redirects to `pages/staff-dashboard.html`.
- **Critical Defects:**
  - `staff-dashboard.html` is a static HTML file with **no PHP session or role check**—anyone can access it directly by URL.
  - All stats, appointments, queue items, walk-ins, and profile data are hardcoded or stored in `localStorage`.
  - Logout redirects to `../index.html` (404) and leaves the PHP session active.

### 3.3 Doctor Login & Dashboard
- **Verified (Backend):** `doctor-dashboard.php` checks PHP session, `role === 'Doctor'`, and re-verifies `status === 'Active'` in MySQL.
- **Critical Defects:**
  - `doctor-dashboard.js` immediately runs `displayDoctorProfile()` on load, checks `localStorage.getItem("careQueueCurrentUser")`, fails because PHP login never writes `localStorage`, alerts `"Doctor account information not found"`, and redirects to `../index.html` (404). **A real Doctor cannot use the dashboard.**
  - Assigned patients table and consultation status form are hardcoded DOM-only demos; nothing persists.
  - Logout redirects to `../index.html` (404) without destroying the PHP session.

### 3.4 Administrator Dashboard
- **Verified Working (Backend):**
  - `admin-dashboard.php` enforces Administrator session, queries total user count and all users from `users`, and generates a CSRF token.
  - `update-user-status.php` validates CSRF token, prevents self-deactivation and Administrator deactivation, and updates `users.status` (`Active`/`Inactive`) in MySQL.
  - Sign Out properly links to `../logout.php`.
- **Critical Defects:**
  - `create-user.php` is a real PHP endpoint (though missing CSRF protection and email normalization), **but `admin-dashboard.js` intercepts `#userForm` with `event.preventDefault()`** and writes plaintext credentials to `localStorage` instead of submitting to PHP.
  - Missing `</div></section>` after `#userForm` in `admin-dashboard.php`, causing `#services` to be nested inside `#users`.
  - In `admin-dashboard.js`, table action delegation checks `table.id === "serviceTable"` / `"scheduleTable"`, but those IDs are on `<tbody>`, not `<table>`—so Disable/Enable Service and Remove Schedule buttons do nothing.
  - No role editing, password reset, or user detail editing exists.

### 3.5 Appointment Management
- **Status:** **Frontend-only demo / Incomplete.**
- Patient booking form (`dashboard.js`) prevents past dates, then displays an alert stating it is a demo and does not save.
- Patient appointment list is hardcoded (2 static items); **no cancellation feature exists**.
- Staff appointment table (`staff-dashboard.js`) has 3 hardcoded rows and a DOM-only "Complete" button; **no confirm, reschedule, cancel, or doctor-assignment controls exist**.

### 3.6 Queue Management
- **Status:** **Frontend-only demo.**
- Patient queue card is hardcoded (`A-025`, `05` ahead, `Waiting`).
- Staff queue panel (`staff-dashboard.js`) has 3 hardcoded rows (`A-024` to `A-026`) and a DOM-only "Call Next Patient" button.
- No database-backed queue number generator, no daily reset logic, no real-time sync between Patient, Staff, and Doctor views, and no skip/no-show handling.

### 3.7 Walk-in Registration
- **Status:** **Frontend-only demo.**
- Staff walk-in form (`staff-dashboard.js`) appends a row to the DOM queue table starting at hardcoded `A-027` and increments DOM counters. Data disappears on refresh and is never linked to a patient record or doctor.

### 3.8 Clinic Services & Schedules
- **Status:** **Frontend-only demo / Incomplete.**
- Patient dashboard shows 3 hardcoded service cards and does **not** display clinic schedules at all.
- Admin dashboard has hardcoded services and schedules tables; form submissions only manipulate the DOM and alert `(demo only)`. Changes do not propagate to Patient or Staff booking dropdowns.

### 3.9 Doctor Assignment
- **Status:** **Completely Missing.**
- No UI, workflow, or data model exists anywhere in Staff or Admin dashboards to assign an appointment or walk-in queue entry to a specific Doctor. Doctor dashboard simply hardcodes 4 sample patients.

### 3.10 Consultation Status
- **Status:** **Frontend-only demo.**
- Doctor dashboard allows selecting a hardcoded patient and changing status to `In Progress` or `Completed` in the DOM only. Does not update queue status, appointment status, or consultation timestamps/notes in any backend.

### 3.11 Reports
- **Status:** **Incomplete / Mostly Hardcoded.**
- Admin reports section shows 3 summary cards (`Total Registered Users`, `Available Services`, `Scheduled Appointments`) and a `window.print()` button. Only `Total Registered Users` reflects real DB rows (via DOM count); services and appointments are hardcoded (`3` and `12`). No date filtering, daily queue/consultation metrics, or CSV/print-ready operational breakdown.

---

## 4. Feature Classification Summary

| Classification | Features |
| :--- | :--- |
| **Genuinely Connected to Backend/DB** | Patient registration (`register.php`), 4-role login (`index.php`), Admin user listing & status toggle (`admin-dashboard.php`, `update-user-status.php`), Admin logout (`logout.php`), first-admin bootstrap (`create_first_admin.php`), Doctor session/active check (`doctor-dashboard.php`) |
| **Backend Exists but Broken/Bypassed by JS** | Admin user creation (`create-user.php` hijacked by `admin-dashboard.js`), Doctor dashboard access (`doctor-dashboard.js` kicks out PHP-authenticated doctors) |
| **Frontend-Only Demonstrations** | Patient appointment booking, Patient queue status, Patient services list, Staff appointment completion, Staff queue calling, Staff walk-in registration, Doctor assigned patients & consultation updates, Admin service & schedule forms, Profile editing (`localStorage` with plaintext passwords) |
| **Completely Missing** | Appointment cancellation, Patient schedule viewing, Doctor assignment workflow, Real-time/persistent queue number generation, Database tables for all clinic entities, Staff server-side auth, Working logout for Patient/Staff/Doctor, Password reset, Real reports |

---

## 5. Gap Analysis Against Project Objectives

| Required Project Objective | Legacy Status | Gap to Close in New React + Supabase App |
| :--- | :--- | :--- |
| 1. Patient registration and secure login | Partial (PHP/MySQL works; weak login security) | Rebuild with Supabase Auth + `profiles` table + strict input validation + clean role-based routing |
| 2. Viewing services and schedules | Partial (hardcoded services; no schedules on patient view) | Create `services` & `clinic_schedules` tables; render live active services and operating hours to patients |
| 3. Appointment booking and cancellation | Demo booking only; cancellation missing | Create `appointments` table; full booking with service/date/time validation + patient/staff cancellation |
| 4. Queue-number generation and monitoring | Hardcoded DOM demo | Create `queue_entries` table with atomic daily queue numbering (e.g., `A-001`) + Supabase Realtime monitoring |
| 5. Staff appointment and queue management | Unauthenticated `.html` + DOM demo | Protected Staff route; confirm/cancel/check-in appointments, call next / complete / mark no-show in queue |
| 6. Walk-in patient registration | DOM demo only | Staff form creating walk-in record + immediate queue ticket + optional doctor assignment in Supabase |
| 7. Doctor-assigned patient management | Missing assignment; broken Doctor login | Add `doctor_id` assignment on appointments/queue entries; Doctor dashboard queries only assigned records |
| 8. Consultation-status updates | DOM demo only | Persist `waiting` → `in_progress` → `completed` (+ optional notes/timestamps) syncing with queue & appointments |
| 9. Administrator user and role management | Partial (list & status work; create hijacked; no role edit) | Full Admin user list, create Doctor/Staff/Admin accounts (via secure Edge Function or admin flow), edit role, toggle active/inactive |
| 10. Service and schedule management | DOM demo (and broken table actions) | Full CRUD for `services` (create/edit/enable/disable) and `clinic_schedules` (add/edit/remove operating hours) |
| 11. Basic reports | Hardcoded cards + `window.print()` | Live SQL/RPC aggregations (appointments by status/service, daily queue volume, consultations completed, user counts) + print/export |
| 12. Auth, authorization, validation & data protection | Partial; major gaps (unprotected staff page, plaintext `localStorage`, missing CSRF on create-user) | Supabase Auth JWTs, PostgreSQL Row Level Security (RLS) per role, Zod/form validation, zero plaintext password storage, protected routes |

---

## 6. UI Design, Assets & Layout Audit

### 6.1 Visual Identity to Retain
- **Brand Palette (Maroon & Warm Neutral):**
  - Primary Maroon: `#ac1010` (used on login split panel, sidebar brand icon, welcome banner, active nav accents, queue numbers, primary buttons)
  - Dark Maroon Hover: `#600000` (note: `style.css` accidentally set `--dark-maroon` to `#ac1010`; `dashboard.css` has `#600000`)
  - Soft Maroon Tint: `#f8eeee` (nav active background, queue highlight box, profile card, secondary action buttons)
  - Page Background: `#f8f5f5`, Card Surface: `#ffffff`, Border: `#eadfdf` / `#e8dddd`
  - Text: `#292323`, Muted Text: `#817777`
  - Semantic Status Pills: Confirmed/Active (`#e8f6ed` / `#24804b`), Waiting (`#fff4dc` / `#b47b13`), Serving (`#e8f2ff` / `#2563a6`), Inactive/Cancelled (`#fceaea` / `#ac1010`), Completed (`#eeeeee` / `#666666`)
- **Typography:** `Inter` (`400–800`) — clean and legible, though several legacy labels/table cells drop to `9px–11px`, which should be bumped to `12px–14px` for accessibility.
- **Layout Patterns:**
  - Split-screen Login card (brand panel left, form right) and centered Registration card.
  - Consistent Role Dashboard Shell: fixed `255px` left sidebar (collapsible drawer on mobile `<760px`), sticky topbar with page heading + clickable user avatar, maroon welcome hero banner, 3-column KPI stat cards, bordered white content panels, and print-friendly `@media print` rules for reports.

### 6.2 Reusable Assets (Verified)
- `legacy-php/CareQueue/assets/image/puericulture-logo.jpg` — can be copied into `app/public/` or `app/src/assets/` to replace the generic `+` box if the client wants the clinic seal displayed.
- `legacy-php/CareQueue/assets/image/clinic-background.jpg` — can be used as a subtle tinted overlay on the login brand panel.

### 6.3 UI Improvements Needed in React
- **Real Multi-View Routing:** Legacy dashboards stack every section on one long scrolling page with `#anchor` links. In React, use route-based views (or clean tabbed sub-routes under each role layout) so each module has focus and clean state.
- **Replace `alert()` / `confirm()`:** Replace browser popups with inline validation messages, toast notifications, and confirmation modals.
- **Consistent Iconography:** Replace raw Unicode glyphs (`▦`, `▣`, `◷`, `♙`) with a clean SVG icon library (e.g., `lucide-react`).
- **Typography & Contrast:** Increase body/table text from `10px–11px` to `13px–14px` and standardize form input heights and button styles across all roles.
- **Remove Redundant Role Selector on Login:** With Supabase Auth, users sign in with email + password and are automatically routed based on their verified `profiles.role` (eliminating role-mismatch login friction while preserving strict server-side authorization).

---

## 7. Practical Migration Plan (React + Vite + TypeScript + Supabase)

### 7.1 Target Supabase PostgreSQL Schema
1. **`profiles`** (1:1 with `auth.users`): `id (uuid PK, FK auth.users)`, `full_name`, `username (unique)`, `email`, `role ('patient' | 'staff' | 'doctor' | 'admin')`, `status ('active' | 'inactive')`, `created_at`, `updated_at`.
2. **`services`**: `id (uuid PK)`, `name (unique)`, `description`, `duration_minutes`, `is_active (boolean)`, `created_at`.
3. **`clinic_schedules`**: `id (uuid PK)`, `day_of_week (0–6 / Mon–Sun, unique)`, `opening_time (time)`, `closing_time (time)`, `is_open (boolean)`, `updated_at`.
4. **`appointments`**: `id (uuid PK)`, `patient_id (FK profiles)`, `service_id (FK services)`, `doctor_id (FK profiles, nullable)`, `appointment_date (date)`, `appointment_time (time)`, `status ('pending' | 'confirmed' | 'checked_in' | 'in_progress' | 'completed' | 'cancelled')`, `notes`, `cancelled_reason`, `created_at`, `updated_at`.
5. **`queue_entries`**: `id (uuid PK)`, `queue_date (date)`, `queue_number (text, e.g. 'A-001')`, `queue_seq (int)`, `appointment_id (FK appointments, nullable)`, `patient_id (FK profiles, nullable)`, `walkin_patient_name (text, nullable)`, `service_id (FK services)`, `doctor_id (FK profiles, nullable)`, `entry_type ('appointment' | 'walk_in')`, `status ('waiting' | 'serving' | 'in_progress' | 'completed' | 'skipped' | 'cancelled')`, `consultation_notes (text)`, `called_at`, `completed_at`, `created_at`.
   - *Unique constraint:* `(queue_date, queue_seq)` with a PostgreSQL RPC function `generate_queue_entry(...)` for race-free daily sequential queue numbers.

### 7.2 Security & RLS Strategy
- Enable **Row Level Security (RLS)** on every table.
- Helper SQL function `get_my_role()` reading `profiles.role` for `auth.uid()` (only when `status = 'active'`).
- **Patient:** Read active `services` & `clinic_schedules`; CRUD own `appointments` (cancel own pending/confirmed only); read own `queue_entries` + anonymized live "currently serving" number; update own profile name/username (never role/status).
- **Clinic Staff:** Read/update all `appointments` and `queue_entries`, create walk-ins, assign doctors, read `services`, `clinic_schedules`, and active doctors/patients list.
- **Doctor:** Read `appointments` and `queue_entries` assigned to `doctor_id = auth.uid()`; update consultation status (`in_progress` / `completed`) and consultation notes.
- **Administrator:** Full management of `profiles` (role/status), `services`, `clinic_schedules`, and read access to all tables for reports. Account creation for Staff/Doctor/Admin handled via a Supabase Edge Function using the service role key (never exposing service keys in the frontend).

### 7.3 8-Day Delivery Roadmap (Dec 3 → Dec 11 Presentation)

| Milestone | Target Window | Scope & Deliverables |
| :--- | :--- | :--- |
| **M1: Foundation, Design System & Supabase Setup** | Dec 3–4 | Install core packages (`react-router-dom`, `@supabase/supabase-js`, `lucide-react`, `zod`), configure `.env` template, implement Maroon design tokens & shared dashboard shell, create Supabase SQL schema + RLS policies + seed data. |
| **M2: Auth, Profiles & Role-Based Routing** | Dec 4–5 | Login, Patient Registration, AuthContext, ProtectedRoute per role, active-status enforcement, Profile view/edit, and working Sign Out. |
| **M3: Admin Services, Schedules & User Management** | Dec 5–6 | Admin CRUD for `services` and `clinic_schedules`; Admin user list, role updates, activate/deactivate, and Staff/Doctor account creation. |
| **M4: Patient Booking, Cancellation & Services/Schedules** | Dec 6–7 | Live services & clinic schedules view, appointment booking with validation against open schedules, appointment history, and cancellation. |
| **M5: Staff Queue, Walk-ins & Doctor Assignment** | Dec 7–8 | Staff appointment confirmation/check-in, atomic queue-number generation, walk-in registration, doctor assignment dropdown, "Call Next" / complete / skip queue controls, and Realtime patient queue monitor. |
| **M6: Doctor Portal & Admin Reports** | Dec 9 | Doctor assigned-patient queue/list, consultation status updates (`In Progress` → `Completed`) with notes; Admin live reports dashboard (date range, status/service breakdown, print-ready view). |
| **M7: End-to-End QA, Security Check & Demo Prep** | Dec 10–11 | Test all 4 roles end-to-end, verify RLS isolation, seed clean presentation demo accounts/data, run production build, and rehearse December 11 demo flow. |

---

## 8. Assumptions & Open Questions to Confirm
1. **Verified vs. Assumed:** Everything in Sections 2–4 and 6 is directly verified from reading `legacy-php/CareQueue/` source files. The target Supabase schema (Section 7.1) and 8-day schedule (Section 7.3) are proposed engineering designs.
2. **Branding Assets:** Confirm whether the clinic logo (`puericulture-logo.jpg`) and background (`clinic-background.jpg`) should be integrated into the new React UI or kept minimal.
3. **Supabase Project Access:** Confirm whether a Supabase project is already provisioned (URL + anon key) and whether we can deploy a Supabase Edge Function for Admin user creation.
