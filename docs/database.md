# Database Schema & Contracts

## 1. Entity Relationship Diagram

```mermaid
erDiagram
    staff_profiles ||--o| staff_compensation : "has confidential pay"
    staff_profiles ||--o{ wash_jobs : "assigned / created"
    staff_profiles ||--o{ attendance_records : "punches"
    staff_profiles ||--o{ payments : "receives"
    staff_profiles ||--o{ expenses : "records"

    customers ||--o{ vehicles : "owns"
    customers ||--o{ wash_jobs : "books"
    vehicles ||--o{ wash_jobs : "serviced in"

    wash_jobs ||--|{ wash_job_items : "snapshots"
    services ||--o{ wash_job_items : "referenced by"
    wash_jobs ||--|{ wash_job_status_history : "audits"
    wash_jobs ||--o{ payments : "paid by"

    attendance_records ||--o{ attendance_audit_logs : "corrections"
```

## 2. Integrity Guarantees

- **UUID Primary Keys**: All domain tables use `UUID` (`gen_random_uuid()`).
- **Monetary Precision**: All prices, discounts, taxes, payments, and expenses use `NUMERIC(12,2)` with `CHECK` constraints (`>= 0` or `> 0`).
- **Duplicate Prevention**:
  - `uq_customers_active_phone` on `normalized_phone` (digits/+ stripped) for active customers.
  - `uq_customers_active_email` on `lower(email)` for active customers.
  - `uq_vehicles_active_plate` on `normalized_plate` (alphanumeric uppercase) for active vehicles.
  - `uq_attendance_staff_work_date` & `uq_attendance_open_shift` prevent overlapping or duplicate daily shifts.
  - `payments.idempotency_key` (`UNIQUE`) prevents duplicate payment charges on retries.
- **Historical Pricing**: `wash_job_items` stores `service_name_snapshot` and `unit_price_snapshot` at creation time so subsequent updates to `services.base_price` never alter historical orders.
- **Hard Delete Protection**: `trg_prevent_delete_*` blocks `DELETE` on `customers`, `vehicles`, `wash_jobs`, `payments`, `attendance_records`, `expenses`, and `audit_logs`. Records are archived or voided instead.

## 3. PostgreSQL RPC Contracts

| Function                     | Caller Access                                          | Locking / Atomicity                      | Responsibility                                                                                                                                      |
| ---------------------------- | ------------------------------------------------------ | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `create_wash_job`            | Active users                                           | Transaction + sequence                   | Validates active customer/vehicle/services, snapshots prices, enforces 25% staff discount cap, generates `HG-YYYYMMDD-NNNN`.                        |
| `transition_wash_job_status` | Active users (`manager`/`owner` to cancel in-progress) | `FOR UPDATE` on `wash_jobs`              | Enforces state machine, blocks cancelling paid jobs, updates timestamps, writes `wash_job_status_history`.                                          |
| `record_payment`             | Active users                                           | `FOR UPDATE` on `wash_jobs`              | Idempotent via `p_idempotency_key`; prevents overpayment (`amount <= balance_due`); updates `paid_amount` & `payment_status`; logs to `audit_logs`. |
| `void_payment`               | `manager` / `owner`                                    | `FOR UPDATE` on `payments` & `wash_jobs` | Marks payment voided with reason, recomputes `paid_amount` and `payment_status`, logs to `audit_logs`.                                              |
| `clock_in_staff`             | Active users                                           | Unique shift constraints                 | Inserts check-in using server `now()` and shop timezone `work_date`.                                                                                |
| `clock_out_staff`            | Active users                                           | `FOR UPDATE` on open shift               | Sets server `now()` check-out and calculates `worked_minutes`.                                                                                      |
| `correct_attendance`         | `manager` / `owner`                                    | `FOR UPDATE` on `attendance_records`     | Records immutable `attendance_audit_logs` diff and updates timestamps/minutes.                                                                      |
| `update_staff_account`       | `owner`                                                | Direct update + audit                    | Updates `role`, `is_active`, and `staff_compensation.hourly_rate`; blocks self-demotion/deactivation.                                               |
| `get_dashboard_summary`      | Active users                                           | Read-only aggregation                    | Computes today vs yesterday revenue, orders, customers, average ticket, and pulse counts in SQL.                                                    |
| `get_financial_report`       | `manager` / `owner`                                    | Read-only aggregation                    | Computes billed, discounts, collected, outstanding, expenses (salary-filtered for managers), net cash flow, top services.                           |

## 4. Edge Function: `staff-admin`

- Endpoint: `POST /functions/v1/staff-admin`
- Auth: Requires `Authorization: Bearer <user_jwt>` and verifies `staff_profiles.role = 'owner'` and `is_active = true` before invoking `auth.admin`.
- Actions:
  - `create_staff`: Creates Supabase Auth user (`email_confirm: true`), inserts `staff_profiles`, optionally sets `staff_compensation.hourly_rate`, writes `audit_logs` (rolls back auth user if profile insert fails).
  - `reset_password`: Updates staff user password via `auth.admin.updateUserById` and logs to `audit_logs`.
