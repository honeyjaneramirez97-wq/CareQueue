# CareQueue Migration 002 Security & Correctness Review

**Reviewed File (Read-Only):** `app/supabase/migrations/002_patient_booking_rules.sql`  
**Cross-Checked Against:** `app/supabase/migrations/001_initial_schema.sql`  
**Review Date:** December 5, 2026  
**Review Method:** Static PostgreSQL / Supabase security, concurrency, and compatibility audit.  
**Important Note:** This migration has **not** been executed against a live PostgreSQL or Supabase server yet.

---

## 1. Final Recommendation

**Verdict: Approved for execution in Supabase.**

No Critical, High, or Medium security or correctness issues were found. Migration `002_patient_booking_rules.sql` is purely additive, preserves all objects and protections from `001_initial_schema.sql`, enforces all patient booking and cancellation rules inside PostgreSQL, does not invent a clinic-wide slot capacity limit or booking horizon, and is safe to apply in your Supabase SQL Editor.

---

## 2. Verification Checklist (12 Criteria + Schedule Day Mapping)

| # | Verification Criterion | Result | Details |
| :--- | :--- | :--- | :--- |
| 1 | `book_patient_appointment()` derives patient from `auth.uid()` | **Pass** | Signature accepts `(p_service_id, p_appointment_date, p_appointment_time, p_notes)` only—no client-supplied `patient_id`. Inserts `v_actor_id := auth.uid()`. |
| 2 | Only active `patient` accounts can self-book | **Pass** | Calls `public.current_user_role()` (returns `NULL` for inactive users) and enforces `v_actor_id is not null` and `v_actor_role = 'patient'`. |
| 3 | Inactive services & closed clinic days rejected | **Pass** | Both `book_patient_appointment()` and `guard_appointment_insert()` verify `services.is_active = true` and `clinic_schedules.is_open = true`. |
| 4 | Past dates & past times rejected in `Asia/Manila` | **Pass** | Evaluates `(now() at time zone 'Asia/Manila')::date` and `::time`; rejects `appointment_date < v_today_manila` and same-day `appointment_time <= v_time_manila`. |
| 5 | Service duration fits within clinic operating hours | **Pass** | Uses timestamp arithmetic (`appointment_date + appointment_time + make_interval(mins => duration_minutes) <= appointment_date + closing_time`), avoiding midnight `time` wraparound, and formats error times via `to_char(date + time, 'HH12:MI AM')`. |
| 6 | Duplicate unique index excludes cancelled appointments | **Pass** | `idx_appointments_unique_patient_slot` is defined on `(patient_id, appointment_date, appointment_time) WHERE status <> 'cancelled'`. |
| 7 | Concurrent booking attempts cannot bypass duplicate protection | **Pass** | Even if two simultaneous requests pass the pre-check `IF EXISTS`, PostgreSQL enforces `idx_appointments_unique_patient_slot` atomically and rejects the second `INSERT` with `23505` (`unique_violation`). |
| 8 | `cancel_patient_appointment()` locks, checks ownership & status | **Pass** | Uses `SELECT ... FOR UPDATE`, checks `not found or v_appt.patient_id <> v_actor_id` (no ID enumeration leak), validates `status in ('pending', 'confirmed')`, bounds `p_reason` (<=300 chars), and records `cancelled_by` + `cancelled_at`. |
| 9 | `SECURITY DEFINER` `search_path` & `EXECUTE` grants | **Pass** | Both RPCs set `search_path = public`, revoke `PUBLIC`/`anon`, and grant `EXECUTE` only to `authenticated`. `guard_appointment_insert()` is `SECURITY INVOKER` with `search_path = public` and `EXECUTE` revoked from `PUBLIC, anon, authenticated`. |
| 10 | Compatibility with `001` appointment triggers | **Pass** | Both RPCs (`SECURITY DEFINER`, owned by `postgres`) execute DML with `current_user = 'postgres'`, which cleanly matches the privileged role allow-list in `guard_appointment_insert()` and `001`'s `guard_appointment_update()` (`SECURITY INVOKER`). `trg_appointments_updated_at` runs normally. |
| 11 | Existing RLS & table grants preserved | **Pass** | No RLS policies or table grants from `001` are weakened or altered; direct `INSERT` is strengthened by `trg_guard_appointment_insert`. |
| 12 | No unnecessary modification of `001` objects | **Pass** | Purely additive: creates 1 partial unique index, 1 `BEFORE INSERT` trigger + function, and 2 RPC functions. |
| 13 | Weekly schedule day mapping (`0 = Sun .. 6 = Sat`) | **Pass** | PostgreSQL `EXTRACT(DOW FROM date)` returns `0` (Sunday) through `6` (Saturday), matching `001_initial_schema.sql` `clinic_schedules` (`day_of_week between 0 and 6`, `0 = Sunday (Closed)`, `1 = Monday .. 6 = Saturday`). |

---

## 3. Minor Observations (Optional / Non-Blocking)

1. **Low — Concurrent Duplicate Error Message UX (`book_patient_appointment`):**
   - If two identical booking clicks from the same patient arrive at the exact same millisecond and race past the `IF EXISTS` check, `idx_appointments_unique_patient_slot` still safely blocks the duplicate, but raises PostgreSQL's raw `23505` constraint error instead of the friendly message.
   - *Handling:* The React frontend can easily map error code `23505` to `"You already have an active appointment at this date and time."` without needing to alter migration `002`.
2. **Operational Assumption (Same as `001`):**
   - Execute `002_patient_booking_rules.sql` in Supabase SQL Editor as `postgres` (the default) so `book_patient_appointment` and `cancel_patient_appointment` are owned by `postgres`.

---

## 4. Required Corrections Before Live Execution

**None.** Migration `002_patient_booking_rules.sql` is ready to run in Supabase SQL Editor as-is. After applying it, proceed to Milestone 3B to wire [PatientAppointmentsPage.tsx](file:///c:/Users/Aisam/OneDrive/Documents/CareQueue-Project/app/src/pages/patient/PatientAppointmentsPage.tsx) to `book_patient_appointment` and `cancel_patient_appointment`.
