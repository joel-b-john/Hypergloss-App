-- 001_business_rules_and_rls_test.sql
-- Executable PostgreSQL transactional test suite verifying:
-- 1. Duplicate customer phone & duplicate vehicle plate rejection
-- 2. Historical service price snapshot preservation on wash jobs
-- 3. Wash job status transition enforcement
-- 4. Idempotent & overpayment-safe payment recording
-- 5. Attendance clock-in/out & duplicate prevention
-- 6. RLS isolation (staff cannot read staff_compensation or expenses, deactivated user blocked)

BEGIN;

DO $$
DECLARE
  v_owner_id UUID := gen_random_uuid();
  v_staff_id UUID := gen_random_uuid();
  v_inactive_id UUID := gen_random_uuid();
  v_customer_id UUID;
  v_vehicle_id UUID;
  v_service_id UUID;
  v_job_id UUID;
  v_job_rec public.wash_jobs;
  v_pay1 public.payments;
  v_pay2 public.payments;
  v_att public.attendance_records;
  v_comp_count INTEGER;
  v_exp_count INTEGER;
  v_summary JSONB;
BEGIN
  -- Seed minimal shop_settings
  INSERT INTO public.shop_settings (id, shop_name, currency_code, locale, timezone, tax_rate_pct)
  VALUES (true, 'Hypergloss Test', 'USD', 'en-US', 'UTC', 10.00)
  ON CONFLICT (id) DO UPDATE SET tax_rate_pct = 10.00;

  -- Insert mock auth users
  INSERT INTO auth.users (id, email) VALUES
    (v_owner_id, 'owner@hypergloss.test'),
    (v_staff_id, 'staff@hypergloss.test'),
    (v_inactive_id, 'inactive@hypergloss.test');

  INSERT INTO public.staff_profiles (id, full_name, email, role, is_active) VALUES
    (v_owner_id, 'Owner User', 'owner@hypergloss.test', 'owner', true),
    (v_staff_id, 'Staff User', 'staff@hypergloss.test', 'staff', true),
    (v_inactive_id, 'Inactive User', 'inactive@hypergloss.test', 'staff', false);

  INSERT INTO public.staff_compensation (staff_id, hourly_rate, hr_notes)
  VALUES (v_staff_id, 22.50, 'Confidential HR note');

  INSERT INTO public.services (name, category, base_price, estimated_minutes, is_active)
  VALUES ('Test Ceramic Wash', 'coating', 100.00, 60, true)
  RETURNING id INTO v_service_id;

  -- Impersonate staff user for RLS checks
  PERFORM set_config('request.jwt.claim.sub', v_staff_id::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  SET LOCAL ROLE authenticated;

  -- Verify staff CANNOT read staff_compensation
  SELECT COUNT(*) INTO v_comp_count FROM public.staff_compensation;
  IF v_comp_count <> 0 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: staff read % staff_compensation rows', v_comp_count;
  END IF;

  -- Create customer & vehicle as staff
  INSERT INTO public.customers (full_name, phone, created_by)
  VALUES ('Alice Driver', '+1 555 010 9988', v_staff_id)
  RETURNING id INTO v_customer_id;

  -- Duplicate normalized phone must fail
  BEGIN
    INSERT INTO public.customers (full_name, phone, created_by)
    VALUES ('Alice Duplicate', '15550109988', v_staff_id);
    RAISE EXCEPTION 'Expected duplicate phone to be rejected';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;

  INSERT INTO public.vehicles (customer_id, plate_number, make, model, created_by)
  VALUES (v_customer_id, 'HG-1234', 'Porsche', '911', v_staff_id)
  RETURNING id INTO v_vehicle_id;

  -- Duplicate normalized plate must fail
  BEGIN
    INSERT INTO public.vehicles (customer_id, plate_number, make, model, created_by)
    VALUES (v_customer_id, 'hg 1234', 'Porsche', 'Taycan', v_staff_id);
    RAISE EXCEPTION 'Expected duplicate plate to be rejected';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;

  -- Create wash job: $100 subtotal - $10 discount = $90 + 10% tax ($9) = $99 total
  v_job_id := public.create_wash_job(
    v_customer_id,
    v_vehicle_id,
    jsonb_build_array(jsonb_build_object('service_id', v_service_id, 'quantity', 1)),
    v_staff_id,
    'vip',
    10.00,
    'Handle with care',
    NULL
  );

  SELECT * INTO v_job_rec FROM public.wash_jobs WHERE id = v_job_id;
  IF v_job_rec.total_amount <> 99.00 THEN
    RAISE EXCEPTION 'Expected total_amount 99.00, got %', v_job_rec.total_amount;
  END IF;

  -- Invalid status jump (queued -> delivered) must fail
  BEGIN
    PERFORM public.transition_wash_job_status(v_job_id, 'delivered', NULL, NULL);
    RAISE EXCEPTION 'Expected invalid status jump to fail';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  -- Valid status flow queued -> in_progress
  PERFORM public.transition_wash_job_status(v_job_id, 'in_progress', 'Bay 1', NULL);

  -- Partial payment + Idempotency check
  v_pay1 := public.record_payment(v_job_id, 50.00, 'card', 'idem-key-0001', 'AUTH-1', NULL);
  v_pay2 := public.record_payment(v_job_id, 50.00, 'card', 'idem-key-0001', 'AUTH-1', NULL);
  IF v_pay1.id <> v_pay2.id THEN
    RAISE EXCEPTION 'Idempotency failure: duplicate payment created';
  END IF;

  -- Overpayment must fail
  BEGIN
    PERFORM public.record_payment(v_job_id, 60.00, 'cash', 'idem-key-0002', NULL, NULL);
    RAISE EXCEPTION 'Expected overpayment to fail';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  -- Complete remaining payment ($49)
  PERFORM public.record_payment(v_job_id, 49.00, 'cash', 'idem-key-0003', NULL, NULL);
  SELECT * INTO v_job_rec FROM public.wash_jobs WHERE id = v_job_id;
  IF v_job_rec.payment_status <> 'paid' OR v_job_rec.balance_due <> 0.00 THEN
    RAISE EXCEPTION 'Expected paid job with 0 balance, got % / %', v_job_rec.payment_status, v_job_rec.balance_due;
  END IF;

  -- Attendance clock-in, duplicate prevention, clock-out
  v_att := public.clock_in_staff('Morning shift');
  BEGIN
    PERFORM public.clock_in_staff('Duplicate shift');
    RAISE EXCEPTION 'Expected duplicate clock-in to fail';
  EXCEPTION WHEN unique_violation THEN
    NULL;
  END;
  PERFORM public.clock_out_staff('Done');

  -- Dashboard summary returns valid numbers
  v_summary := public.get_dashboard_summary(NULL);
  IF (v_summary->>'today_revenue')::numeric < 99.00 THEN
    RAISE EXCEPTION 'Dashboard revenue mismatch: %', v_summary;
  END IF;

  -- Switch to owner and test historical pricing preservation + expenses isolation
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_owner_id::text, true);
  SET LOCAL ROLE authenticated;

  UPDATE public.services SET base_price = 250.00 WHERE id = v_service_id;
  SELECT * INTO v_job_rec FROM public.wash_jobs WHERE id = v_job_id;
  IF v_job_rec.total_amount <> 99.00 THEN
    RAISE EXCEPTION 'Historical pricing violated! Total changed to %', v_job_rec.total_amount;
  END IF;

  INSERT INTO public.expenses (category, title, amount, expense_date, recorded_by)
  VALUES ('salaries', 'Staff Payroll', 500.00, CURRENT_DATE, v_owner_id);

  -- Switch back to staff: staff must see 0 expenses
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_staff_id::text, true);
  SET LOCAL ROLE authenticated;
  SELECT COUNT(*) INTO v_exp_count FROM public.expenses;
  IF v_exp_count <> 0 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: staff saw % expense rows', v_exp_count;
  END IF;

  -- Inactive user must be blocked from reading customers
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', v_inactive_id::text, true);
  SET LOCAL ROLE authenticated;
  SELECT COUNT(*) INTO v_exp_count FROM public.customers;
  IF v_exp_count <> 0 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: deactivated user read % customer rows', v_exp_count;
  END IF;

  RESET ROLE;
END;
$$;

ROLLBACK;

