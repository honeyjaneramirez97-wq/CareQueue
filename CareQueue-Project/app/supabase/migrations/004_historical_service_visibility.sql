-- ============================================================================
-- CareQueue - Historical Service Visibility for Existing Appointments & Queue
-- Migration: 004_historical_service_visibility.sql
-- Prerequisites: 001_initial_schema.sql, 002_patient_booking_rules.sql,
--                003_staff_queue_operations.sql (all preserved untouched)
--
-- Why this migration is necessary:
--   In 001_initial_schema.sql, services_select_active_or_staff_admin restricts
--   patients and doctors to reading only rows where services.is_active = true.
--   When an administrator deactivates a clinic service, PostgREST foreign-key
--   joins from appointments/queue_entries to services return NULL for that
--   service, hiding the historical service name.
--
-- Security scope (Purely Additive):
--   - Allows active patients to SELECT an inactive service ONLY if it is
--     referenced by one of their own existing appointments or queue_entries.
--   - Allows active doctors to SELECT an inactive service ONLY if it is
--     referenced by an appointment or queue_entry assigned to them.
--   - Does NOT expose unrelated inactive services.
--   - Does NOT allow booking inactive services (book_patient_appointment,
--     guard_appointment_insert, and generate_queue_entry still enforce
--     services.is_active = true).
-- ============================================================================

drop policy if exists "services_select_own_historical" on public.services;
create policy "services_select_own_historical"
  on public.services
  for select
  to authenticated
  using (
    public.is_active_user()
    and (
      exists (
        select 1
        from public.appointments a
        where a.service_id = services.id
          and (
            (public.current_user_role() = 'patient' and a.patient_id = auth.uid())
            or (public.current_user_role() = 'doctor' and a.doctor_id = auth.uid())
          )
      )
      or exists (
        select 1
        from public.queue_entries q
        where q.service_id = services.id
          and (
            (public.current_user_role() = 'patient' and q.patient_id = auth.uid())
            or (public.current_user_role() = 'doctor' and q.doctor_id = auth.uid())
          )
      )
    )
  );
