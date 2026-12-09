-- 0004_storage_and_realtime.sql
-- Private Storage Buckets, Storage RLS Policies, and Realtime Subscriptions

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('job-photos', 'job-photos', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']),
  ('expense-receipts', 'expense-receipts', false, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
ON CONFLICT (id) DO NOTHING;

-- Job photos accessible to active staff
CREATE POLICY storage_job_photos_select
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'job-photos' AND public.is_active_user());

CREATE POLICY storage_job_photos_insert
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'job-photos' AND public.is_active_user());

CREATE POLICY storage_job_photos_delete
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'job-photos' AND public.is_manager_or_owner());

-- Expense receipts restricted to manager/owner
CREATE POLICY storage_expense_receipts_select
  ON storage.objects FOR SELECT
  TO authenticated
  USING (bucket_id = 'expense-receipts' AND public.is_manager_or_owner());

CREATE POLICY storage_expense_receipts_insert
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'expense-receipts' AND public.is_manager_or_owner());

CREATE POLICY storage_expense_receipts_delete
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'expense-receipts' AND public.is_owner());

-- Enable Realtime only on operational tables needed for live sync
ALTER PUBLICATION supabase_realtime ADD TABLE public.wash_jobs;
ALTER PUBLICATION supabase_realtime ADD TABLE public.attendance_records;

