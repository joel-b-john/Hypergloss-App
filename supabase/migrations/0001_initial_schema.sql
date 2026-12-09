-- 0001_initial_schema.sql
-- Hypergloss Car Wash & Detailing Management System
-- Normalized PostgreSQL schema with strict integrity, NUMERIC monetary precision,
-- historical pricing snapshots, audit trails, and composite indexes.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- Enumerated Types
-- ---------------------------------------------------------------------------
CREATE TYPE public.user_role AS ENUM ('owner', 'manager', 'staff');

CREATE TYPE public.vehicle_type AS ENUM (
  'sedan',
  'suv',
  'truck',
  'hatchback',
  'van',
  'motorcycle',
  'other'
);

CREATE TYPE public.service_category AS ENUM (
  'exterior',
  'interior',
  'full_detail',
  'coating',
  'addon'
);

CREATE TYPE public.wash_job_status AS ENUM (
  'queued',
  'in_progress',
  'quality_check',
  'ready',
  'delivered',
  'cancelled'
);

CREATE TYPE public.wash_job_priority AS ENUM ('normal', 'vip', 'express');

CREATE TYPE public.payment_status AS ENUM ('unpaid', 'partial', 'paid');

CREATE TYPE public.payment_method AS ENUM ('cash', 'card', 'upi_transfer', 'wallet');

CREATE TYPE public.attendance_status AS ENUM ('checked_in', 'checked_out', 'corrected', 'absent');

CREATE TYPE public.expense_category AS ENUM (
  'supplies',
  'water_electricity',
  'rent',
  'equipment',
  'salaries',
  'maintenance',
  'marketing',
  'other'
);

-- ---------------------------------------------------------------------------
-- Shared Trigger Functions
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := timezone('utc', now());
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.normalize_phone(raw_phone TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT NULLIF(regexp_replace(COALESCE(raw_phone, ''), '[^0-9+]', '', 'g'), '');
$$;

CREATE OR REPLACE FUNCTION public.normalize_plate(raw_plate TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT NULLIF(upper(regexp_replace(COALESCE(raw_plate, ''), '[^A-Za-z0-9]', '', 'g')), '');
$$;

-- ---------------------------------------------------------------------------
-- Shop Settings (Singleton Configuration)
-- ---------------------------------------------------------------------------
CREATE TABLE public.shop_settings (
  id BOOLEAN PRIMARY KEY DEFAULT true CHECK (id = true),
  shop_name TEXT NOT NULL DEFAULT 'Hypergloss Car Wash',
  currency_code TEXT NOT NULL DEFAULT 'INR' CHECK (char_length(currency_code) = 3),
  locale TEXT NOT NULL DEFAULT 'en-IN',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  tax_rate_pct NUMERIC(5,2) NOT NULL DEFAULT 0.00 CHECK (tax_rate_pct >= 0 AND tax_rate_pct <= 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TRIGGER trg_shop_settings_updated_at
  BEFORE UPDATE ON public.shop_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Staff Profiles & Isolated Compensation Table
-- ---------------------------------------------------------------------------
CREATE TABLE public.staff_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  email TEXT NOT NULL,
  phone TEXT,
  role public.user_role NOT NULL DEFAULT 'staff',
  is_active BOOLEAN NOT NULL DEFAULT true,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX uq_staff_profiles_email ON public.staff_profiles (lower(email));
CREATE INDEX idx_staff_profiles_active_role ON public.staff_profiles (is_active, role);

CREATE TRIGGER trg_staff_profiles_updated_at
  BEFORE UPDATE ON public.staff_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Confidential HR & compensation fields stored in a separate owner-only table
-- so direct PostgREST queries by staff never leak sensitive pay data.
CREATE TABLE public.staff_compensation (
  staff_id UUID PRIMARY KEY REFERENCES public.staff_profiles(id) ON DELETE CASCADE,
  hourly_rate NUMERIC(10,2) NOT NULL DEFAULT 0.00 CHECK (hourly_rate >= 0),
  commission_pct NUMERIC(5,2) NOT NULL DEFAULT 0.00 CHECK (commission_pct >= 0 AND commission_pct <= 100),
  hr_notes TEXT,
  updated_by UUID REFERENCES public.staff_profiles(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TRIGGER trg_staff_compensation_updated_at
  BEFORE UPDATE ON public.staff_compensation
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Customers & Vehicles
-- ---------------------------------------------------------------------------
CREATE TABLE public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  phone TEXT NOT NULL CHECK (char_length(trim(phone)) >= 6),
  normalized_phone TEXT GENERATED ALWAYS AS (public.normalize_phone(phone)) STORED,
  email TEXT,
  notes TEXT,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  created_by UUID REFERENCES public.staff_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX uq_customers_active_phone
  ON public.customers (normalized_phone)
  WHERE is_archived = false AND normalized_phone IS NOT NULL;

CREATE UNIQUE INDEX uq_customers_active_email
  ON public.customers (lower(email))
  WHERE is_archived = false AND email IS NOT NULL AND trim(email) <> '';

CREATE INDEX idx_customers_name_active
  ON public.customers (is_archived, full_name);

CREATE TRIGGER trg_customers_updated_at
  BEFORE UPDATE ON public.customers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  plate_number TEXT NOT NULL CHECK (char_length(trim(plate_number)) >= 2),
  normalized_plate TEXT GENERATED ALWAYS AS (public.normalize_plate(plate_number)) STORED,
  make TEXT NOT NULL CHECK (char_length(trim(make)) >= 1),
  model TEXT NOT NULL CHECK (char_length(trim(model)) >= 1),
  color TEXT,
  vehicle_type public.vehicle_type NOT NULL DEFAULT 'sedan',
  model_year INTEGER CHECK (model_year IS NULL OR (model_year >= 1950 AND model_year <= 2100)),
  notes TEXT,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  created_by UUID REFERENCES public.staff_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX uq_vehicles_active_plate
  ON public.vehicles (normalized_plate)
  WHERE is_archived = false AND normalized_plate IS NOT NULL;

CREATE INDEX idx_vehicles_customer_active
  ON public.vehicles (customer_id, is_archived);

CREATE TRIGGER trg_vehicles_updated_at
  BEFORE UPDATE ON public.vehicles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Services Catalog
-- ---------------------------------------------------------------------------
CREATE TABLE public.services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 2),
  description TEXT,
  category public.service_category NOT NULL DEFAULT 'exterior',
  base_price NUMERIC(12,2) NOT NULL CHECK (base_price >= 0),
  estimated_minutes INTEGER NOT NULL DEFAULT 30 CHECK (estimated_minutes > 0 AND estimated_minutes <= 1440),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE UNIQUE INDEX uq_services_active_name
  ON public.services (lower(trim(name)))
  WHERE is_active = true;

CREATE INDEX idx_services_active_category
  ON public.services (is_active, category, name);

CREATE TRIGGER trg_services_updated_at
  BEFORE UPDATE ON public.services
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Wash Jobs, Line Items (Price Snapshots), and Status History
-- ---------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.wash_job_daily_seq START 1;

CREATE TABLE public.wash_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_number TEXT NOT NULL UNIQUE,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  vehicle_id UUID NOT NULL REFERENCES public.vehicles(id) ON DELETE RESTRICT,
  assigned_staff_id UUID REFERENCES public.staff_profiles(id) ON DELETE SET NULL,
  status public.wash_job_status NOT NULL DEFAULT 'queued',
  priority public.wash_job_priority NOT NULL DEFAULT 'normal',
  subtotal_amount NUMERIC(12,2) NOT NULL CHECK (subtotal_amount >= 0),
  discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (discount_amount >= 0),
  tax_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (tax_amount >= 0),
  total_amount NUMERIC(12,2) NOT NULL CHECK (total_amount >= 0),
  paid_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (paid_amount >= 0),
  balance_due NUMERIC(12,2) GENERATED ALWAYS AS (GREATEST(total_amount - paid_amount, 0.00)) STORED,
  payment_status public.payment_status NOT NULL DEFAULT 'unpaid',
  notes TEXT,
  photo_path TEXT,
  scheduled_for TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  cancel_reason TEXT,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  created_by UUID NOT NULL REFERENCES public.staff_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_wash_jobs_discount_lte_subtotal CHECK (discount_amount <= subtotal_amount),
  CONSTRAINT chk_wash_jobs_paid_lte_total CHECK (paid_amount <= total_amount)
);

CREATE INDEX idx_wash_jobs_status_created
  ON public.wash_jobs (status, created_at DESC)
  WHERE is_archived = false;

CREATE INDEX idx_wash_jobs_assigned_status
  ON public.wash_jobs (assigned_staff_id, status, created_at DESC)
  WHERE is_archived = false;

CREATE INDEX idx_wash_jobs_customer_created
  ON public.wash_jobs (customer_id, created_at DESC)
  WHERE is_archived = false;

CREATE INDEX idx_wash_jobs_payment_status
  ON public.wash_jobs (payment_status, created_at DESC)
  WHERE is_archived = false;

CREATE TRIGGER trg_wash_jobs_updated_at
  BEFORE UPDATE ON public.wash_jobs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.wash_job_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wash_job_id UUID NOT NULL REFERENCES public.wash_jobs(id) ON DELETE CASCADE,
  service_id UUID NOT NULL REFERENCES public.services(id) ON DELETE RESTRICT,
  service_name_snapshot TEXT NOT NULL,
  unit_price_snapshot NUMERIC(12,2) NOT NULL CHECK (unit_price_snapshot >= 0),
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0 AND quantity <= 50),
  line_total NUMERIC(12,2) NOT NULL CHECK (line_total >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX idx_wash_job_items_job ON public.wash_job_items (wash_job_id);

CREATE TABLE public.wash_job_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wash_job_id UUID NOT NULL REFERENCES public.wash_jobs(id) ON DELETE CASCADE,
  from_status public.wash_job_status,
  to_status public.wash_job_status NOT NULL,
  changed_by UUID NOT NULL REFERENCES public.staff_profiles(id),
  note TEXT,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX idx_wash_job_status_history_job
  ON public.wash_job_status_history (wash_job_id, changed_at DESC);

-- Enforce valid wash job status transitions even on direct updates
CREATE OR REPLACE FUNCTION public.validate_wash_job_status_transition()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;

  IF OLD.status = 'queued' AND NEW.status IN ('in_progress', 'cancelled') THEN
    RETURN NEW;
  ELSIF OLD.status = 'in_progress' AND NEW.status IN ('quality_check', 'ready', 'cancelled') THEN
    RETURN NEW;
  ELSIF OLD.status = 'quality_check' AND NEW.status IN ('ready', 'in_progress', 'cancelled') THEN
    RETURN NEW;
  ELSIF OLD.status = 'ready' AND NEW.status IN ('delivered', 'cancelled') THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Invalid wash job status transition from % to %', OLD.status, NEW.status
    USING ERRCODE = 'check_violation';
END;
$$;

CREATE TRIGGER trg_wash_jobs_status_transition
  BEFORE UPDATE OF status ON public.wash_jobs
  FOR EACH ROW EXECUTE FUNCTION public.validate_wash_job_status_transition();

-- ---------------------------------------------------------------------------
-- Payments (Idempotent & Void-Safe, Never Hard-Deleted)
-- ---------------------------------------------------------------------------
CREATE TABLE public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wash_job_id UUID NOT NULL REFERENCES public.wash_jobs(id) ON DELETE RESTRICT,
  idempotency_key TEXT NOT NULL UNIQUE,
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  method public.payment_method NOT NULL,
  reference_number TEXT,
  notes TEXT,
  received_by UUID NOT NULL REFERENCES public.staff_profiles(id),
  paid_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  is_voided BOOLEAN NOT NULL DEFAULT false,
  void_reason TEXT,
  voided_by UUID REFERENCES public.staff_profiles(id),
  voided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_payments_void_consistency CHECK (
    (is_voided = false AND voided_by IS NULL AND voided_at IS NULL)
    OR (is_voided = true AND voided_by IS NOT NULL AND voided_at IS NOT NULL AND char_length(trim(COALESCE(void_reason, ''))) >= 3)
  )
);

CREATE INDEX idx_payments_job_paid_at
  ON public.payments (wash_job_id, paid_at DESC)
  WHERE is_voided = false;

CREATE INDEX idx_payments_paid_at
  ON public.payments (paid_at DESC)
  WHERE is_voided = false;

-- ---------------------------------------------------------------------------
-- Staff Attendance & Correction Audit Logs
-- ---------------------------------------------------------------------------
CREATE TABLE public.attendance_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES public.staff_profiles(id) ON DELETE RESTRICT,
  work_date DATE NOT NULL,
  check_in_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  check_out_at TIMESTAMPTZ,
  worked_minutes INTEGER CHECK (worked_minutes IS NULL OR worked_minutes >= 0),
  status public.attendance_status NOT NULL DEFAULT 'checked_in',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_attendance_checkout_after_checkin CHECK (
    check_out_at IS NULL OR check_out_at >= check_in_at
  )
);

-- One active shift per staff per business day; prevent overlapping open shifts
CREATE UNIQUE INDEX uq_attendance_staff_work_date
  ON public.attendance_records (staff_id, work_date);

CREATE UNIQUE INDEX uq_attendance_open_shift
  ON public.attendance_records (staff_id)
  WHERE check_out_at IS NULL;

CREATE INDEX idx_attendance_work_date
  ON public.attendance_records (work_date DESC, staff_id);

CREATE TRIGGER trg_attendance_records_updated_at
  BEFORE UPDATE ON public.attendance_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.attendance_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attendance_id UUID NOT NULL REFERENCES public.attendance_records(id) ON DELETE RESTRICT,
  corrected_by UUID NOT NULL REFERENCES public.staff_profiles(id),
  previous_check_in TIMESTAMPTZ NOT NULL,
  previous_check_out TIMESTAMPTZ,
  new_check_in TIMESTAMPTZ NOT NULL,
  new_check_out TIMESTAMPTZ,
  reason TEXT NOT NULL CHECK (char_length(trim(reason)) >= 3),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX idx_attendance_audit_attendance
  ON public.attendance_audit_logs (attendance_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- Expenses
-- ---------------------------------------------------------------------------
CREATE TABLE public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category public.expense_category NOT NULL,
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 2),
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  expense_date DATE NOT NULL,
  vendor TEXT,
  receipt_path TEXT,
  notes TEXT,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  recorded_by UUID NOT NULL REFERENCES public.staff_profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX idx_expenses_date_category
  ON public.expenses (expense_date DESC, category)
  WHERE is_archived = false;

CREATE TRIGGER trg_expenses_updated_at
  BEFORE UPDATE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Immutable Security & Financial Audit Log
-- ---------------------------------------------------------------------------
CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.staff_profiles(id),
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX idx_audit_logs_entity ON public.audit_logs (entity_type, entity_id, created_at DESC);
CREATE INDEX idx_audit_logs_created_at ON public.audit_logs (created_at DESC);

-- Prevent accidental deletion of historical business records
CREATE OR REPLACE FUNCTION public.prevent_hard_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Hard delete is disabled on table %. Archive or void records instead.', TG_TABLE_NAME
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER trg_prevent_delete_customers BEFORE DELETE ON public.customers FOR EACH ROW EXECUTE FUNCTION public.prevent_hard_delete();
CREATE TRIGGER trg_prevent_delete_vehicles BEFORE DELETE ON public.vehicles FOR EACH ROW EXECUTE FUNCTION public.prevent_hard_delete();
CREATE TRIGGER trg_prevent_delete_wash_jobs BEFORE DELETE ON public.wash_jobs FOR EACH ROW EXECUTE FUNCTION public.prevent_hard_delete();
CREATE TRIGGER trg_prevent_delete_payments BEFORE DELETE ON public.payments FOR EACH ROW EXECUTE FUNCTION public.prevent_hard_delete();
CREATE TRIGGER trg_prevent_delete_attendance BEFORE DELETE ON public.attendance_records FOR EACH ROW EXECUTE FUNCTION public.prevent_hard_delete();
CREATE TRIGGER trg_prevent_delete_expenses BEFORE DELETE ON public.expenses FOR EACH ROW EXECUTE FUNCTION public.prevent_hard_delete();
CREATE TRIGGER trg_prevent_delete_audit_logs BEFORE DELETE ON public.audit_logs FOR EACH ROW EXECUTE FUNCTION public.prevent_hard_delete();

