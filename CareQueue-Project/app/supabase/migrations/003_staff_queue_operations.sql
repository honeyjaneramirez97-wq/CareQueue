-- ============================================================================
-- CareQueue - Atomic Staff Queue Operations & Appointment Status Sync
-- Migration: 003_staff_queue_operations.sql
-- Prerequisites: 001_initial_schema.sql, 002_patient_booking_rules.sql
-- Clinic Timezone: Asia/Manila (UTC+8)
--
-- Scope (Purely Additive):
--   1. call_next_queue_entry(): Race-free atomic "Call Next Patient" for
--      active clinic staff/admin using FOR UPDATE SKIP LOCKED.
--   2. update_queue_entry_status(): Transactional queue status update that
--      atomically synchronizes linked appointment statuses (in_progress,
--      completed, cancelled) so Patient, Staff, and Doctor views stay aligned.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. ATOMIC "CALL NEXT PATIENT" RPC
-- ----------------------------------------------------------------------------

create or replace function public.call_next_queue_entry(
  p_queue_date date default null
)
returns public.queue_entries
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_id uuid := auth.uid();
  v_actor_role text := public.current_user_role();
  v_target_date date := coalesce(p_queue_date, (now() at time zone 'Asia/Manila')::date);
  v_next public.queue_entries%rowtype;
  v_updated public.queue_entries%rowtype;
begin
  if v_actor_id is null or v_actor_role is null then
    raise exception 'Unauthorized: active authenticated account required.';
  end if;

  if v_actor_role not in ('staff', 'admin') then
    raise exception 'Only clinic staff or administrators can call the next patient.';
  end if;

  -- Atomically lock the earliest waiting ticket for the date (prevents double-calling)
  select * into v_next
  from public.queue_entries q
  where q.queue_date = v_target_date
    and q.status = 'waiting'
  order by q.queue_seq asc
  for update skip locked
  limit 1;

  if not found then
    raise exception 'There are no waiting patients in the queue for %.', v_target_date;
  end if;

  update public.queue_entries
  set
    status = 'serving',
    called_at = coalesce(called_at, now())
  where id = v_next.id
  returning * into v_updated;

  return v_updated;
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. TRANSACTIONAL QUEUE STATUS UPDATE + LINKED APPOINTMENT SYNC RPC
-- ----------------------------------------------------------------------------

create or replace function public.update_queue_entry_status(
  p_queue_entry_id uuid,
  p_status text,
  p_consultation_notes text default null
)
returns public.queue_entries
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_id uuid := auth.uid();
  v_actor_role text := public.current_user_role();
  v_entry public.queue_entries%rowtype;
  v_updated public.queue_entries%rowtype;
  v_clean_notes text;
begin
  if v_actor_id is null or v_actor_role is null then
    raise exception 'Unauthorized: active authenticated account required.';
  end if;

  if p_queue_entry_id is null then
    raise exception 'Queue entry ID is required.';
  end if;

  if p_status not in ('waiting', 'serving', 'in_progress', 'completed', 'skipped', 'cancelled') then
    raise exception 'Invalid queue status: %.', coalesce(p_status, 'null');
  end if;

  if p_consultation_notes is not null then
    v_clean_notes := nullif(trim(p_consultation_notes), '');
    if v_clean_notes is not null and char_length(v_clean_notes) > 1000 then
      raise exception 'Consultation notes must not exceed 1000 characters.';
    end if;
  end if;

  select * into v_entry
  from public.queue_entries
  where id = p_queue_entry_id
  for update;

  if not found then
    raise exception 'Queue entry not found.';
  end if;

  if v_actor_role = 'doctor' then
    if v_entry.doctor_id is distinct from v_actor_id then
      raise exception 'Doctors can only update queue entries assigned to them.';
    end if;

    if v_entry.status not in ('waiting', 'serving', 'in_progress')
      or p_status not in ('in_progress', 'completed')
    then
      raise exception 'Invalid consultation status transition from % to %.', v_entry.status, p_status;
    end if;
  elsif v_actor_role in ('staff', 'admin') then
    if v_entry.status in ('completed', 'cancelled') and p_status <> v_entry.status then
      raise exception 'Completed or cancelled queue entries cannot be reopened.';
    end if;
  else
    raise exception 'Unauthorized role for updating queue status.';
  end if;

  update public.queue_entries
  set
    status = p_status,
    consultation_notes = case
      when p_consultation_notes is not null then v_clean_notes
      else consultation_notes
    end,
    called_at = case
      when p_status in ('serving', 'in_progress') and called_at is null then now()
      else called_at
    end,
    completed_at = case
      when p_status = 'completed' and completed_at is null then now()
      else completed_at
    end
  where id = v_entry.id
  returning * into v_updated;

  -- Synchronize linked appointment record when present
  if v_entry.appointment_id is not null then
    if p_status = 'in_progress' then
      update public.appointments
      set status = 'in_progress'
      where id = v_entry.appointment_id
        and status in ('confirmed', 'checked_in');
    elsif p_status = 'completed' then
      update public.appointments
      set status = 'completed'
      where id = v_entry.appointment_id
        and status in ('confirmed', 'checked_in', 'in_progress');
    elsif p_status = 'cancelled' and v_actor_role in ('staff', 'admin') then
      update public.appointments
      set
        status = 'cancelled',
        cancelled_by = coalesce(cancelled_by, v_actor_id),
        cancelled_at = coalesce(cancelled_at, now())
      where id = v_entry.appointment_id
        and status in ('pending', 'confirmed', 'checked_in', 'in_progress');
    end if;
  end if;

  return v_updated;
end;
$$;

-- ----------------------------------------------------------------------------
-- 3. EXPLICIT PRIVILEGE HARDENING
-- ----------------------------------------------------------------------------

revoke all on function public.call_next_queue_entry(date) from public, anon;
grant execute on function public.call_next_queue_entry(date) to authenticated;

revoke all on function public.update_queue_entry_status(uuid, text, text) from public, anon;
grant execute on function public.update_queue_entry_status(uuid, text, text) to authenticated;
