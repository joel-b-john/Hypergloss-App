# Security Architecture & Authorization Matrix

## 1. Authentication Flow

1. User enters work email & password on `/(auth)/login` (Zod validated).
2. Supabase Auth issues JWT session, stored in chunked `expo-secure-store` (`src/core/security/secure-storage.ts`).
3. Client fetches `staff_profiles` for `auth.uid()`. If `is_active = false`, the client immediately signs out and displays a deactivation notice.
4. Every PostgreSQL RLS policy and RPC checks `public.is_active_user()`, guaranteeing deactivated accounts lose API access immediately even with a cached JWT.

## 2. Authorization Matrix

| Capability                                 | Owner | Manager              | Staff         | Deactivated |
| ------------------------------------------ | ----- | -------------------- | ------------- | ----------- |
| View Dashboard & Pulse                     | Yes   | Yes                  | Yes           | No          |
| Create/Edit Customers & Vehicles           | Yes   | Yes                  | Yes           | No          |
| Archive Customers & Vehicles               | Yes   | Yes                  | No            | No          |
| Create Wash Jobs & Advance Stages          | Yes   | Yes                  | Yes           | No          |
| Discount > 25% / Cancel In-Progress Job    | Yes   | Yes                  | No            | No          |
| Record Payments                            | Yes   | Yes                  | Yes           | No          |
| Void Payments                              | Yes   | Yes                  | No            | No          |
| Clock In / Clock Out Own Shift             | Yes   | Yes                  | Yes           | No          |
| View All Staff Shifts & Correct Attendance | Yes   | Yes                  | No (Own only) | No          |
| Manage Services Catalog                    | Yes   | No                   | No            | No          |
| View/Log Non-Salary Expenses               | Yes   | Yes                  | No            | No          |
| View/Log Salary Expenses                   | Yes   | No                   | No            | No          |
| View Financial Reports                     | Yes   | Yes (Excl. salaries) | No            | No          |
| Manage Staff Roles / Pay / Deactivation    | Yes   | No                   | No            | No          |

## 3. Row Level Security & Privilege Hardening

- **RLS Enabled Everywhere**: All 14 tables in `public` and storage objects in `storage.objects` enforce RLS.
- **Direct Mutation Revocation**: `INSERT`, `UPDATE`, `DELETE` are revoked from `authenticated` on `wash_jobs`, `wash_job_items`, `wash_job_status_history`, `payments`, `attendance_records`, `attendance_audit_logs`, and `audit_logs` so clients must go through validated `SECURITY DEFINER` RPCs.
- **Privilege Escalation Prevention**: `UPDATE` is revoked from `authenticated` on `staff_profiles` — staff cannot change their own `role` or `is_active` via PostgREST.
- **Secret Hygiene**: `SUPABASE_SERVICE_ROLE_KEY` is never referenced in client code or `.env` `EXPO_PUBLIC_*` variables; it exists exclusively inside the `staff-admin` Edge Function runtime.
- **Log Redaction**: `src/core/logger/logger.ts` automatically redacts tokens, passwords, and authorization headers before emitting structured logs.
