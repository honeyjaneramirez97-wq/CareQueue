-- ============================================================================
-- CareQueue - Patient Appointment Booking & Cancellation Rules
-- Migration: 002_patient_booking_rules.sql
-- Prerequisite: 001_initial_schema.sql (already applied; preserved untouched)
-- Clinic Timezone: Asia/Manila (UTC+8)
--
-- Scope:
--   1. Prevent same-patient duplicate active bookings at the same date & time
--      (does NOT invent a clinic-wide per-slot capacity limit).
--   2. Validate all appointment INSERTs inside PostgreSQL against active
--      services, Asia/Manila date/time, open clinic_schedules, operating
--      hours, and service duration.
--   3. Provide transactional, validated RPCs for patient booking and
--      cancellation while keeping direct table RLS and guard triggers active.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. SAME-PATIENT DUPLICATE SLOT PROTECTION
-- ----------------------------------------------------------------------------

-- Prevents the same patient from holding two non-cancelled appointments at the
-- exact same date and time (re-booking a previously cancelled slot is allowed).
create unique index if not exists idx_appointments_unique_patient_slot
  on public.appointments (patient_id, appointment_date, appointment_time)
  where status <> 'cancelled';

-- ----------------------------------------------------------------------------
-- 2. BEFORE INSERT VALIDATION TRIGGER (DEFENSE-IN-DEPTH FOR DIRECT INSERTS)
-- ----------------------------------------------------------------------------

create or replace function public.guard_appointment_insert()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_actor_id uuid := auth.uid();
  v_actor_role text;
  v_service public.services%rowtype;
  v_schedule public.clinic_schedules%rowtype;
  v_today_manila date := (now() at time zone 'Asia/Manila')::date;
  v_time_manila time := (now() at time zone 'Asia/Manila')::time;
  v_dow smallint;
  v_start_ts timestamp;
  v_end_ts timestamp;
  v_close_ts timestamp;
begin
  -- Normalize optional notes
  if new.notes is not null then
    new.notes := nullif(trim(new.notes), '');
    if new.notes is not null and char_length(new.notes) > 500 then
      raise exception 'Appointment notes must not exceed 500 characters.';
    end if;
  end if;

  -- Permit trusted database owner / service_role / SECURITY DEFINER RPCs
  if current_user in ('postgres', 'service_role', 'supabase_admin', 'supabase_auth_admin') then
    return new;
  end if;

  v_actor_role := public.current_user_role();

  if v_actor_id is null or v_actor_role is null then
    raise exception 'Inactive or unauthenticated accounts cannot book appointments.';
  end if;

  if v_actor_role not in ('patient', 'staff', 'admin') then
    raise exception 'Unauthorized role for booking appointments.';
  end if;

  -- Validate active clinic service
  select * into v_service
  from public.services s
  where s.id = new.service_id
    and s.is_active = true
  limit 1;

  if not found then
    raise exception 'Selected clinic service is not available.';
  end if;

  -- Validate optional doctor assignment
  if new.doctor_id is not null and not public.is_active_doctor(new.doctor_id) then
    raise exception 'Assigned doctor must be an active doctor account.';
  end if;

  -- Validate clinic-local date and time (Asia/Manila)
  if new.appointment_date < v_today_manila then
    raise exception 'Appointments cannot be booked for a past date.';
  end if;

  if new.appointment_date = v_today_manila and new.appointment_time <= v_time_manila then
    raise exception 'Appointments for today must be scheduled for a future time.';
  end if;

  -- Validate against clinic operating schedule
  v_dow := extract(dow from new.appointment_date)::smallint;

  select * into v_schedule
  from public.clinic_schedules cs
  where cs.day_of_week = v_dow
  limit 1;

  if not found or not v_schedule.is_open then
    raise exception 'The clinic is closed on the selected date.';
  end if;

  -- Validate operating hours + service duration using timestamp arithmetic (avoids midnight wrap)
  v_start_ts := new.appointment_date + new.appointment_time;
  v_end_ts := v_start_ts + make_interval(mins => v_service.duration_minutes);
  v_close_ts := new.appointment_date + v_schedule.closing_time;

  if new.appointment_time < v_schedule.opening_time or v_end_ts > v_close_ts then
    raise exception 'Selected time and service duration (% mins) must fall within clinic hours (% to %).',
      v_service.duration_minutes,
      to_char(new.appointment_date + v_schedule.opening_time, 'HH12:MI AM'),
      to_char(new.appointment_date + v_schedule.closing_time, 'HH12:MI AM');
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_appointment_insert on public.appointments;
create trigger trg_guard_appointment_insert
  before insert on public.appointments
  for each row execute function public.guard_appointment_insert();

-- ----------------------------------------------------------------------------
-- 3. TRANSACTIONAL PATIENT BOOKING & CANCELLATION RPCs
-- ----------------------------------------------------------------------------

-- 3.1 Book a new appointment for the authenticated active patient
create or replace function public.book_patient_appointment(
  p_service_id uuid,
  p_appointment_date date,
  p_appointment_time time,
  p_notes text default null
)
returns public.appointments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_id uuid := auth.uid();
  v_actor_role text := public.current_user_role();
  v_service public.services%rowtype;
  v_schedule public.clinic_schedules%rowtype;
  v_today_manila date := (now() at time zone 'Asia/Manila')::date;
  v_time_manila time := (now() at time zone 'Asia/Manila')::time;
  v_dow smallint;
  v_start_ts timestamp;
  v_end_ts timestamp;
  v_close_ts timestamp;
  v_clean_notes text;
  v_created public.appointments%rowtype;
begin
  if v_actor_id is null or v_actor_role is null then
    raise exception 'Unauthorized: active authenticated account required.';
  end if;

  if v_actor_role <> 'patient' then
    raise exception 'Only patient accounts can use patient self-booking.';
  end if;

  if p_service_id is null or p_appointment_date is null or p_appointment_time is null then
    raise exception 'Service, date, and time are required.';
  end if;

  v_clean_notes := nullif(trim(coalesce(p_notes, '')), '');
  if v_clean_notes is not null and char_length(v_clean_notes) > 500 then
    raise exception 'Appointment notes must not exceed 500 characters.';
  end if;

  -- Validate active service
  select * into v_service
  from public.services s
  where s.id = p_service_id
    and s.is_active = true
  limit 1;

  if not found then
    raise exception 'Selected clinic service is not available.';
  end if;

  -- Validate clinic-local date & time (Asia/Manila)
  if p_appointment_date < v_today_manila then
    raise exception 'Appointments cannot be booked for a past date.';
  end if;

  if p_appointment_date = v_today_manila and p_appointment_time <= v_time_manila then
    raise exception 'Appointments for today must be scheduled for a future time.';
  end if;

  -- Validate open clinic day
  v_dow := extract(dow from p_appointment_date)::smallint;

  select * into v_schedule
  from public.clinic_schedules cs
  where cs.day_of_week = v_dow
  limit 1;

  if not found or not v_schedule.is_open then
    raise exception 'The clinic is closed on the selected date.';
  end if;

  -- Validate operating hours + service duration
  v_start_ts := p_appointment_date + p_appointment_time;
  v_end_ts := v_start_ts + make_interval(mins => v_service.duration_minutes);
  v_close_ts := p_appointment_date + v_schedule.closing_time;

  if p_appointment_time < v_schedule.opening_time or v_end_ts > v_close_ts then
    raise exception 'Selected time and service duration (% mins) must fall within clinic hours (% to %).',
      v_service.duration_minutes,
      to_char(p_appointment_date + v_schedule.opening_time, 'HH12:MI AM'),
      to_char(p_appointment_date + v_schedule.closing_time, 'HH12:MI AM');
  end if;

  -- Prevent duplicate active appointment for the same patient & slot
  if exists (
    select 1
    from public.appointments a
    where a.patient_id = v_actor_id
      and a.appointment_date = p_appointment_date
      and a.appointment_time = p_appointment_time
      and a.status <> 'cancelled'
  ) then
    raise exception 'You already have an active appointment at this date and time.';
  end if;

  insert into public.appointments (
    patient_id,
    service_id,
    doctor_id,
    appointment_date,
    appointment_time,
    status,
    notes
  )
  values (
    v_actor_id,
    v_service.id,
    null,
    p_appointment_date,
    p_appointment_time,
    'pending',
    v_clean_notes
  )
  returning * into v_created;

  return v_created;
end;
$$;

-- 3.2 Cancel an eligible appointment owned by the authenticated active patient
create or replace function public.cancel_patient_appointment(
  p_appointment_id uuid,
  p_reason text default null
)
returns public.appointments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_id uuid := auth.uid();
  v_actor_role text := public.current_user_role();
  v_appt public.appointments%rowtype;
  v_clean_reason text;
  v_updated public.appointments%rowtype;
begin
  if v_actor_id is null or v_actor_role is null then
    raise exception 'Unauthorized: active authenticated account required.';
  end if;

  if v_actor_role <> 'patient' then
    raise exception 'Only patient accounts can use patient self-cancellation.';
  end if;

  if p_appointment_id is null then
    raise exception 'Appointment ID is required.';
  end if;

  v_clean_reason := nullif(trim(coalesce(p_reason, '')), '');
  if v_clean_reason is not null and char_length(v_clean_reason) > 300 then
    raise exception 'Cancellation reason must not exceed 300 characters.';
  end if;

  select * into v_appt
  from public.appointments
  where id = p_appointment_id
  for update;

  if not found or v_appt.patient_id <> v_actor_id then
    raise exception 'Appointment not found.';
  end if;

  if v_appt.status not in ('pending', 'confirmed') then
    raise exception 'Only pending or confirmed appointments can be cancelled (current status: %).',
      v_appt.status;
  end if;

  update public.appointments
  set
    status = 'cancelled',
    cancelled_reason = v_clean_reason,
    cancelled_by = v_actor_id,
    cancelled_at = now()
  where id = v_appt.id
  returning * into v_updated;

  return v_updated;
end;
$$;

-- ----------------------------------------------------------------------------
-- 4. EXPLICIT PRIVILEGE HARDENING
-- ----------------------------------------------------------------------------

revoke all on function public.guard_appointment_insert() from public, anon, authenticated;

revoke all on function public.book_patient_appointment(uuid, date, time, text) from public, anon;
grant execute on function public.book_patient_appointment(uuid, date, time, text) to authenticated;

revoke all on function public.cancel_patient_appointment(uuid, text) from public, anon;
grant execute on function public.cancel_patient_appointment(uuid, text) to authenticated;
