-- ============================================================================
-- CareQueue - Initial PostgreSQL Schema & Row Level Security (Supabase)
-- Migration: 001_initial_schema.sql
-- Scope: Clinic Queue and Appointment Management System (Non-EMR)
-- Roles: patient | staff | doctor | admin
-- Clinic Timezone: Asia/Manila (UTC+8)
--
-- Extensions:
--   No extra extensions are required. gen_random_uuid() is built into
--   PostgreSQL 13+ (pg_catalog), which is standard on Supabase PostgreSQL.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. TABLES
-- ----------------------------------------------------------------------------

-- 1.1 Profiles (1:1 with Supabase auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) between 2 and 100),
  username text not null unique check (username ~ '^[a-z0-9._-]{3,50}$'),
  email text not null unique,
  role text not null default 'patient' check (role in ('patient', 'staff', 'doctor', 'admin')),
  status text not null default 'active' check (status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 1.2 Clinic Services
create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(trim(name)) between 2 and 100),
  description text not null default '',
  duration_minutes integer not null default 30 check (duration_minutes between 5 and 240),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 1.3 Clinic Schedules (0 = Sunday .. 6 = Saturday)
create table if not exists public.clinic_schedules (
  id uuid primary key default gen_random_uuid(),
  day_of_week smallint not null unique check (day_of_week between 0 and 6),
  opening_time time not null,
  closing_time time not null,
  is_open boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint clinic_schedules_valid_hours check (closing_time > opening_time)
);

-- 1.4 Appointments
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.profiles(id) on delete restrict,
  service_id uuid not null references public.services(id) on delete restrict,
  doctor_id uuid references public.profiles(id) on delete set null,
  appointment_date date not null,
  appointment_time time not null,
  status text not null default 'pending' check (
    status in ('pending', 'confirmed', 'checked_in', 'in_progress', 'completed', 'cancelled')
  ),
  notes text,
  cancelled_reason text,
  cancelled_by uuid references public.profiles(id) on delete set null,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 1.5 Internal Daily Queue Counter (supports race-free atomic daily numbering)
create table if not exists public.daily_queue_counters (
  queue_date date primary key,
  last_seq integer not null default 0 check (last_seq >= 0),
  updated_at timestamptz not null default now()
);

-- 1.6 Queue Entries (covers both checked-in appointments and walk-in patients)
--     Operational history is preserved via ON DELETE RESTRICT on appointments/patients.
create table if not exists public.queue_entries (
  id uuid primary key default gen_random_uuid(),
  queue_date date not null default ((now() at time zone 'Asia/Manila')::date),
  queue_seq integer not null check (queue_seq > 0),
  queue_number text not null,
  entry_type text not null check (entry_type in ('appointment', 'walk_in')),
  appointment_id uuid unique references public.appointments(id) on delete restrict,
  patient_id uuid references public.profiles(id) on delete restrict,
  walkin_patient_name text,
  walkin_contact text,
  service_id uuid not null references public.services(id) on delete restrict,
  doctor_id uuid references public.profiles(id) on delete set null,
  status text not null default 'waiting' check (
    status in ('waiting', 'serving', 'in_progress', 'completed', 'skipped', 'cancelled')
  ),
  consultation_notes text,
  called_at timestamptz,
  completed_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint queue_entries_unique_daily_seq unique (queue_date, queue_seq),
  constraint queue_entries_unique_daily_num unique (queue_date, queue_number),
  constraint queue_entries_valid_subject check (
    (entry_type = 'walk_in' and walkin_patient_name is not null and char_length(trim(walkin_patient_name)) >= 2)
    or
    (entry_type = 'appointment' and appointment_id is not null and patient_id is not null)
  )
);

-- ----------------------------------------------------------------------------
-- 2. INDEXES
-- ----------------------------------------------------------------------------

create unique index if not exists idx_profiles_username_lower
  on public.profiles (lower(username));

create unique index if not exists idx_profiles_email_lower
  on public.profiles (lower(email));

create index if not exists idx_profiles_role_status
  on public.profiles (role, status);

create index if not exists idx_appointments_patient_date
  on public.appointments (patient_id, appointment_date desc);

create index if not exists idx_appointments_doctor_date
  on public.appointments (doctor_id, appointment_date)
  where doctor_id is not null;

create index if not exists idx_appointments_date_status
  on public.appointments (appointment_date, status);

create index if not exists idx_appointments_service_id
  on public.appointments (service_id);

create index if not exists idx_queue_entries_date_status_seq
  on public.queue_entries (queue_date, status, queue_seq);

create index if not exists idx_queue_entries_doctor_date_status
  on public.queue_entries (doctor_id, queue_date, status)
  where doctor_id is not null;

create index if not exists idx_queue_entries_patient_date
  on public.queue_entries (patient_id, queue_date desc)
  where patient_id is not null;

create index if not exists idx_queue_entries_service_id
  on public.queue_entries (service_id);

-- ----------------------------------------------------------------------------
-- 3. TRIGGERS & SECURITY HELPER FUNCTIONS
-- ----------------------------------------------------------------------------

-- 3.1 Automatic updated_at timestamp maintenance (explicit search_path)
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_services_updated_at on public.services;
create trigger trg_services_updated_at
  before update on public.services
  for each row execute function public.set_updated_at();

drop trigger if exists trg_clinic_schedules_updated_at on public.clinic_schedules;
create trigger trg_clinic_schedules_updated_at
  before update on public.clinic_schedules
  for each row execute function public.set_updated_at();

drop trigger if exists trg_appointments_updated_at on public.appointments;
create trigger trg_appointments_updated_at
  before update on public.appointments
  for each row execute function public.set_updated_at();

drop trigger if exists trg_queue_entries_updated_at on public.queue_entries;
create trigger trg_queue_entries_updated_at
  before update on public.queue_entries
  for each row execute function public.set_updated_at();

-- 3.2 Role & active-account helpers (SECURITY DEFINER avoids RLS recursion)
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid()
    and p.status = 'active'
  limit 1;
$$;

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.status = 'active'
  );
$$;

create or replace function public.is_active_doctor(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = p_user_id
      and p.role = 'doctor'
      and p.status = 'active'
  );
$$;

-- 3.3 Public signup trigger: ALWAYS assigns role='patient' and status='active'.
--     Client-supplied role metadata is ignored. Usernames are normalized to lowercase
--     and safeguarded against case-insensitive collisions.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_full_name text;
  v_username text;
begin
  v_full_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    split_part(coalesce(new.email, 'Patient'), '@', 1)
  );

  if char_length(v_full_name) < 2 then
    v_full_name := 'Patient User';
  end if;

  v_username := lower(nullif(trim(new.raw_user_meta_data ->> 'username'), ''));

  if v_username is null or v_username !~ '^[a-z0-9._-]{3,50}$' then
    v_username := 'user_' || left(replace(new.id::text, '-', ''), 12);
  elsif exists (
    select 1 from public.profiles p where lower(p.username) = v_username
  ) then
    v_username := left(v_username, 41) || '_' || left(replace(new.id::text, '-', ''), 8);
  end if;

  insert into public.profiles (id, full_name, username, email, role, status)
  values (
    new.id,
    left(v_full_name, 100),
    v_username,
    lower(coalesce(new.email, '')),
    'patient',
    'active'
  );

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 3.4 Keep profiles.email synchronized when auth.users.email changes
create or replace function public.sync_auth_user_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is distinct from old.email and new.email is not null then
    update public.profiles
    set email = lower(trim(new.email))
    where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_updated on auth.users;
create trigger on_auth_user_email_updated
  after update of email on auth.users
  for each row execute function public.sync_auth_user_email();

-- 3.5 Guard profile updates against privilege escalation, inactive edits,
--     email desynchronization, and admin self-deactivation/demotion.
--     SECURITY INVOKER ensures current_user reflects the true executing role
--     (unforgeable by authenticated/anon clients).
create or replace function public.guard_profile_changes()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_actor_role text;
begin
  new.full_name := trim(new.full_name);
  new.username := lower(trim(new.username));
  new.email := lower(trim(new.email));

  -- Permit trusted database owner, service_role, and auth-sync triggers only
  if current_user in ('postgres', 'service_role', 'supabase_admin', 'supabase_auth_admin') then
    return new;
  end if;

  v_actor_role := public.current_user_role();

  if v_actor_role is null then
    raise exception 'Inactive or unauthenticated accounts cannot modify profile records.';
  end if;

  if new.email is distinct from old.email then
    raise exception 'Email address cannot be edited directly here. Use account email settings.';
  end if;

  if v_actor_role is distinct from 'admin' then
    if new.role is distinct from old.role then
      raise exception 'Only administrators can change user roles.';
    end if;
    if new.status is distinct from old.status then
      raise exception 'Only administrators can change account status.';
    end if;
  else
    if old.id = auth.uid() and (new.status <> 'active' or new.role <> 'admin') then
      raise exception 'Administrators cannot deactivate or demote their own account.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_profile_changes on public.profiles;
create trigger trg_guard_profile_changes
  before update on public.profiles
  for each row execute function public.guard_profile_changes();

-- 3.6 Guard appointment updates (enforces column-level immutability and role transitions)
--     SECURITY INVOKER ensures trusted SECURITY DEFINER RPCs (running as postgres)
--     pass cleanly while authenticated clients cannot bypass via custom GUCs.
create or replace function public.guard_appointment_update()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_actor_id uuid := auth.uid();
  v_actor_role text;
begin
  -- Permit trusted database owner / service_role / SECURITY DEFINER RPCs only
  if current_user in ('postgres', 'service_role', 'supabase_admin', 'supabase_auth_admin') then
    return new;
  end if;

  v_actor_role := public.current_user_role();

  if v_actor_id is null or v_actor_role is null then
    raise exception 'Inactive or unauthenticated accounts cannot update appointments.';
  end if;

  if v_actor_role = 'patient' then
    if old.patient_id <> v_actor_id then
      raise exception 'You can only cancel your own appointments.';
    end if;

    if old.status not in ('pending', 'confirmed') or new.status <> 'cancelled' then
      raise exception 'Patients may only cancel pending or confirmed appointments.';
    end if;

    if new.patient_id is distinct from old.patient_id
      or new.service_id is distinct from old.service_id
      or new.doctor_id is distinct from old.doctor_id
      or new.appointment_date is distinct from old.appointment_date
      or new.appointment_time is distinct from old.appointment_time
      or new.notes is distinct from old.notes
      or new.created_at is distinct from old.created_at
    then
      raise exception 'Patients cannot modify appointment details when cancelling.';
    end if;

    new.cancelled_by := v_actor_id;
    new.cancelled_at := now();

  elsif v_actor_role = 'doctor' then
    if old.doctor_id is distinct from v_actor_id then
      raise exception 'Doctors can only update appointments assigned to them.';
    end if;

    if new.patient_id is distinct from old.patient_id
      or new.service_id is distinct from old.service_id
      or new.doctor_id is distinct from old.doctor_id
      or new.appointment_date is distinct from old.appointment_date
      or new.appointment_time is distinct from old.appointment_time
      or new.cancelled_reason is distinct from old.cancelled_reason
      or new.cancelled_by is distinct from old.cancelled_by
      or new.cancelled_at is distinct from old.cancelled_at
      or new.created_at is distinct from old.created_at
    then
      raise exception 'Doctors may only update consultation status and notes on assigned appointments.';
    end if;

    if new.status is distinct from old.status then
      if old.status not in ('confirmed', 'checked_in', 'in_progress')
        or new.status not in ('in_progress', 'completed')
      then
        raise exception 'Invalid consultation status transition from % to %.', old.status, new.status;
      end if;
    end if;

  elsif v_actor_role in ('staff', 'admin') then
    if new.patient_id is distinct from old.patient_id
      or new.created_at is distinct from old.created_at
    then
      raise exception 'Appointment patient ownership cannot be changed.';
    end if;

    if new.doctor_id is not null and new.doctor_id is distinct from old.doctor_id then
      if not public.is_active_doctor(new.doctor_id) then
        raise exception 'Assigned doctor must be an active doctor account.';
      end if;
    end if;

    if new.status = 'cancelled' and old.status <> 'cancelled' then
      new.cancelled_by := coalesce(new.cancelled_by, v_actor_id);
      new.cancelled_at := coalesce(new.cancelled_at, now());
    end if;
  else
    raise exception 'Unauthorized role for appointment update.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_appointment_update on public.appointments;
create trigger trg_guard_appointment_update
  before update on public.appointments
  for each row execute function public.guard_appointment_update();

-- 3.7 Guard queue_entries updates (enforces immutable ticket identity and role transitions)
create or replace function public.guard_queue_entry_update()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_actor_id uuid := auth.uid();
  v_actor_role text;
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin', 'supabase_auth_admin') then
    return new;
  end if;

  v_actor_role := public.current_user_role();

  if v_actor_id is null or v_actor_role is null then
    raise exception 'Inactive or unauthenticated accounts cannot update queue entries.';
  end if;

  -- Queue ticket identity fields are immutable for all roles
  if new.queue_date is distinct from old.queue_date
    or new.queue_seq is distinct from old.queue_seq
    or new.queue_number is distinct from old.queue_number
    or new.entry_type is distinct from old.entry_type
    or new.appointment_id is distinct from old.appointment_id
    or new.patient_id is distinct from old.patient_id
    or new.created_by is distinct from old.created_by
    or new.created_at is distinct from old.created_at
  then
    raise exception 'Queue ticket identity fields cannot be modified.';
  end if;

  if v_actor_role = 'doctor' then
    if old.doctor_id is distinct from v_actor_id then
      raise exception 'Doctors can only update queue entries assigned to them.';
    end if;

    if new.walkin_patient_name is distinct from old.walkin_patient_name
      or new.walkin_contact is distinct from old.walkin_contact
      or new.service_id is distinct from old.service_id
      or new.doctor_id is distinct from old.doctor_id
      or new.called_at is distinct from old.called_at
    then
      raise exception 'Doctors may only update consultation status and notes on assigned queue entries.';
    end if;

    if new.status is distinct from old.status then
      if old.status not in ('waiting', 'serving', 'in_progress')
        or new.status not in ('in_progress', 'completed')
      then
        raise exception 'Invalid queue consultation status transition from % to %.', old.status, new.status;
      end if;
    end if;

    if new.status = 'completed' and old.status <> 'completed' then
      new.completed_at := coalesce(new.completed_at, now());
    end if;

  elsif v_actor_role in ('staff', 'admin') then
    if new.doctor_id is not null and new.doctor_id is distinct from old.doctor_id then
      if not public.is_active_doctor(new.doctor_id) then
        raise exception 'Assigned doctor must be an active doctor account.';
      end if;
    end if;

    if new.status in ('serving', 'in_progress') and old.status = 'waiting' then
      new.called_at := coalesce(new.called_at, now());
    end if;

    if new.status = 'completed' and old.status <> 'completed' then
      new.completed_at := coalesce(new.completed_at, now());
    end if;
  else
    raise exception 'Unauthorized role for queue entry update.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_queue_entry_update on public.queue_entries;
create trigger trg_guard_queue_entry_update
  before update on public.queue_entries
  for each row execute function public.guard_queue_entry_update();

-- ----------------------------------------------------------------------------
-- 4. ATOMIC DAILY QUEUE NUMBER GENERATION, MONITOR & SAFE DIRECTORY FUNCTIONS
-- ----------------------------------------------------------------------------

-- 4.1 Transactional, atomic daily queue number generator (Asia/Manila clinic date)
create or replace function public.generate_queue_entry(
  p_entry_type text,
  p_service_id uuid default null,
  p_queue_date date default null,
  p_appointment_id uuid default null,
  p_patient_id uuid default null,
  p_walkin_patient_name text default null,
  p_walkin_contact text default null,
  p_doctor_id uuid default null
)
returns public.queue_entries
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_id uuid := auth.uid();
  v_actor_role text := public.current_user_role();
  v_clinic_today date := (now() at time zone 'Asia/Manila')::date;
  v_queue_date date;
  v_seq integer;
  v_queue_number text;
  v_appt public.appointments%rowtype;
  v_entry public.queue_entries%rowtype;
  v_resolved_service_id uuid;
  v_resolved_patient_id uuid;
  v_resolved_doctor_id uuid;
begin
  if v_actor_id is null or v_actor_role is null then
    raise exception 'Unauthorized: active authenticated account required.';
  end if;

  if p_entry_type not in ('appointment', 'walk_in') then
    raise exception 'Invalid queue entry type.';
  end if;

  if p_entry_type = 'walk_in' then
    if v_actor_role not in ('staff', 'admin') then
      raise exception 'Only clinic staff or administrators can register walk-in patients.';
    end if;

    if p_appointment_id is not null or p_patient_id is not null then
      raise exception 'Walk-in queue entries cannot specify appointment or patient account IDs.';
    end if;

    if p_service_id is null then
      raise exception 'Clinic service is required for walk-in registration.';
    end if;

    if p_walkin_patient_name is null
      or char_length(trim(p_walkin_patient_name)) < 2
      or char_length(trim(p_walkin_patient_name)) > 100
    then
      raise exception 'Walk-in patient name must be between 2 and 100 characters.';
    end if;

    v_queue_date := coalesce(p_queue_date, v_clinic_today);
    if v_queue_date <> v_clinic_today then
      raise exception 'Walk-in queue entries can only be created for today (%).', v_clinic_today;
    end if;

    v_resolved_service_id := p_service_id;
    v_resolved_patient_id := null;
    v_resolved_doctor_id := p_doctor_id;

  else
    if p_appointment_id is null then
      raise exception 'Appointment ID is required for appointment queue check-in.';
    end if;

    if p_walkin_patient_name is not null or p_walkin_contact is not null then
      raise exception 'Walk-in fields are not permitted for appointment queue check-in.';
    end if;

    select * into v_appt
    from public.appointments
    where id = p_appointment_id
    for update;

    if not found then
      raise exception 'Appointment not found.';
    end if;

    -- Derive authoritative values from the locked appointment record
    v_resolved_service_id := v_appt.service_id;
    v_resolved_patient_id := v_appt.patient_id;
    v_queue_date := v_appt.appointment_date;

    -- Reject mismatched caller-supplied parameters
    if p_service_id is not null and p_service_id <> v_appt.service_id then
      raise exception 'Service ID does not match the appointment record.';
    end if;

    if p_patient_id is not null and p_patient_id <> v_appt.patient_id then
      raise exception 'Patient ID does not match the appointment record.';
    end if;

    if p_queue_date is not null and p_queue_date <> v_appt.appointment_date then
      raise exception 'Queue date must match the appointment date (%).', v_appt.appointment_date;
    end if;

    if v_appt.status <> 'confirmed' then
      raise exception 'Only confirmed appointments can be checked into the queue (current status: %).', v_appt.status;
    end if;

    if v_queue_date <> v_clinic_today then
      raise exception 'Appointments can only be checked in on their scheduled date (%).', v_clinic_today;
    end if;

    if v_actor_role = 'patient' then
      if v_appt.patient_id <> v_actor_id then
        raise exception 'You can only check in your own appointment.';
      end if;

      if p_doctor_id is not null and p_doctor_id is distinct from v_appt.doctor_id then
        raise exception 'Patients cannot assign or change the doctor during check-in.';
      end if;

      v_resolved_doctor_id := v_appt.doctor_id;
    elsif v_actor_role in ('staff', 'admin') then
      v_resolved_doctor_id := coalesce(p_doctor_id, v_appt.doctor_id);
    else
      raise exception 'Unauthorized role for appointment queue check-in.';
    end if;
  end if;

  if not exists (
    select 1 from public.services s where s.id = v_resolved_service_id and s.is_active = true
  ) then
    raise exception 'Selected clinic service is not available.';
  end if;

  if v_resolved_doctor_id is not null and not exists (
    select 1 from public.profiles d
    where d.id = v_resolved_doctor_id and d.role = 'doctor' and d.status = 'active'
  ) then
    raise exception 'Selected doctor is not active.';
  end if;

  -- Atomic daily counter increment (row-level lock per queue_date)
  insert into public.daily_queue_counters (queue_date, last_seq)
  values (v_queue_date, 1)
  on conflict (queue_date)
  do update set
    last_seq = public.daily_queue_counters.last_seq + 1,
    updated_at = now()
  returning last_seq into v_seq;

  v_queue_number := 'A-' || lpad(v_seq::text, 3, '0');

  insert into public.queue_entries (
    queue_date,
    queue_seq,
    queue_number,
    entry_type,
    appointment_id,
    patient_id,
    walkin_patient_name,
    walkin_contact,
    service_id,
    doctor_id,
    status,
    created_by
  )
  values (
    v_queue_date,
    v_seq,
    v_queue_number,
    p_entry_type,
    p_appointment_id,
    v_resolved_patient_id,
    case when p_entry_type = 'walk_in' then trim(p_walkin_patient_name) else null end,
    case when p_entry_type = 'walk_in' then nullif(trim(coalesce(p_walkin_contact, '')), '') else null end,
    v_resolved_service_id,
    v_resolved_doctor_id,
    'waiting',
    v_actor_id
  )
  returning * into v_entry;

  if p_entry_type = 'appointment' then
    update public.appointments
    set
      status = 'checked_in',
      doctor_id = coalesce(v_resolved_doctor_id, doctor_id)
    where id = p_appointment_id;
  end if;

  return v_entry;
end;
$$;

-- 4.2 Anonymized daily queue monitor summary (explicitly validates active caller)
create or replace function public.get_daily_queue_summary(
  p_queue_date date default null
)
returns table (
  currently_serving text,
  next_in_queue text,
  waiting_count bigint,
  completed_count bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_actor_role text := public.current_user_role();
  v_target_date date := coalesce(p_queue_date, (now() at time zone 'Asia/Manila')::date);
begin
  if auth.uid() is null or v_actor_role is null then
    raise exception 'Unauthorized: active authenticated account required.';
  end if;

  return query
  select
    (
      select q.queue_number
      from public.queue_entries q
      where q.queue_date = v_target_date
        and q.status in ('serving', 'in_progress')
      order by q.called_at desc nulls last, q.queue_seq asc
      limit 1
    ) as currently_serving,
    (
      select q.queue_number
      from public.queue_entries q
      where q.queue_date = v_target_date
        and q.status = 'waiting'
      order by q.queue_seq asc
      limit 1
    ) as next_in_queue,
    count(*) filter (where q.status = 'waiting') as waiting_count,
    count(*) filter (where q.status = 'completed') as completed_count
  from public.queue_entries q
  where q.queue_date = v_target_date;
end;
$$;

-- 4.3 Restricted active doctor directory (exposes only id and full_name, never email/username)
create or replace function public.list_active_doctors()
returns table (
  id uuid,
  full_name text
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_active_user() then
    raise exception 'Unauthorized: active authenticated account required.';
  end if;

  return query
  select p.id, p.full_name
  from public.profiles p
  where p.role = 'doctor'
    and p.status = 'active'
  order by p.full_name asc;
end;
$$;

-- ----------------------------------------------------------------------------
-- 5. ROW LEVEL SECURITY (RLS) POLICIES & EXPLICIT PRIVILEGE HARDENING
-- ----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.services enable row level security;
alter table public.clinic_schedules enable row level security;
alter table public.appointments enable row level security;
alter table public.queue_entries enable row level security;
alter table public.daily_queue_counters enable row level security;

-- 5.1 profiles policies
--     Patients can only read their own profile (use list_active_doctors() for doctor names).
--     Doctors can only read their own profile and profiles of patients assigned to them.
--     Inactive users can still read their own profile row so the app can display an inactive notice,
--     but cannot update their profile or access operational tables.
drop policy if exists "profiles_select_own_or_privileged" on public.profiles;
create policy "profiles_select_own_or_privileged"
  on public.profiles
  for select
  to authenticated
  using (
    id = auth.uid()
    or public.current_user_role() in ('admin', 'staff')
    or (
      public.current_user_role() = 'doctor'
      and (
        exists (
          select 1 from public.appointments a
          where a.patient_id = profiles.id and a.doctor_id = auth.uid()
        )
        or exists (
          select 1 from public.queue_entries q
          where q.patient_id = profiles.id and q.doctor_id = auth.uid()
        )
      )
    )
  );

drop policy if exists "profiles_update_own_or_admin" on public.profiles;
create policy "profiles_update_own_or_admin"
  on public.profiles
  for update
  to authenticated
  using (
    (id = auth.uid() and public.is_active_user())
    or public.current_user_role() = 'admin'
  )
  with check (
    (id = auth.uid() and public.is_active_user())
    or public.current_user_role() = 'admin'
  );

-- 5.2 services policies
drop policy if exists "services_select_active_or_staff_admin" on public.services;
create policy "services_select_active_or_staff_admin"
  on public.services
  for select
  to authenticated
  using (
    (public.is_active_user() and is_active = true)
    or public.current_user_role() in ('admin', 'staff')
  );

drop policy if exists "services_admin_manage" on public.services;
create policy "services_admin_manage"
  on public.services
  for all
  to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- 5.3 clinic_schedules policies
drop policy if exists "schedules_select_authenticated" on public.clinic_schedules;
create policy "schedules_select_authenticated"
  on public.clinic_schedules
  for select
  to authenticated
  using (public.is_active_user());

drop policy if exists "schedules_admin_manage" on public.clinic_schedules;
create policy "schedules_admin_manage"
  on public.clinic_schedules
  for all
  to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- 5.4 appointments policies (column immutability enforced by trg_guard_appointment_update)
drop policy if exists "appointments_select_by_role" on public.appointments;
create policy "appointments_select_by_role"
  on public.appointments
  for select
  to authenticated
  using (
    (public.current_user_role() = 'patient' and patient_id = auth.uid())
    or (public.current_user_role() = 'doctor' and doctor_id = auth.uid())
    or public.current_user_role() in ('staff', 'admin')
  );

drop policy if exists "appointments_insert_patient_or_staff" on public.appointments;
create policy "appointments_insert_patient_or_staff"
  on public.appointments
  for insert
  to authenticated
  with check (
    (
      public.current_user_role() = 'patient'
      and patient_id = auth.uid()
      and status = 'pending'
      and doctor_id is null
      and cancelled_reason is null
      and cancelled_by is null
      and cancelled_at is null
    )
    or public.current_user_role() in ('staff', 'admin')
  );

drop policy if exists "appointments_update_by_role" on public.appointments;
create policy "appointments_update_by_role"
  on public.appointments
  for update
  to authenticated
  using (
    (
      public.current_user_role() = 'patient'
      and patient_id = auth.uid()
      and status in ('pending', 'confirmed')
    )
    or (public.current_user_role() = 'doctor' and doctor_id = auth.uid())
    or public.current_user_role() in ('staff', 'admin')
  )
  with check (
    (
      public.current_user_role() = 'patient'
      and patient_id = auth.uid()
      and status = 'cancelled'
    )
    or (public.current_user_role() = 'doctor' and doctor_id = auth.uid())
    or public.current_user_role() in ('staff', 'admin')
  );

-- 5.5 queue_entries policies (inserts via atomic generate_queue_entry RPC;
--     column immutability & transitions enforced by trg_guard_queue_entry_update)
drop policy if exists "queue_entries_select_by_role" on public.queue_entries;
create policy "queue_entries_select_by_role"
  on public.queue_entries
  for select
  to authenticated
  using (
    (public.current_user_role() = 'patient' and patient_id = auth.uid())
    or (public.current_user_role() = 'doctor' and doctor_id = auth.uid())
    or public.current_user_role() in ('staff', 'admin')
  );

drop policy if exists "queue_entries_update_by_role" on public.queue_entries;
create policy "queue_entries_update_by_role"
  on public.queue_entries
  for update
  to authenticated
  using (
    (public.current_user_role() = 'doctor' and doctor_id = auth.uid())
    or public.current_user_role() in ('staff', 'admin')
  )
  with check (
    (public.current_user_role() = 'doctor' and doctor_id = auth.uid())
    or public.current_user_role() in ('staff', 'admin')
  );

-- 5.6 Explicit privilege hardening (least-privilege table & function grants)
revoke all on table public.daily_queue_counters from public, anon, authenticated;
revoke all on table public.profiles from public, anon, authenticated;
revoke all on table public.services from public, anon, authenticated;
revoke all on table public.clinic_schedules from public, anon, authenticated;
revoke all on table public.appointments from public, anon, authenticated;
revoke all on table public.queue_entries from public, anon, authenticated;

grant select, update on table public.profiles to authenticated;
grant select, insert, update, delete on table public.services to authenticated;
grant select, insert, update, delete on table public.clinic_schedules to authenticated;
grant select, insert, update on table public.appointments to authenticated;
grant select, update on table public.queue_entries to authenticated;

revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.sync_auth_user_email() from public, anon, authenticated;
revoke all on function public.guard_profile_changes() from public, anon, authenticated;
revoke all on function public.guard_appointment_update() from public, anon, authenticated;
revoke all on function public.guard_queue_entry_update() from public, anon, authenticated;

revoke all on function public.current_user_role() from public, anon;
grant execute on function public.current_user_role() to authenticated;

revoke all on function public.is_active_user() from public, anon;
grant execute on function public.is_active_user() to authenticated;

revoke all on function public.is_active_doctor(uuid) from public, anon;
grant execute on function public.is_active_doctor(uuid) to authenticated;

revoke all on function public.generate_queue_entry(text, uuid, date, uuid, uuid, text, text, uuid) from public, anon;
grant execute on function public.generate_queue_entry(text, uuid, date, uuid, uuid, text, text, uuid) to authenticated;

revoke all on function public.get_daily_queue_summary(date) from public, anon;
grant execute on function public.get_daily_queue_summary(date) to authenticated;

revoke all on function public.list_active_doctors() from public, anon;
grant execute on function public.list_active_doctors() to authenticated;

-- ----------------------------------------------------------------------------
-- 6. DEFAULT REFERENCE SEED DATA (IDEMPOTENT)
-- ----------------------------------------------------------------------------

insert into public.services (name, description, duration_minutes, is_active)
values
  ('General Consultation', 'Basic outpatient medical consultation and assessment.', 20, true),
  ('Medical Checkup', 'General health screening and physical examination.', 30, true),
  ('Follow-up Consultation', 'Follow-up review for a previous clinic visit.', 15, true)
on conflict (name) do nothing;

insert into public.clinic_schedules (day_of_week, opening_time, closing_time, is_open)
values
  (0, '08:00', '12:00', false), -- Sunday (Closed)
  (1, '08:00', '17:00', true),  -- Monday
  (2, '08:00', '17:00', true),  -- Tuesday
  (3, '08:00', '17:00', true),  -- Wednesday
  (4, '08:00', '17:00', true),  -- Thursday
  (5, '08:00', '17:00', true),  -- Friday
  (6, '08:00', '12:00', true)   -- Saturday
on conflict (day_of_week) do nothing;
