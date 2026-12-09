-- 0002_rls_policies.sql
-- Row Level Security & Least-Privilege Authorization Matrix

-- ---------------------------------------------------------------------------
-- Helper Security Functions (SECURITY DEFINER to avoid recursive RLS lookups)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.staff_profiles sp
    WHERE sp.id = auth.uid()
      AND sp.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT sp.role
  FROM public.staff_profiles sp
  WHERE sp.id = auth.uid()
    AND sp.is_active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_owner()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() = 'owner', false);
$$;

CREATE OR REPLACE FUNCTION public.is_manager_or_owner()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() IN ('owner', 'manager'), false);
$$;

-- Revoke public execute on helper internals where not needed by anon
REVOKE ALL ON FUNCTION public.is_active_user() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_active_user() TO authenticated;

REVOKE ALL ON FUNCTION public.current_user_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated;

REVOKE ALL ON FUNCTION public.is_owner() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_owner() TO authenticated;

REVOKE ALL ON FUNCTION public.is_manager_or_owner() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_manager_or_owner() TO authenticated;

-- ---------------------------------------------------------------------------
-- Enable RLS on ALL application tables
-- ---------------------------------------------------------------------------
ALTER TABLE public.shop_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_compensation ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wash_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wash_job_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wash_job_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- shop_settings
-- ---------------------------------------------------------------------------
CREATE POLICY shop_settings_select_active
  ON public.shop_settings FOR SELECT
  TO authenticated
  USING (public.is_active_user());

CREATE POLICY shop_settings_update_owner
  ON public.shop_settings FOR UPDATE
  TO authenticated
  USING (public.is_owner())
  WITH CHECK (public.is_owner());

-- ---------------------------------------------------------------------------
-- staff_profiles
-- Note: Active staff can read basic roster (to see assignee names).
-- Staff CANNOT self-promote role or toggle is_active; only owner via RPC/Edge.
-- Users can update only their own phone/avatar_url if needed, never role/is_active.
-- ---------------------------------------------------------------------------
CREATE POLICY staff_profiles_select_active
  ON public.staff_profiles FOR SELECT
  TO authenticated
  USING (public.is_active_user() OR id = auth.uid());

CREATE POLICY staff_profiles_insert_owner
  ON public.staff_profiles FOR INSERT
  TO authenticated
  WITH CHECK (public.is_owner());

CREATE POLICY staff_profiles_update_owner
  ON public.staff_profiles FOR UPDATE
  TO authenticated
  USING (public.is_owner())
  WITH CHECK (public.is_owner());

-- Prevent staff from escalating their own role/is_active even if update granted
REVOKE UPDATE ON public.staff_profiles FROM authenticated;
GRANT SELECT ON public.staff_profiles TO authenticated;

-- ---------------------------------------------------------------------------
-- staff_compensation (Owner-only confidential HR & pay fields)
-- ---------------------------------------------------------------------------
CREATE POLICY staff_compensation_owner_all
  ON public.staff_compensation FOR ALL
  TO authenticated
  USING (public.is_owner())
  WITH CHECK (public.is_owner());

-- ---------------------------------------------------------------------------
-- customers
-- ---------------------------------------------------------------------------
CREATE POLICY customers_select_active
  ON public.customers FOR SELECT
  TO authenticated
  USING (public.is_active_user());

CREATE POLICY customers_insert_active
  ON public.customers FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_user() AND created_by = auth.uid());

CREATE POLICY customers_update_active
  ON public.customers FOR UPDATE
  TO authenticated
  USING (public.is_active_user())
  WITH CHECK (
    public.is_active_user()
    AND (is_archived = false OR public.is_manager_or_owner())
  );

-- ---------------------------------------------------------------------------
-- vehicles
-- ---------------------------------------------------------------------------
CREATE POLICY vehicles_select_active
  ON public.vehicles FOR SELECT
  TO authenticated
  USING (public.is_active_user());

CREATE POLICY vehicles_insert_active
  ON public.vehicles FOR INSERT
  TO authenticated
  WITH CHECK (public.is_active_user() AND created_by = auth.uid());

CREATE POLICY vehicles_update_active
  ON public.vehicles FOR UPDATE
  TO authenticated
  USING (public.is_active_user())
  WITH CHECK (
    public.is_active_user()
    AND (is_archived = false OR public.is_manager_or_owner())
  );

-- ---------------------------------------------------------------------------
-- services
-- ---------------------------------------------------------------------------
CREATE POLICY services_select_active
  ON public.services FOR SELECT
  TO authenticated
  USING (public.is_active_user());

CREATE POLICY services_insert_owner
  ON public.services FOR INSERT
  TO authenticated
  WITH CHECK (public.is_owner());

CREATE POLICY services_update_owner
  ON public.services FOR UPDATE
  TO authenticated
  USING (public.is_owner())
  WITH CHECK (public.is_owner());

CREATE POLICY services_delete_owner
  ON public.services FOR DELETE
  TO authenticated
  USING (public.is_owner());

-- ---------------------------------------------------------------------------
-- wash_jobs, wash_job_items, wash_job_status_history
-- Mutations happen via SECURITY DEFINER transactional RPCs to guarantee
-- pricing integrity, status transitions, and payment synchronization.
-- ---------------------------------------------------------------------------
CREATE POLICY wash_jobs_select_active
  ON public.wash_jobs FOR SELECT
  TO authenticated
  USING (public.is_active_user());

CREATE POLICY wash_job_items_select_active
  ON public.wash_job_items FOR SELECT
  TO authenticated
  USING (public.is_active_user());

CREATE POLICY wash_job_status_history_select_active
  ON public.wash_job_status_history FOR SELECT
  TO authenticated
  USING (public.is_active_user());

-- Disallow direct client inserts/updates on wash_jobs & items; enforce RPC usage
REVOKE INSERT, UPDATE, DELETE ON public.wash_jobs FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.wash_job_items FROM authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.wash_job_status_history FROM authenticated;
GRANT SELECT ON public.wash_jobs, public.wash_job_items, public.wash_job_status_history TO authenticated;

-- ---------------------------------------------------------------------------
-- payments (Select by active users; mutations ONLY via record_payment/void_payment RPC)
-- ---------------------------------------------------------------------------
CREATE POLICY payments_select_active
  ON public.payments FOR SELECT
  TO authenticated
  USING (public.is_active_user());

REVOKE INSERT, UPDATE, DELETE ON public.payments FROM authenticated;
GRANT SELECT ON public.payments TO authenticated;

-- ---------------------------------------------------------------------------
-- attendance_records & attendance_audit_logs
-- Staff can read their own attendance; managers/owners can read all.
-- Mutations ONLY via clock_in_staff, clock_out_staff, correct_attendance RPCs.
-- ---------------------------------------------------------------------------
CREATE POLICY attendance_select_own_or_manager
  ON public.attendance_records FOR SELECT
  TO authenticated
  USING (
    public.is_active_user()
    AND (staff_id = auth.uid() OR public.is_manager_or_owner())
  );

REVOKE INSERT, UPDATE, DELETE ON public.attendance_records FROM authenticated;
GRANT SELECT ON public.attendance_records TO authenticated;

CREATE POLICY attendance_audit_select_manager_owner
  ON public.attendance_audit_logs FOR SELECT
  TO authenticated
  USING (public.is_manager_or_owner());

REVOKE INSERT, UPDATE, DELETE ON public.attendance_audit_logs FROM authenticated;
GRANT SELECT ON public.attendance_audit_logs TO authenticated;

-- ---------------------------------------------------------------------------
-- expenses (Restricted to manager and owner; salary expenses owner-only)
-- ---------------------------------------------------------------------------
CREATE POLICY expenses_select_manager_owner
  ON public.expenses FOR SELECT
  TO authenticated
  USING (
    public.is_owner()
    OR (public.is_manager_or_owner() AND category <> 'salaries')
  );

CREATE POLICY expenses_insert_manager_owner
  ON public.expenses FOR INSERT
  TO authenticated
  WITH CHECK (
    recorded_by = auth.uid()
    AND (
      public.is_owner()
      OR (public.is_manager_or_owner() AND category <> 'salaries')
    )
  );

CREATE POLICY expenses_update_manager_owner
  ON public.expenses FOR UPDATE
  TO authenticated
  USING (
    public.is_owner()
    OR (public.is_manager_or_owner() AND category <> 'salaries')
  )
  WITH CHECK (
    public.is_owner()
    OR (public.is_manager_or_owner() AND category <> 'salaries')
  );

-- ---------------------------------------------------------------------------
-- audit_logs (Owner read-only; written only by SECURITY DEFINER RPCs)
-- ---------------------------------------------------------------------------
CREATE POLICY audit_logs_select_owner
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING (public.is_owner());

REVOKE INSERT, UPDATE, DELETE ON public.audit_logs FROM authenticated;
GRANT SELECT ON public.audit_logs TO authenticated;

