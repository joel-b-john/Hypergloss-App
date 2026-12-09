# System Architecture

## 1. Layered Clean Architecture

The mobile client separates responsibilities into four strict layers across feature modules (`src/features/*`):

1. **Presentation Layer (`app/*` + `src/features/*/presentation/`)**:
   - Expo Router route files stay minimal, handling navigation parameters and rendering feature screens.
   - Screens compose shared UI primitives (`src/shared/components/*`), handle loading/error/empty states, and capture form inputs via React Hook Form + Zod.
2. **Application Layer (`src/features/*/application/`)**:
   - TanStack Query hooks manage server state caching, pagination, debounced search, controlled retries, and targeted query invalidation.
   - Zustand (`src/features/auth/application/auth.store.ts`) holds lightweight client auth/session state only; server entities are never duplicated in global stores.
3. **Domain Layer (`src/features/*/domain/`)**:
   - Pure TypeScript entities, Zod validation schemas, integer-cents monetary helpers (`src/shared/utils/money.ts`), and wash job status state-machine rules (`wash-job.rules.ts`).
4. **Data & Infrastructure Layer (`src/core/*` + `src/features/*/data/`)**:
   - Typed Supabase client (`src/core/supabase/client.ts`), chunked `expo-secure-store` session persistence, normalized error mapping (`src/core/errors/app-error.ts`), structured PII-redacted logging (`src/core/logger/logger.ts`), and repository implementations calling PostgreSQL tables/RPCs.

## 2. Folder Structure

- `app/`: Expo Router file-based routes (`(auth)/`, `(tabs)/`, `jobs/`, `customers/`, `staff/`, `services/`, `payments/`, `expenses/`, `reports/`).
- `src/core/`: Cross-cutting infrastructure (`config/`, `errors/`, `logger/`, `security/`, `supabase/`).
- `src/features/`: Feature-sliced modules (`auth`, `dashboard`, `customers`, `vehicles`, `wash-jobs`, `services`, `staff`, `attendance`, `payments`, `expenses`, `reports`).
- `src/shared/`: Reusable UI components, hooks, theme tokens, validation primitives, and pure utilities.
- `src/providers/`: `AppProviders` (`AppErrorBoundary`, `QueryClientProvider`, `AuthBootstrap`).
- `supabase/`: Versioned SQL migrations, `seed.sql`, Edge Functions, and PostgreSQL integration tests.

## 3. Architecture Decision Records (ADRs)

### ADR-001: Transactional PostgreSQL RPCs for Financial & Workflow Mutations

- **Decision**: Wash job creation (`create_wash_job`), status transitions (`transition_wash_job_status`), payment recording (`record_payment`), voiding (`void_payment`), and attendance punches (`clock_in_staff`, `clock_out_staff`) execute inside `SECURITY DEFINER` PostgreSQL RPCs rather than multi-step client inserts.
- **Rationale**: Eliminates client race conditions, enforces row-level locking (`FOR UPDATE`), guarantees idempotency on flaky mobile networks, and prevents price tampering from modified clients.

### ADR-002: Chunked `expo-secure-store` Session Adapter

- **Decision**: Persist Supabase Auth tokens in `expo-secure-store` split into 1,800-byte chunks (`src/core/security/secure-storage.ts`).
- **Rationale**: Keeps credentials inside iOS Keychain / Android Keystore while avoiding Android/iOS 2,048-byte single-key limits on larger JWT session payloads, without requiring ejecting from Expo Go.

### ADR-003: Isolated `staff_compensation` Table for Column-Level Privacy

- **Decision**: Store `hourly_rate`, `commission_pct`, and `hr_notes` in `public.staff_compensation` rather than columns on `public.staff_profiles`.
- **Rationale**: Active staff must read `staff_profiles` to display assignee names on wash jobs. Separating sensitive pay columns into an owner-only RLS table prevents direct PostgREST queries from exposing compensation data.

### ADR-004: Integer-Cents Client Math + `NUMERIC(12,2)` Database Storage

- **Decision**: All UI/domain calculations convert amounts to integer cents before adding, subtracting, or computing tax/discounts, while PostgreSQL stores `NUMERIC(12,2)`.
- **Rationale**: Prevents floating-point rounding drift in receipts, balances, and expense totals.

## 4. Known Limitations & Future Scalability

- **Offline Mutations**: Offline mode displays cached read-only queries and warns users via `OfflineBanner`; mutations require connectivity (offline sync queue deferred to a future phase).
- **Multi-Location**: Schema currently uses a singleton `shop_settings` row. Expanding to multiple branches only requires adding a `branch_id` foreign key across operational tables and RLS helpers.
