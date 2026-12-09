-- 0003_rpc_functions.sql
-- Atomic, Transactional Business Logic & Aggregation RPCs
-- All financial, status, and attendance mutations run inside PostgreSQL transactions
-- with explicit authorization, row locking (FOR UPDATE), and idempotency guarantees.

-- ---------------------------------------------------------------------------
-- Helper: Current business date in configured shop timezone
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.shop_business_date(p_ts TIMESTAMPTZ DEFAULT now())
RETURNS DATE
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (p_ts AT TIME ZONE COALESCE((SELECT timezone FROM public.shop_settings WHERE id = true), 'UTC'))::date;
$$;

-- ---------------------------------------------------------------------------
-- 1. Create Wash Job (Atomic with Historical Price Snapshots)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_wash_job(
  p_customer_id UUID,
  p_vehicle_id UUID,
  p_service_items JSONB, -- Array of { "service_id": uuid, "quantity": int }
  p_assigned_staff_id UUID DEFAULT NULL,
  p_priority public.wash_job_priority DEFAULT 'normal',
  p_discount_amount NUMERIC DEFAULT 0.00,
  p_notes TEXT DEFAULT NULL,
  p_scheduled_for TIMESTAMPTZ DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_job_id UUID;
  v_job_number TEXT;
  v_tax_rate NUMERIC(5,2);
  v_subtotal NUMERIC(12,2) := 0.00;
  v_discount NUMERIC(12,2) := ROUND(COALESCE(p_discount_amount, 0.00), 2);
  v_tax NUMERIC(12,2) := 0.00;
  v_total NUMERIC(12,2) := 0.00;
  v_item JSONB;
  v_service RECORD;
  v_qty INTEGER;
  v_line_total NUMERIC(12,2);
  v_today_str TEXT;
  v_seq BIGINT;
BEGIN
  IF v_actor_id IS NULL OR NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Unauthorized or inactive account' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_service_items IS NULL OR jsonb_typeof(p_service_items) <> 'array' OR jsonb_array_length(p_service_items) = 0 THEN
    RAISE EXCEPTION 'At least one service must be selected' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF v_discount < 0 THEN
    RAISE EXCEPTION 'Discount cannot be negative' USING ERRCODE = 'check_violation';
  END IF;

  -- Verify customer & vehicle match and are active
  IF NOT EXISTS (
    SELECT 1 FROM public.customers WHERE id = p_customer_id AND is_archived = false
  ) THEN
    RAISE EXCEPTION 'Customer not found or archived' USING ERRCODE = 'foreign_key_violation';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.vehicles
    WHERE id = p_vehicle_id AND customer_id = p_customer_id AND is_archived = false
  ) THEN
    RAISE EXCEPTION 'Vehicle not found for this customer or archived' USING ERRCODE = 'foreign_key_violation';
  END IF;

  IF p_assigned_staff_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.staff_profiles WHERE id = p_assigned_staff_id AND is_active = true
  ) THEN
    RAISE EXCEPTION 'Assigned staff member is inactive or missing' USING ERRCODE = 'foreign_key_violation';
  END IF;

  SELECT COALESCE(tax_rate_pct, 0.00) INTO v_tax_rate
  FROM public.shop_settings WHERE id = true;
  v_tax_rate := COALESCE(v_tax_rate, 0.00);

  -- Compute subtotal using authoritative service catalog prices
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_service_items)
  LOOP
    v_qty := COALESCE((v_item->>'quantity')::integer, 1);
    IF v_qty <= 0 OR v_qty > 50 THEN
      RAISE EXCEPTION 'Invalid service quantity: %', v_qty USING ERRCODE = 'check_violation';
    END IF;

    SELECT id, name, base_price INTO v_service
    FROM public.services
    WHERE id = (v_item->>'service_id')::uuid
      AND is_active = true;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Service % not found or inactive', v_item->>'service_id' USING ERRCODE = 'foreign_key_violation';
    END IF;

    v_line_total := ROUND(v_service.base_price * v_qty, 2);
    v_subtotal := v_subtotal + v_line_total;
  END LOOP;

  IF v_discount > v_subtotal THEN
    RAISE EXCEPTION 'Discount (%) cannot exceed subtotal (%)', v_discount, v_subtotal
      USING ERRCODE = 'check_violation';
  END IF;

  -- Only manager/owner can apply a discount > 25% of subtotal
  IF v_subtotal > 0 AND v_discount > ROUND(v_subtotal * 0.25, 2) AND NOT public.is_manager_or_owner() THEN
    RAISE EXCEPTION 'Discounts above 25%% require manager or owner approval'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  v_tax := ROUND((v_subtotal - v_discount) * (v_tax_rate / 100.0), 2);
  v_total := ROUND((v_subtotal - v_discount) + v_tax, 2);

  v_today_str := to_char(public.shop_business_date(), 'YYYYMMDD');
  v_seq := nextval('public.wash_job_daily_seq');
  v_job_number := format('HG-%s-%s', v_today_str, lpad(v_seq::text, 4, '0'));

  INSERT INTO public.wash_jobs (
    job_number,
    customer_id,
    vehicle_id,
    assigned_staff_id,
    status,
    priority,
    subtotal_amount,
    discount_amount,
    tax_amount,
    total_amount,
    notes,
    scheduled_for,
    created_by
  ) VALUES (
    v_job_number,
    p_customer_id,
    p_vehicle_id,
    p_assigned_staff_id,
    'queued',
    COALESCE(p_priority, 'normal'),
    v_subtotal,
    v_discount,
    v_tax,
    v_total,
    NULLIF(trim(COALESCE(p_notes, '')), ''),
    p_scheduled_for,
    v_actor_id
  )
  RETURNING id INTO v_job_id;

  -- Snapshot service items into wash_job_items
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_service_items)
  LOOP
    v_qty := COALESCE((v_item->>'quantity')::integer, 1);
    SELECT id, name, base_price INTO v_service
    FROM public.services
    WHERE id = (v_item->>'service_id')::uuid;

    INSERT INTO public.wash_job_items (
      wash_job_id,
      service_id,
      service_name_snapshot,
      unit_price_snapshot,
      quantity,
      line_total
    ) VALUES (
      v_job_id,
      v_service.id,
      v_service.name,
      v_service.base_price,
      v_qty,
      ROUND(v_service.base_price * v_qty, 2)
    );
  END LOOP;

  INSERT INTO public.wash_job_status_history (
    wash_job_id,
    from_status,
    to_status,
    changed_by,
    note
  ) VALUES (
    v_job_id,
    NULL,
    'queued',
    v_actor_id,
    'Wash job created'
  );

  RETURN v_job_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Transition Wash Job Status (Row Locked + Role Guarded + Audit Trail)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.transition_wash_job_status(
  p_wash_job_id UUID,
  p_next_status public.wash_job_status,
  p_note TEXT DEFAULT NULL,
  p_assigned_staff_id UUID DEFAULT NULL
)
RETURNS public.wash_jobs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_job public.wash_jobs;
  v_prev_status public.wash_job_status;
  v_now TIMESTAMPTZ := timezone('utc', now());
BEGIN
  IF v_actor_id IS NULL OR NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Unauthorized or inactive account' USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_job
  FROM public.wash_jobs
  WHERE id = p_wash_job_id AND is_archived = false
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Wash job not found' USING ERRCODE = 'no_data_found';
  END IF;

  v_prev_status := v_job.status;

  IF p_next_status = 'cancelled' AND NOT public.is_manager_or_owner() AND v_prev_status <> 'queued' THEN
    RAISE EXCEPTION 'Only managers or owners can cancel jobs already in progress'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_next_status = 'cancelled' AND v_job.paid_amount > 0 THEN
    RAISE EXCEPTION 'Void existing payments before cancelling a paid wash job'
      USING ERRCODE = 'check_violation';
  END IF;

  UPDATE public.wash_jobs
  SET
    status = p_next_status,
    assigned_staff_id = COALESCE(p_assigned_staff_id, assigned_staff_id),
    started_at = CASE WHEN p_next_status = 'in_progress' AND started_at IS NULL THEN v_now ELSE started_at END,
    completed_at = CASE WHEN p_next_status = 'ready' AND completed_at IS NULL THEN v_now ELSE completed_at END,
    delivered_at = CASE WHEN p_next_status = 'delivered' THEN v_now ELSE delivered_at END,
    cancelled_at = CASE WHEN p_next_status = 'cancelled' THEN v_now ELSE cancelled_at END,
    cancel_reason = CASE WHEN p_next_status = 'cancelled' THEN NULLIF(trim(COALESCE(p_note, '')), '') ELSE cancel_reason END
  WHERE id = p_wash_job_id
  RETURNING * INTO v_job;

  INSERT INTO public.wash_job_status_history (
    wash_job_id,
    from_status,
    to_status,
    changed_by,
    note
  ) VALUES (
    p_wash_job_id,
    v_prev_status,
    p_next_status,
    v_actor_id,
    NULLIF(trim(COALESCE(p_note, '')), '')
  );

  RETURN v_job;
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. Record Payment (Idempotent + Concurrent-Safe Row Locking)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_payment(
  p_wash_job_id UUID,
  p_amount NUMERIC,
  p_method public.payment_method,
  p_idempotency_key TEXT,
  p_reference_number TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT NULL
)
RETURNS public.payments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_existing public.payments;
  v_job public.wash_jobs;
  v_amount NUMERIC(12,2) := ROUND(COALESCE(p_amount, 0.00), 2);
  v_remaining NUMERIC(12,2);
  v_new_paid NUMERIC(12,2);
  v_new_status public.payment_status;
  v_payment public.payments;
BEGIN
  IF v_actor_id IS NULL OR NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Unauthorized or inactive account' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_idempotency_key IS NULL OR char_length(trim(p_idempotency_key)) < 8 THEN
    RAISE EXCEPTION 'Valid idempotency key is required' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF v_amount <= 0 THEN
    RAISE EXCEPTION 'Payment amount must be greater than zero' USING ERRCODE = 'check_violation';
  END IF;

  -- Idempotency check: return prior confirmed payment if same key retried
  SELECT * INTO v_existing
  FROM public.payments
  WHERE idempotency_key = trim(p_idempotency_key);

  IF FOUND THEN
    IF v_existing.wash_job_id <> p_wash_job_id OR v_existing.amount <> v_amount THEN
      RAISE EXCEPTION 'Idempotency key already used with different payment parameters'
        USING ERRCODE = 'unique_violation';
    END IF;
    RETURN v_existing;
  END IF;

  -- Lock wash job row to prevent concurrent overpayment race conditions
  SELECT * INTO v_job
  FROM public.wash_jobs
  WHERE id = p_wash_job_id AND is_archived = false
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Wash job not found' USING ERRCODE = 'no_data_found';
  END IF;

  IF v_job.status = 'cancelled' THEN
    RAISE EXCEPTION 'Cannot record payment on a cancelled wash job' USING ERRCODE = 'check_violation';
  END IF;

  v_remaining := ROUND(v_job.total_amount - v_job.paid_amount, 2);
  IF v_amount > v_remaining THEN
    RAISE EXCEPTION 'Payment amount (%) exceeds remaining balance (%)', v_amount, v_remaining
      USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO public.payments (
    wash_job_id,
    idempotency_key,
    amount,
    method,
    reference_number,
    notes,
    received_by
  ) VALUES (
    p_wash_job_id,
    trim(p_idempotency_key),
    v_amount,
    p_method,
    NULLIF(trim(COALESCE(p_reference_number, '')), ''),
    NULLIF(trim(COALESCE(p_notes, '')), ''),
    v_actor_id
  )
  RETURNING * INTO v_payment;

  v_new_paid := ROUND(v_job.paid_amount + v_amount, 2);
  v_new_status := CASE
    WHEN v_new_paid >= v_job.total_amount THEN 'paid'::public.payment_status
    WHEN v_new_paid > 0 THEN 'partial'::public.payment_status
    ELSE 'unpaid'::public.payment_status
  END;

  UPDATE public.wash_jobs
  SET
    paid_amount = v_new_paid,
    payment_status = v_new_status
  WHERE id = p_wash_job_id;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_actor_id,
    'payment_recorded',
    'payment',
    v_payment.id,
    jsonb_build_object(
      'wash_job_id', p_wash_job_id,
      'amount', v_amount,
      'method', p_method,
      'new_payment_status', v_new_status
    )
  );

  RETURN v_payment;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Void Payment (Manager/Owner Only + Balance Recalculation)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.void_payment(
  p_payment_id UUID,
  p_reason TEXT
)
RETURNS public.payments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_payment public.payments;
  v_job public.wash_jobs;
  v_total_paid NUMERIC(12,2);
  v_new_status public.payment_status;
BEGIN
  IF v_actor_id IS NULL OR NOT public.is_manager_or_owner() THEN
    RAISE EXCEPTION 'Only managers or owners can void payments' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_reason IS NULL OR char_length(trim(p_reason)) < 3 THEN
    RAISE EXCEPTION 'A void reason (at least 3 characters) is required' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  SELECT * INTO v_payment
  FROM public.payments
  WHERE id = p_payment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment not found' USING ERRCODE = 'no_data_found';
  END IF;

  IF v_payment.is_voided THEN
    RAISE EXCEPTION 'Payment is already voided' USING ERRCODE = 'check_violation';
  END IF;

  SELECT * INTO v_job
  FROM public.wash_jobs
  WHERE id = v_payment.wash_job_id
  FOR UPDATE;

  UPDATE public.payments
  SET
    is_voided = true,
    void_reason = trim(p_reason),
    voided_by = v_actor_id,
    voided_at = timezone('utc', now())
  WHERE id = p_payment_id
  RETURNING * INTO v_payment;

  SELECT COALESCE(SUM(amount), 0.00) INTO v_total_paid
  FROM public.payments
  WHERE wash_job_id = v_job.id AND is_voided = false;

  v_new_status := CASE
    WHEN v_total_paid >= v_job.total_amount AND v_job.total_amount > 0 THEN 'paid'::public.payment_status
    WHEN v_total_paid > 0 THEN 'partial'::public.payment_status
    ELSE 'unpaid'::public.payment_status
  END;

  UPDATE public.wash_jobs
  SET
    paid_amount = ROUND(v_total_paid, 2),
    payment_status = v_new_status
  WHERE id = v_job.id;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_actor_id,
    'payment_voided',
    'payment',
    v_payment.id,
    jsonb_build_object(
      'wash_job_id', v_job.id,
      'amount', v_payment.amount,
      'reason', trim(p_reason)
    )
  );

  RETURN v_payment;
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. Staff Attendance (Server-Generated Timestamps & Correction Audit Trail)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.clock_in_staff(p_notes TEXT DEFAULT NULL)
RETURNS public.attendance_records
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_now TIMESTAMPTZ := timezone('utc', now());
  v_work_date DATE := public.shop_business_date(v_now);
  v_record public.attendance_records;
BEGIN
  IF v_actor_id IS NULL OR NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Unauthorized or inactive account' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.attendance_records
    WHERE staff_id = v_actor_id AND check_out_at IS NULL
  ) THEN
    RAISE EXCEPTION 'You already have an open shift. Please clock out first.'
      USING ERRCODE = 'unique_violation';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.attendance_records
    WHERE staff_id = v_actor_id AND work_date = v_work_date
  ) THEN
    RAISE EXCEPTION 'Attendance already recorded for today (%). Ask a manager for a correction if needed.', v_work_date
      USING ERRCODE = 'unique_violation';
  END IF;

  INSERT INTO public.attendance_records (
    staff_id,
    work_date,
    check_in_at,
    status,
    notes
  ) VALUES (
    v_actor_id,
    v_work_date,
    v_now,
    'checked_in',
    NULLIF(trim(COALESCE(p_notes, '')), '')
  )
  RETURNING * INTO v_record;

  RETURN v_record;
END;
$$;

CREATE OR REPLACE FUNCTION public.clock_out_staff(p_notes TEXT DEFAULT NULL)
RETURNS public.attendance_records
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_now TIMESTAMPTZ := timezone('utc', now());
  v_record public.attendance_records;
  v_minutes INTEGER;
BEGIN
  IF v_actor_id IS NULL OR NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Unauthorized or inactive account' USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_record
  FROM public.attendance_records
  WHERE staff_id = v_actor_id AND check_out_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No active check-in found to clock out from' USING ERRCODE = 'no_data_found';
  END IF;

  v_minutes := GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (v_now - v_record.check_in_at)) / 60.0)::integer);

  UPDATE public.attendance_records
  SET
    check_out_at = v_now,
    worked_minutes = v_minutes,
    status = 'checked_out',
    notes = COALESCE(NULLIF(trim(COALESCE(p_notes, '')), ''), notes)
  WHERE id = v_record.id
  RETURNING * INTO v_record;

  RETURN v_record;
END;
$$;

CREATE OR REPLACE FUNCTION public.correct_attendance(
  p_attendance_id UUID,
  p_new_check_in TIMESTAMPTZ,
  p_new_check_out TIMESTAMPTZ,
  p_reason TEXT
)
RETURNS public.attendance_records
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_record public.attendance_records;
  v_minutes INTEGER;
BEGIN
  IF v_actor_id IS NULL OR NOT public.is_manager_or_owner() THEN
    RAISE EXCEPTION 'Only managers or owners can correct attendance records'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_reason IS NULL OR char_length(trim(p_reason)) < 3 THEN
    RAISE EXCEPTION 'Correction reason is required' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF p_new_check_out IS NOT NULL AND p_new_check_out <= p_new_check_in THEN
    RAISE EXCEPTION 'Check-out time must be after check-in time' USING ERRCODE = 'check_violation';
  END IF;

  SELECT * INTO v_record
  FROM public.attendance_records
  WHERE id = p_attendance_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Attendance record not found' USING ERRCODE = 'no_data_found';
  END IF;

  INSERT INTO public.attendance_audit_logs (
    attendance_id,
    corrected_by,
    previous_check_in,
    previous_check_out,
    new_check_in,
    new_check_out,
    reason
  ) VALUES (
    v_record.id,
    v_actor_id,
    v_record.check_in_at,
    v_record.check_out_at,
    p_new_check_in,
    p_new_check_out,
    trim(p_reason)
  );

  v_minutes := CASE
    WHEN p_new_check_out IS NULL THEN NULL
    ELSE GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (p_new_check_out - p_new_check_in)) / 60.0)::integer)
  END;

  UPDATE public.attendance_records
  SET
    check_in_at = p_new_check_in,
    check_out_at = p_new_check_out,
    worked_minutes = v_minutes,
    status = 'corrected'
  WHERE id = v_record.id
  RETURNING * INTO v_record;

  RETURN v_record;
END;
$$;

-- ---------------------------------------------------------------------------
-- 5b. Owner/Manager Daily Attendance Marking for Managers & Staff
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.mark_staff_attendance(
  p_staff_id UUID,
  p_action TEXT, -- 'check_in' | 'check_out' | 'present_full_day' | 'half_day' | 'absent'
  p_work_date DATE DEFAULT NULL,
  p_notes TEXT DEFAULT NULL
)
RETURNS public.attendance_records
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_target public.staff_profiles;
  v_now TIMESTAMPTZ := timezone('utc', now());
  v_tz TEXT;
  v_work_date DATE;
  v_record public.attendance_records;
  v_check_in TIMESTAMPTZ;
  v_check_out TIMESTAMPTZ;
  v_minutes INTEGER;
BEGIN
  IF v_actor_id IS NULL OR NOT public.is_manager_or_owner() THEN
    RAISE EXCEPTION 'Only owners or managers can mark team attendance'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_target
  FROM public.staff_profiles
  WHERE id = p_staff_id AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Active staff or manager profile not found' USING ERRCODE = 'no_data_found';
  END IF;

  -- Managers can only mark staff; owners can mark both managers and staff
  IF NOT public.is_owner() AND v_target.role <> 'staff' THEN
    RAISE EXCEPTION 'Only the owner can mark attendance for managers or owners'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT COALESCE(timezone, 'UTC') INTO v_tz FROM public.shop_settings WHERE id = true;
  v_tz := COALESCE(v_tz, 'UTC');
  v_work_date := COALESCE(p_work_date, public.shop_business_date(v_now));

  SELECT * INTO v_record
  FROM public.attendance_records
  WHERE staff_id = p_staff_id AND work_date = v_work_date
  FOR UPDATE;

  IF p_action = 'check_in' THEN
    IF FOUND AND v_record.status <> 'absent' THEN
      RAISE EXCEPTION 'Attendance already exists for % on %', v_target.full_name, v_work_date
        USING ERRCODE = 'unique_violation';
    END IF;

    v_check_in := CASE
      WHEN v_work_date = public.shop_business_date(v_now) THEN v_now
      ELSE ((v_work_date::text || ' 09:00:00')::timestamp AT TIME ZONE v_tz)
    END;

    IF FOUND THEN
      UPDATE public.attendance_records
      SET
        check_in_at = v_check_in,
        check_out_at = NULL,
        worked_minutes = NULL,
        status = 'checked_in',
        notes = NULLIF(trim(COALESCE(p_notes, '')), '')
      WHERE id = v_record.id
      RETURNING * INTO v_record;
    ELSE
      INSERT INTO public.attendance_records (staff_id, work_date, check_in_at, status, notes)
      VALUES (p_staff_id, v_work_date, v_check_in, 'checked_in', NULLIF(trim(COALESCE(p_notes, '')), ''))
      RETURNING * INTO v_record;
    END IF;

  ELSIF p_action = 'check_out' THEN
    IF NOT FOUND OR v_record.check_out_at IS NOT NULL THEN
      RAISE EXCEPTION 'No open check-in found for % on %', v_target.full_name, v_work_date
        USING ERRCODE = 'no_data_found';
    END IF;

    v_check_out := GREATEST(v_now, v_record.check_in_at + interval '1 minute');
    v_minutes := GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (v_check_out - v_record.check_in_at)) / 60.0)::integer);

    UPDATE public.attendance_records
    SET
      check_out_at = v_check_out,
      worked_minutes = v_minutes,
      status = 'checked_out',
      notes = COALESCE(NULLIF(trim(COALESCE(p_notes, '')), ''), notes)
    WHERE id = v_record.id
    RETURNING * INTO v_record;

  ELSIF p_action IN ('present_full_day', 'half_day', 'absent') THEN
    v_check_in := ((v_work_date::text || ' 09:00:00')::timestamp AT TIME ZONE v_tz);
    IF p_action = 'present_full_day' THEN
      v_check_out := v_check_in + interval '8 hours';
      v_minutes := 480;
    ELSIF p_action = 'half_day' THEN
      v_check_out := v_check_in + interval '4 hours';
      v_minutes := 240;
    ELSE
      v_check_out := v_check_in;
      v_minutes := 0;
    END IF;

    IF FOUND THEN
      INSERT INTO public.attendance_audit_logs (
        attendance_id, corrected_by, previous_check_in, previous_check_out,
        new_check_in, new_check_out, reason
      ) VALUES (
        v_record.id, v_actor_id, v_record.check_in_at, v_record.check_out_at,
        v_check_in, v_check_out, COALESCE(NULLIF(trim(COALESCE(p_notes, '')), ''), 'Updated via daily roll call: ' || p_action)
      );

      UPDATE public.attendance_records
      SET
        check_in_at = v_check_in,
        check_out_at = v_check_out,
        worked_minutes = v_minutes,
        status = CASE WHEN p_action = 'absent' THEN 'absent'::public.attendance_status ELSE 'checked_out'::public.attendance_status END,
        notes = COALESCE(NULLIF(trim(COALESCE(p_notes, '')), ''), p_action)
      WHERE id = v_record.id
      RETURNING * INTO v_record;
    ELSE
      INSERT INTO public.attendance_records (
        staff_id, work_date, check_in_at, check_out_at, worked_minutes, status, notes
      ) VALUES (
        p_staff_id, v_work_date, v_check_in, v_check_out, v_minutes,
        CASE WHEN p_action = 'absent' THEN 'absent'::public.attendance_status ELSE 'checked_out'::public.attendance_status END,
        COALESCE(NULLIF(trim(COALESCE(p_notes, '')), ''), p_action)
      )
      RETURNING * INTO v_record;
    END IF;
  ELSE
    RAISE EXCEPTION 'Unsupported attendance action: %', p_action USING ERRCODE = 'invalid_parameter_value';
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_actor_id,
    'attendance_marked',
    'attendance_record',
    v_record.id,
    jsonb_build_object('staff_id', p_staff_id, 'work_date', v_work_date, 'mark_action', p_action)
  );

  RETURN v_record;
END;
$$;

-- ---------------------------------------------------------------------------
-- 6. Staff Account Management (Owner Only + Self-Lockout Guard)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_staff_account(
  p_staff_id UUID,
  p_role public.user_role,
  p_is_active BOOLEAN,
  p_hourly_rate NUMERIC DEFAULT NULL
)
RETURNS public.staff_profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_profile public.staff_profiles;
BEGIN
  IF v_actor_id IS NULL OR NOT public.is_owner() THEN
    RAISE EXCEPTION 'Only the owner can modify staff roles or account status'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_staff_id = v_actor_id AND (p_is_active = false OR p_role <> 'owner') THEN
    RAISE EXCEPTION 'Owners cannot deactivate or demote their own account'
      USING ERRCODE = 'check_violation';
  END IF;

  UPDATE public.staff_profiles
  SET
    role = p_role,
    is_active = p_is_active
  WHERE id = p_staff_id
  RETURNING * INTO v_profile;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Staff profile not found' USING ERRCODE = 'no_data_found';
  END IF;

  IF p_hourly_rate IS NOT NULL THEN
    INSERT INTO public.staff_compensation (staff_id, hourly_rate, updated_by)
    VALUES (p_staff_id, ROUND(p_hourly_rate, 2), v_actor_id)
    ON CONFLICT (staff_id) DO UPDATE
    SET hourly_rate = EXCLUDED.hourly_rate, updated_by = v_actor_id;
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_actor_id,
    'staff_account_updated',
    'staff_profile',
    p_staff_id,
    jsonb_build_object('role', p_role, 'is_active', p_is_active)
  );

  RETURN v_profile;
END;
$$;

-- Link an existing Supabase Auth user (created in Supabase Auth Dashboard) as Manager or Staff
CREATE OR REPLACE FUNCTION public.link_staff_profile_by_email(
  p_email TEXT,
  p_full_name TEXT,
  p_role public.user_role DEFAULT 'staff',
  p_phone TEXT DEFAULT NULL,
  p_hourly_rate NUMERIC DEFAULT NULL
)
RETURNS public.staff_profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_email TEXT := lower(trim(COALESCE(p_email, '')));
  v_full_name TEXT := trim(COALESCE(p_full_name, ''));
  v_auth_user_id UUID;
  v_profile public.staff_profiles;
BEGIN
  IF v_actor_id IS NULL OR NOT public.is_owner() THEN
    RAISE EXCEPTION 'Only the owner can add managers or staff'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF v_email = '' OR position('@' IN v_email) = 0 THEN
    RAISE EXCEPTION 'Valid email address is required' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF char_length(v_full_name) < 2 THEN
    RAISE EXCEPTION 'Full name must be at least 2 characters' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF p_role NOT IN ('manager', 'staff') THEN
    RAISE EXCEPTION 'Role must be manager or staff' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  SELECT id INTO v_auth_user_id
  FROM auth.users
  WHERE lower(email) = v_email
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No Auth user found with email %. Create the user in Supabase Authentication -> Users first, or deploy the staff-admin Edge Function.', v_email
      USING ERRCODE = 'no_data_found';
  END IF;

  IF v_auth_user_id = v_actor_id THEN
    RAISE EXCEPTION 'Cannot overwrite your own owner account role' USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO public.staff_profiles (id, full_name, email, phone, role, is_active)
  VALUES (v_auth_user_id, v_full_name, v_email, NULLIF(trim(COALESCE(p_phone, '')), ''), p_role, true)
  ON CONFLICT (id) DO UPDATE
  SET
    full_name = EXCLUDED.full_name,
    phone = COALESCE(EXCLUDED.phone, public.staff_profiles.phone),
    role = EXCLUDED.role,
    is_active = true
  RETURNING * INTO v_profile;

  IF p_hourly_rate IS NOT NULL AND p_hourly_rate >= 0 THEN
    INSERT INTO public.staff_compensation (staff_id, hourly_rate, updated_by)
    VALUES (v_auth_user_id, ROUND(p_hourly_rate, 2), v_actor_id)
    ON CONFLICT (staff_id) DO UPDATE
    SET hourly_rate = EXCLUDED.hourly_rate, updated_by = v_actor_id;
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_actor_id,
    'staff_linked',
    'staff_profile',
    v_auth_user_id,
    jsonb_build_object('email', v_email, 'role', p_role)
  );

  RETURN v_profile;
END;
$$;

-- Create a new Auth user + staff_profile atomically inside PostgreSQL (Owner Only).
-- Allows in-app manager/staff provisioning even when the Edge Function is not deployed.
CREATE OR REPLACE FUNCTION public.create_staff_user(
  p_email TEXT,
  p_password TEXT,
  p_full_name TEXT,
  p_role public.user_role DEFAULT 'staff',
  p_phone TEXT DEFAULT NULL,
  p_hourly_rate NUMERIC DEFAULT NULL
)
RETURNS public.staff_profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_email TEXT := lower(trim(COALESCE(p_email, '')));
  v_full_name TEXT := trim(COALESCE(p_full_name, ''));
  v_user_id UUID := gen_random_uuid();
  v_now TIMESTAMPTZ := timezone('utc', now());
  v_profile public.staff_profiles;
BEGIN
  IF v_actor_id IS NULL OR NOT public.is_owner() THEN
    RAISE EXCEPTION 'Only the owner can create manager or staff accounts'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF v_email = '' OR position('@' IN v_email) = 0 THEN
    RAISE EXCEPTION 'Valid email address is required' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF p_password IS NULL OR char_length(p_password) < 8 THEN
    RAISE EXCEPTION 'Password must be at least 8 characters' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF char_length(v_full_name) < 2 THEN
    RAISE EXCEPTION 'Full name must be at least 2 characters' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF p_role NOT IN ('manager', 'staff') THEN
    RAISE EXCEPTION 'Role must be manager or staff' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF EXISTS (SELECT 1 FROM auth.users WHERE lower(email) = v_email) THEN
    RAISE EXCEPTION 'An account with email % already exists. Use "Link Existing User" instead.', v_email
      USING ERRCODE = 'unique_violation';
  END IF;

  INSERT INTO auth.users (
    instance_id,
    id,
    aud,
    role,
    email,
    encrypted_password,
    email_confirmed_at,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at,
    confirmation_token,
    email_change,
    email_change_token_new,
    recovery_token
  ) VALUES (
    '00000000-0000-0000-0000-000000000000',
    v_user_id,
    'authenticated',
    'authenticated',
    v_email,
    crypt(p_password, gen_salt('bf')),
    v_now,
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', v_full_name),
    v_now,
    v_now,
    '',
    '',
    '',
    ''
  );

  INSERT INTO auth.identities (
    id,
    user_id,
    provider_id,
    identity_data,
    provider,
    last_sign_in_at,
    created_at,
    updated_at
  ) VALUES (
    gen_random_uuid(),
    v_user_id,
    v_user_id::text,
    jsonb_build_object(
      'sub', v_user_id::text,
      'email', v_email,
      'email_verified', true,
      'phone_verified', false
    ),
    'email',
    v_now,
    v_now,
    v_now
  );

  INSERT INTO public.staff_profiles (id, full_name, email, phone, role, is_active)
  VALUES (
    v_user_id,
    v_full_name,
    v_email,
    NULLIF(trim(COALESCE(p_phone, '')), ''),
    p_role,
    true
  )
  RETURNING * INTO v_profile;

  IF p_hourly_rate IS NOT NULL AND p_hourly_rate >= 0 THEN
    INSERT INTO public.staff_compensation (staff_id, hourly_rate, updated_by)
    VALUES (v_user_id, ROUND(p_hourly_rate, 2), v_actor_id)
    ON CONFLICT (staff_id) DO UPDATE
    SET hourly_rate = EXCLUDED.hourly_rate, updated_by = v_actor_id;
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_actor_id,
    'staff_created',
    'staff_profile',
    v_user_id,
    jsonb_build_object('email', v_email, 'role', p_role, 'via', 'rpc')
  );

  RETURN v_profile;
END;
$$;

-- ---------------------------------------------------------------------------
-- 7. Dashboard & Financial Reporting Aggregations (Database-Level Only)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_dashboard_summary(p_date DATE DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_target_date DATE := COALESCE(p_date, public.shop_business_date());
  v_prev_date DATE := v_target_date - 1;
  v_tz TEXT;
  v_today_start TIMESTAMPTZ;
  v_today_end TIMESTAMPTZ;
  v_prev_start TIMESTAMPTZ;
  v_today_rev NUMERIC(12,2);
  v_prev_rev NUMERIC(12,2);
  v_today_orders INTEGER;
  v_prev_orders INTEGER;
  v_today_customers INTEGER;
  v_prev_customers INTEGER;
  v_today_avg_ticket NUMERIC(12,2);
  v_prev_avg_ticket NUMERIC(12,2);
  v_pulse JSONB;
BEGIN
  IF v_actor_id IS NULL OR NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Unauthorized or inactive account' USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT COALESCE(timezone, 'UTC') INTO v_tz FROM public.shop_settings WHERE id = true;
  v_tz := COALESCE(v_tz, 'UTC');

  v_today_start := (v_target_date::timestamp AT TIME ZONE v_tz);
  v_today_end := ((v_target_date + 1)::timestamp AT TIME ZONE v_tz);
  v_prev_start := (v_prev_date::timestamp AT TIME ZONE v_tz);

  -- Collected payments today vs yesterday
  SELECT COALESCE(SUM(amount), 0.00) INTO v_today_rev
  FROM public.payments
  WHERE is_voided = false AND paid_at >= v_today_start AND paid_at < v_today_end;

  SELECT COALESCE(SUM(amount), 0.00) INTO v_prev_rev
  FROM public.payments
  WHERE is_voided = false AND paid_at >= v_prev_start AND paid_at < v_today_start;

  -- Wash orders created today vs yesterday (excluding cancelled)
  SELECT
    COUNT(*)::integer,
    COUNT(DISTINCT customer_id)::integer,
    COALESCE(ROUND(AVG(total_amount), 2), 0.00)
  INTO v_today_orders, v_today_customers, v_today_avg_ticket
  FROM public.wash_jobs
  WHERE is_archived = false
    AND status <> 'cancelled'
    AND created_at >= v_today_start
    AND created_at < v_today_end;

  SELECT
    COUNT(*)::integer,
    COUNT(DISTINCT customer_id)::integer,
    COALESCE(ROUND(AVG(total_amount), 2), 0.00)
  INTO v_prev_orders, v_prev_customers, v_prev_avg_ticket
  FROM public.wash_jobs
  WHERE is_archived = false
    AND status <> 'cancelled'
    AND created_at >= v_prev_start
    AND created_at < v_today_start;

  SELECT jsonb_build_object(
    'queued', COUNT(*) FILTER (WHERE status = 'queued'),
    'in_progress', COUNT(*) FILTER (WHERE status = 'in_progress'),
    'quality_check', COUNT(*) FILTER (WHERE status = 'quality_check'),
    'ready', COUNT(*) FILTER (WHERE status = 'ready'),
    'delivered', COUNT(*) FILTER (WHERE status = 'delivered'),
    'cancelled', COUNT(*) FILTER (WHERE status = 'cancelled'),
    'total', COUNT(*)
  ) INTO v_pulse
  FROM public.wash_jobs
  WHERE is_archived = false
    AND created_at >= v_today_start
    AND created_at < v_today_end;

  RETURN jsonb_build_object(
    'date', v_target_date,
    'today_revenue', v_today_rev,
    'previous_revenue', v_prev_rev,
    'today_orders', v_today_orders,
    'previous_orders', v_prev_orders,
    'today_customers', v_today_customers,
    'previous_customers', v_prev_customers,
    'today_avg_ticket', v_today_avg_ticket,
    'previous_avg_ticket', v_prev_avg_ticket,
    'pulse', v_pulse
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_financial_report(
  p_start_date DATE,
  p_end_date DATE
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor_id UUID := auth.uid();
  v_tz TEXT;
  v_start_ts TIMESTAMPTZ;
  v_end_ts TIMESTAMPTZ;
  v_gross_billed NUMERIC(12,2);
  v_discounts NUMERIC(12,2);
  v_collected NUMERIC(12,2);
  v_outstanding NUMERIC(12,2);
  v_expenses NUMERIC(12,2);
  v_job_count INTEGER;
  v_top_services JSONB;
  v_expense_by_category JSONB;
  v_payment_by_method JSONB;
BEGIN
  IF v_actor_id IS NULL OR NOT public.is_manager_or_owner() THEN
    RAISE EXCEPTION 'Financial reports require manager or owner access'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_end_date < p_start_date THEN
    RAISE EXCEPTION 'End date must be on or after start date' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  SELECT COALESCE(timezone, 'UTC') INTO v_tz FROM public.shop_settings WHERE id = true;
  v_tz := COALESCE(v_tz, 'UTC');
  v_start_ts := (p_start_date::timestamp AT TIME ZONE v_tz);
  v_end_ts := ((p_end_date + 1)::timestamp AT TIME ZONE v_tz);

  SELECT
    COUNT(*)::integer,
    COALESCE(SUM(total_amount), 0.00),
    COALESCE(SUM(discount_amount), 0.00),
    COALESCE(SUM(balance_due), 0.00)
  INTO v_job_count, v_gross_billed, v_discounts, v_outstanding
  FROM public.wash_jobs
  WHERE is_archived = false
    AND status <> 'cancelled'
    AND created_at >= v_start_ts
    AND created_at < v_end_ts;

  SELECT COALESCE(SUM(amount), 0.00) INTO v_collected
  FROM public.payments
  WHERE is_voided = false
    AND paid_at >= v_start_ts
    AND paid_at < v_end_ts;

  SELECT COALESCE(SUM(amount), 0.00) INTO v_expenses
  FROM public.expenses
  WHERE is_archived = false
    AND expense_date >= p_start_date
    AND expense_date <= p_end_date
    AND (public.is_owner() OR category <> 'salaries');

  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_top_services
  FROM (
    SELECT
      wji.service_name_snapshot AS service_name,
      SUM(wji.quantity)::integer AS units_sold,
      SUM(wji.line_total) AS total_revenue
    FROM public.wash_job_items wji
    JOIN public.wash_jobs wj ON wj.id = wji.wash_job_id
    WHERE wj.is_archived = false
      AND wj.status <> 'cancelled'
      AND wj.created_at >= v_start_ts
      AND wj.created_at < v_end_ts
    GROUP BY wji.service_name_snapshot
    ORDER BY total_revenue DESC
    LIMIT 6
  ) t;

  SELECT COALESCE(jsonb_agg(row_to_json(e)), '[]'::jsonb) INTO v_expense_by_category
  FROM (
    SELECT category, SUM(amount) AS total_amount
    FROM public.expenses
    WHERE is_archived = false
      AND expense_date >= p_start_date
      AND expense_date <= p_end_date
      AND (public.is_owner() OR category <> 'salaries')
    GROUP BY category
    ORDER BY total_amount DESC
  ) e;

  SELECT COALESCE(jsonb_agg(row_to_json(p)), '[]'::jsonb) INTO v_payment_by_method
  FROM (
    SELECT method, SUM(amount) AS total_amount, COUNT(*)::integer AS payment_count
    FROM public.payments
    WHERE is_voided = false
      AND paid_at >= v_start_ts
      AND paid_at < v_end_ts
    GROUP BY method
    ORDER BY total_amount DESC
  ) p;

  RETURN jsonb_build_object(
    'start_date', p_start_date,
    'end_date', p_end_date,
    'job_count', v_job_count,
    'gross_billed', v_gross_billed,
    'total_discounts', v_discounts,
    'collected_revenue', v_collected,
    'outstanding_balance', v_outstanding,
    'total_expenses', v_expenses,
    'net_cash_flow', ROUND(v_collected - v_expenses, 2),
    'top_services', v_top_services,
    'expenses_by_category', v_expense_by_category,
    'payments_by_method', v_payment_by_method
  );
END;
$$;

-- Restrict RPC execution to authenticated users
REVOKE ALL ON FUNCTION public.create_wash_job(UUID, UUID, JSONB, UUID, public.wash_job_priority, NUMERIC, TEXT, TIMESTAMPTZ) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_wash_job(UUID, UUID, JSONB, UUID, public.wash_job_priority, NUMERIC, TEXT, TIMESTAMPTZ) TO authenticated;

REVOKE ALL ON FUNCTION public.transition_wash_job_status(UUID, public.wash_job_status, TEXT, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.transition_wash_job_status(UUID, public.wash_job_status, TEXT, UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.record_payment(UUID, NUMERIC, public.payment_method, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_payment(UUID, NUMERIC, public.payment_method, TEXT, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.void_payment(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.void_payment(UUID, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.clock_in_staff(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.clock_in_staff(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.clock_out_staff(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.clock_out_staff(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.correct_attendance(UUID, TIMESTAMPTZ, TIMESTAMPTZ, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.correct_attendance(UUID, TIMESTAMPTZ, TIMESTAMPTZ, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.mark_staff_attendance(UUID, TEXT, DATE, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_staff_attendance(UUID, TEXT, DATE, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.update_staff_account(UUID, public.user_role, BOOLEAN, NUMERIC) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_staff_account(UUID, public.user_role, BOOLEAN, NUMERIC) TO authenticated;

REVOKE ALL ON FUNCTION public.link_staff_profile_by_email(TEXT, TEXT, public.user_role, TEXT, NUMERIC) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.link_staff_profile_by_email(TEXT, TEXT, public.user_role, TEXT, NUMERIC) TO authenticated;

REVOKE ALL ON FUNCTION public.create_staff_user(TEXT, TEXT, TEXT, public.user_role, TEXT, NUMERIC) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_staff_user(TEXT, TEXT, TEXT, public.user_role, TEXT, NUMERIC) TO authenticated;

REVOKE ALL ON FUNCTION public.get_dashboard_summary(DATE) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_dashboard_summary(DATE) TO authenticated;

REVOKE ALL ON FUNCTION public.get_financial_report(DATE, DATE) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_financial_report(DATE, DATE) TO authenticated;
