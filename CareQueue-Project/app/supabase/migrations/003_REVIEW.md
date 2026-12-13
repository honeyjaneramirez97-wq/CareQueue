# CareQueue Milestone 4 Architectural Audit & Migration 003 Review

**Audit Date:** December 5, 2026  
**Target Milestone:** Milestone 4 — Staff Portal & Queue Management  
**Inspected Migrations (Read-Only):** `001_initial_schema.sql`, `002_patient_booking_rules.sql`  
**Proposed Additive Migration (Not Executed):** `app/supabase/migrations/003_staff_queue_operations.sql`

---

## 1. Existing Database & Security Functionality Ready to Use

The already-applied migrations (`001` & `002`) already support most Staff Portal workflows cleanly under strict RLS:

| Staff Workflow | Existing DB Support (`001` & `002`) | Ready? |
| :--- | :--- | :--- |
| **Staff Dashboard Stats & Lists** | `appointments_select_by_role`, `queue_entries_select_by_role`, `profiles_select_own_or_privileged`, `services_select_active_or_staff_admin` allow active `staff`/`admin` to read all appointments, queue entries, patient/doctor profiles, and services. | **Yes** |
| **Daily Queue Summary** | `get_daily_queue_summary(p_queue_date date default null)` returns `(currently_serving, next_in_queue, waiting_count, completed_count)` using `Asia/Manila` today by default. | **Yes** |
| **Confirm / Cancel / Assign Doctor on Appointments** | `appointments_update_by_role` + `guard_appointment_update()` permit `staff`/`admin` to update status (`pending` → `confirmed` or `cancelled`), assign `doctor_id` (validated via `is_active_doctor()`), and auto-populate `cancelled_by` / `cancelled_at` while blocking `patient_id` changes. | **Yes** |
| **Active Doctor Directory** | `list_active_doctors()` returns only `(id, full_name)` of active doctors (`role = 'doctor' and status = 'active'`). | **Yes** |
| **Walk-In Registration & Atomic Queue Numbering** | `generate_queue_entry(p_entry_type => 'walk_in', p_service_id, p_queue_date => null, p_appointment_id => null, p_patient_id => null, p_walkin_patient_name, p_walkin_contact, p_doctor_id)` validates active `staff`/`admin`, active service, optional active doctor, and `Asia/Manila` today, then atomically increments `daily_queue_counters` (`A-001`, `A-002`, ...). | **Yes** |
| **Appointment Check-In to Queue** | `generate_queue_entry(p_entry_type => 'appointment', p_service_id => appt.service_id, p_queue_date => appt.appointment_date, p_appointment_id => appt.id, p_patient_id => appt.patient_id, p_doctor_id => ...)` locks the `confirmed` appointment `FOR UPDATE`, verifies today's clinic date, generates an atomic queue ticket, prevents duplicates via `UNIQUE(appointment_id)`, and transitions `appointments.status = 'checked_in'`. | **Yes** |
| **Doctor Assignment on Queue Entries** | `queue_entries_update_by_role` + `guard_queue_entry_update()` allow `staff`/`admin` to assign `doctor_id` (validated via `is_active_doctor()`) while locking ticket identity fields (`queue_date`, `queue_seq`, `queue_number`, `entry_type`, `appointment_id`, `patient_id`). | **Yes** |

---

## 2. Missing Database Functionality (Addressed in Proposed Migration 003)

Two operational gaps were identified where direct client-side table updates would be race-prone or cause data drift:

1. **Atomic "Call Next Patient" (`call_next_queue_entry`):**
   - Without a database lock, two staff desks clicking "Call Next" simultaneously could read the same `waiting` ticket and collide.
   - `003_staff_queue_operations.sql` adds `call_next_queue_entry(p_queue_date date default null)` using `FOR UPDATE SKIP LOCKED` on the lowest `queue_seq` with `status = 'waiting'`, transitioning it atomically to `'serving'` and setting `called_at = now()`.
2. **Queue-to-Appointment Status Synchronization (`update_queue_entry_status`):**
   - Currently, `generate_queue_entry()` transitions `appointments.status` to `'checked_in'`, but subsequent queue updates (`in_progress`, `completed`, `cancelled`) only update `queue_entries`, leaving the linked `appointments` row stuck in `'checked_in'` and causing inaccurate Patient Dashboard counts.
   - `003_staff_queue_operations.sql` adds `update_queue_entry_status(p_queue_entry_id uuid, p_status text, p_consultation_notes text default null)` to update `queue_entries` and atomically synchronize the linked `appointments` row in one transaction. (This also prepares Milestone 5 Doctor consultation updates.)

---

## 3. Missing Frontend Functionality (To Build in Milestone 4)

- **`StaffLayout.tsx`:** Dedicated navigation wrapper using `DashboardShell` with links:
  - Dashboard (`/staff`)
  - Appointments (`/staff/appointments`)
  - Queue Management (`/staff/queue`)
  - Walk-in Registration (`/staff/walk-in`)
- **Staff Dashboard (`/staff`):** Live appointment counts (`pending`, `confirmed`, `completed`, `cancelled`), today's queue summary (`currently_serving`, `next_in_queue`, `waiting_count`, `completed_count`), and quick links.
- **Staff Appointments (`/staff/appointments`):** Filterable appointment list with patient name, service, date/time, assigned doctor, status, Confirm/Cancel modals, active Doctor assignment dropdown, and "Check In to Queue" button for today's `confirmed` appointments.
- **Staff Queue Management (`/staff/queue`):** Today's queue monitor cards (`Currently Serving`, `Next in Queue`, `Waiting`, `Completed`), "Call Next Patient" button, table of all today's tickets (showing queue number, patient/walk-in name, service, assigned doctor selector, status), and row actions (`Start Serving` / `In Progress` / `Complete` / `Skip` / `Cancel`).
- **Staff Walk-In Registration (`/staff/walk-in`):** Clean form capturing `walkin_patient_name`, optional `walkin_contact`, active `service_id`, and optional active `doctor_id`, calling `generate_queue_entry('walk_in', ...)` and displaying the issued queue number (`A-001`, etc.).

---

## 4. Security Review of Proposed Migration 003

- **Zero weakening of `001` or `002`:** Purely additive; modifies no existing tables, RLS policies, grants, or triggers.
- **Safe `SECURITY DEFINER`:** Both functions set `search_path = public`, validate `auth.uid()` and `public.current_user_role()` internally, revoke `EXECUTE` from `PUBLIC`/`anon`, and grant `EXECUTE` only to `authenticated`.
- **No invented statuses or capacity limits:** Uses strictly the existing statuses (`waiting`, `serving`, `in_progress`, `completed`, `skipped`, `cancelled` and `pending`, `confirmed`, `checked_in`, `in_progress`, `completed`, `cancelled`).
- **Trigger compatibility:** Because both RPCs are `SECURITY DEFINER` (owned by `postgres`), internal updates execute as `current_user = 'postgres'`, passing cleanly through `001`'s `SECURITY INVOKER` triggers.
- **In-Progress Cancellation Sync (Corrected):** When authorized `staff`/`admin` cancel an active queue entry (`p_status = 'cancelled'`), `update_queue_entry_status()` explicitly verifies `v_actor_role in ('staff', 'admin')` and synchronizes the linked appointment from `('pending', 'confirmed', 'checked_in', 'in_progress')` to `'cancelled'` with `cancelled_by` and `cancelled_at`, while excluding `'completed'` appointments and keeping doctors blocked from cancellation.
- **Note on Staff/Admin Direct Updates:** `guard_appointment_update()` does not currently prevent staff from reopening a `cancelled` appointment directly via PostgREST; `update_queue_entry_status()` explicitly prevents reopening `completed`/`cancelled` queue tickets.

---

## 5. Assumptions Requiring Client Approval (Keep Simple for Dec 11)

1. **Multi-Serving vs. Single-Serving Queue:** `call_next_queue_entry()` transitions the next `waiting` ticket to `serving` without forcing an existing `serving`/`in_progress` ticket to `completed` (supporting multiple doctors or consultation rooms simultaneously). Confirm if the clinic prefers auto-completing the previous `serving` ticket instead.
2. **Appointment Check-In Prerequisite:** Following `001`, only `confirmed` appointments scheduled for **today (`Asia/Manila`)** can be checked into the queue. Staff simply click **Confirm** before clicking **Check In** for same-day `pending` requests.
3. **Walk-In Duplicate Detection:** Walk-in patients do not have user accounts (`patient_id is null`), so two different walk-ins with the same name are allowed; accidental double-clicks are prevented via frontend button-disable states.

---

## 6. Recommended Implementation Sequence

1. **Apply Migration 003:** Run `app/supabase/migrations/003_staff_queue_operations.sql` in your Supabase SQL Editor (as `postgres`).
2. **Bootstrap a Test Staff Account (and Doctor Account):** Register test accounts or promote existing test profiles in SQL Editor (`role = 'staff'` and `role = 'doctor'`) so you can verify live Staff + Doctor assignment flows.
3. **Build Milestone 4 Frontend:** Implement `StaffLayout.tsx`, `/staff` Dashboard, `/staff/appointments`, `/staff/queue`, and `/staff/walk-in`, plus wire nested `/staff/*` routes in `App.tsx`.
4. **Update Patient Queue Monitor (`/patient/queue`):** Once Staff Queue is live, wire `/patient/queue` to `get_daily_queue_summary()` and the patient's own `queue_entries` so you can demo real end-to-end Patient ↔ Staff queue synchronization on December 11.
