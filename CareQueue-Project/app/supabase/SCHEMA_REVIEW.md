# CareQueue Schema Security & Correctness Review

**Reviewed File:** `app/supabase/migrations/001_initial_schema.sql`  
**Initial Review Date:** December 3, 2026  
**Final Targeted Security Review:** December 3, 2026  
**Important Note:** This schema has been statically reviewed for PostgreSQL syntax, RLS correctness, trigger interactions, and privilege hardening, but has **not** yet been executed against a live PostgreSQL or Supabase server.

---

## 1. Overall Verdict

**Verdict: Approved for testing in a new Supabase development project.**

All initial High/Medium/Low findings **and** the targeted audit finding regarding the custom PostgreSQL GUC (`carequeue.internal_rpc`) have been resolved in `app/supabase/migrations/001_initial_schema.sql` without weakening any CareQueue workflow, RLS policy, or atomic queue guarantee.

---

## 2. Targeted Security Review Findings (Round 2)

### 2.1 Internal RPC Bypass Mechanism (`carequeue.internal_rpc`) — **Resolved (High)**
- **Finding:** The prior revision used `set_config('carequeue.internal_rpc', ...)` and `current_setting('carequeue.internal_rpc', true)` to let `generate_queue_entry()` and `sync_auth_user_email()` pass through `BEFORE UPDATE` guard triggers. Custom PostgreSQL GUCs are **not** a secure authorization boundary: any role with SQL execution access (or any future helper/pooler leak) can call `SET` or `set_config()` to forge a custom GUC value.
- **Safer Replacement Implemented:**
  1. Completely removed `carequeue.internal_rpc` and all `set_config()` / `current_setting()` calls.
  2. Changed `guard_profile_changes()`, `guard_appointment_update()`, and `guard_queue_entry_update()` from `SECURITY DEFINER` to **`SECURITY INVOKER`** (keeping `SET search_path = public`).
  3. Replaced the GUC check with an explicit, kernel-enforced PostgreSQL role allow-list:
     ```sql
     if current_user in ('postgres', 'service_role', 'supabase_admin', 'supabase_auth_admin') then
       return new;
     end if;
     ```
  4. Added `public.is_active_doctor(p_user_id uuid)` (`SECURITY DEFINER`) so the `SECURITY INVOKER` triggers can validate active doctors cleanly without RLS coupling.
- **Why this is unforgeable:**
  - Direct client `UPDATE` requests through PostgREST always execute with `current_user = 'authenticated'` (or `'anon'`). PostgreSQL does not allow `authenticated` or `anon` to switch `current_user` to `postgres` or `service_role`.
  - Trusted `SECURITY DEFINER` functions owned by `postgres` (`generate_queue_entry`, `sync_auth_user_email`) execute their internal `UPDATE` statements with `current_user = 'postgres'`, so legitimate internal operations pass without any forgeable GUC.

### 2.2 First Administrator Bootstrap — **Verified Secure**
- **Procedure:**
  1. The initial administrator signs up normally via Supabase Auth (which triggers `handle_new_user()` and creates a `public.profiles` row with `role = 'patient'` and `status = 'active'`).
  2. In the **Supabase SQL Editor** (which executes as `current_user = 'postgres'`), run:
     ```sql
     update public.profiles
     set role = 'admin', status = 'active'
     where lower(email) = lower('your-admin@example.com')
     returning id, email, role, status;
     ```
- **Verification:**
  - `guard_profile_changes()` normalizes `full_name`, `username`, and `email`, then permits the update because `current_user = 'postgres'` is in the privileged role allow-list.
  - Ordinary authenticated users (`current_user = 'authenticated'`) remain completely blocked from changing `role` or `status`, and public signup (`handle_new_user()`) still hardcodes `'patient'` and `'active'`.

---

## 3. Complete Function & Privilege Audit Matrix

### `SECURITY DEFINER` Functions (All use `SET search_path = public`)
| Function | `EXECUTE` Granted To | `EXECUTE` Revoked From | Internal Authorization |
| :--- | :--- | :--- | :--- |
| `public.current_user_role()` | `authenticated` | `PUBLIC`, `anon` | Scoped strictly to `auth.uid()` with `status = 'active'` |
| `public.is_active_user()` | `authenticated` | `PUBLIC`, `anon` | Scoped strictly to `auth.uid()` with `status = 'active'` |
| `public.is_active_doctor(uuid)` | `authenticated` | `PUBLIC`, `anon` | Returns boolean only (no PII) |
| `public.handle_new_user()` | Trigger only | `PUBLIC`, `anon`, `authenticated` | Hardcodes `role = 'patient'`, `status = 'active'` |
| `public.sync_auth_user_email()` | Trigger only | `PUBLIC`, `anon`, `authenticated` | Triggered only by `auth.users` email change |
| `public.generate_queue_entry(...)` | `authenticated` | `PUBLIC`, `anon` | Validates `auth.uid()`, active role, `FOR UPDATE` appointment lock, parameter integrity, `Asia/Manila` date, atomic counter |
| `public.get_daily_queue_summary(date)` | `authenticated` | `PUBLIC`, `anon` | Raises exception if `auth.uid()` or active role is null; returns anonymized numbers/counts only |
| `public.list_active_doctors()` | `authenticated` | `PUBLIC`, `anon` | Raises exception if not active authenticated user; returns `(id, full_name)` only |

### `SECURITY INVOKER` Trigger Functions (All use `SET search_path = public`)
| Function | `EXECUTE` Revoked From | Purpose |
| :--- | :--- | :--- |
| `public.set_updated_at()` | `PUBLIC`, `anon`, `authenticated` | Maintains `updated_at` timestamps |
| `public.guard_profile_changes()` | `PUBLIC`, `anon`, `authenticated` | Normalizes fields; blocks non-admin role/status edits, inactive edits, direct email edits, admin self-demotion |
| `public.guard_appointment_update()` | `PUBLIC`, `anon`, `authenticated` | Enforces patient cancellation-only scope, doctor consultation-only scope, and staff/admin doctor validation |
| `public.guard_queue_entry_update()` | `PUBLIC`, `anon`, `authenticated` | Enforces immutable ticket identity, doctor consultation-only transitions, and staff/admin timestamps |

### Table-Level Privileges (Section 5.6 — Explicit `REVOKE ALL` + Least-Privilege `GRANT`)
| Table | `PUBLIC` / `anon` | `authenticated` | Notes |
| :--- | :--- | :--- | :--- |
| `public.daily_queue_counters` | None | None | Internal atomic counter; mutated only via `generate_queue_entry()` (`SECURITY DEFINER`) |
| `public.profiles` | None | `SELECT, UPDATE` | Inserts handled by `handle_new_user()` trigger; deletes disallowed |
| `public.services` | None | `SELECT, INSERT, UPDATE, DELETE` | RLS restricts `INSERT/UPDATE/DELETE` to active `admin` |
| `public.clinic_schedules` | None | `SELECT, INSERT, UPDATE, DELETE` | RLS restricts `INSERT/UPDATE/DELETE` to active `admin` |
| `public.appointments` | None | `SELECT, INSERT, UPDATE` | Deletes disallowed (history preserved via cancellation) |
| `public.queue_entries` | None | `SELECT, UPDATE` | Direct `INSERT` and `DELETE` disallowed (created only via `generate_queue_entry()` RPC) |

---

## 4. Round 1 Remediation Summary (All 12 Issues Fixed)

| ID | Severity | Issue | Status |
| :--- | :--- | :--- | :--- |
| **H-1** | High | `get_daily_queue_summary()` scalar-subquery leak to `anon`/inactive users | **Fixed** |
| **H-2** | High | `generate_queue_entry()` trusted patient-supplied doctor/service/date parameters | **Fixed** |
| **H-3** | High | Broad `UPDATE` RLS policies on `appointments` and `queue_entries` | **Fixed** |
| **H-4** | High | Default `PUBLIC`/`anon` `EXECUTE` privileges and `daily_queue_counters` grants | **Fixed** |
| **M-1** | Medium | Inactive accounts updating own profiles & direct `profiles.email` desync | **Fixed** |
| **M-2** | Medium | Doctors' `email`/`username` exposed to patients via `profiles` `SELECT` | **Fixed** |
| **M-3** | Medium | `ON DELETE SET NULL` on `queue_entries` conflicted with check constraint | **Fixed** |
| **M-4** | Medium | Case-sensitive `username` uniqueness & signup collision risk | **Fixed** |
| **M-5** | Medium | UTC `current_date` mid-morning queue rollover for `Asia/Manila` | **Fixed** |
| **L-1** | Low | `set_updated_at()` missing `SET search_path = public` | **Fixed** |
| **L-2** | Low | Missing `service_id` reporting indexes | **Fixed** |
| **L-3** | Low | Unnecessary `pgcrypto` extension statement | **Fixed** |

---

## 5. Remaining Risks & Operational Notes

1. **Not Yet Tested Against Live PostgreSQL:** This review is static. Execute `001_initial_schema.sql` in a fresh Supabase development project and run role-by-role integration tests (Patient, Staff, Doctor, Admin, Inactive, Anon) to verify runtime behavior.
2. **Function Ownership Assumption:** The `current_user in ('postgres', ...)` allow-list assumes the migration is executed as `postgres` (the default in Supabase SQL Editor and Supabase CLI migrations) so `generate_queue_entry` and `sync_auth_user_email` are owned by `postgres`.
3. **Admin Creation of Staff / Doctor Accounts:** Creating new `auth.users` accounts for Staff/Doctors without signing out the Admin must be implemented via a **Supabase Edge Function** using `SUPABASE_SERVICE_ROLE_KEY` server-side (verifying the caller's JWT belongs to an active `admin`), planned for Milestone 3.
4. **Appointment `INSERT` Validation:** Staff/Admin inserting appointments directly should be validated in the application (and optionally a `BEFORE INSERT` trigger in a future migration) to confirm `service_id` is active and `doctor_id` (if provided) is an active doctor.
