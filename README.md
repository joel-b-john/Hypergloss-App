# Hypergloss Car Wash & Detailing Management System

Production-grade Expo Go (React Native) + Supabase mobile application for car wash and detailing shop operations: wash job intake and bay Kanban tracking, customer and vehicle registry, historical-price-safe service catalog, idempotent partial payments, server-timestamped staff attendance, expense tracking, and database-aggregated financial reports.

## Key Capabilities

- **Dashboard & Today's Pulse**: Real-time revenue, order volume, customer count, average ticket, and live bay status breakdown aggregated in PostgreSQL (`get_dashboard_summary`).
- **Wash Jobs & Kanban Board**: Multi-service order creation with historical price snapshots, integer-cents arithmetic, strict status state machine (`queued -> in_progress -> quality_check -> ready -> delivered`), and Supabase Realtime sync.
- **Idempotent Payments**: Partial and full payments protected by `FOR UPDATE` row locking and client-generated `idempotency_key`s (`record_payment` / `void_payment`).
- **Staff Attendance**: Server-generated check-in/check-out timestamps (`clock_in_staff`, `clock_out_staff`), duplicate shift prevention, and audited manager/owner corrections (`attendance_audit_logs`).
- **Role-Based Access Control**: `owner`, `manager`, and `staff` enforced both in UI (`src/core/security/rbac.ts`) and PostgreSQL RLS + `SECURITY DEFINER` RPCs.

## Quick Start (Local Development)

### 1. Prerequisites

- Node.js 22+ (tested on Node 24) and npm
- [Expo Go](https://expo.dev/go) installed on iOS or Android (no Android Studio / Xcode required)
- A Supabase project (cloud or local Supabase CLI)

### 2. Install Dependencies

```bash
npm ci
```

### 3. Configure Environment Variables

```bash
cp .env.example .env
```

Edit `.env` and fill in your Supabase project credentials:

```env
EXPO_PUBLIC_APP_ENV=development
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
EXPO_PUBLIC_DEFAULT_CURRENCY=USD
EXPO_PUBLIC_DEFAULT_LOCALE=en-US
EXPO_PUBLIC_DEFAULT_TIMEZONE=UTC
```

### 4. Apply Database Migrations & Seed Data

Run the SQL files in order against your Supabase PostgreSQL database (via Supabase SQL Editor or `supabase db push` / `psql`):

1. `supabase/migrations/0001_initial_schema.sql`
2. `supabase/migrations/0002_rls_policies.sql`
3. `supabase/migrations/0003_rpc_functions.sql`
4. `supabase/migrations/0004_storage_and_realtime.sql`
5. `supabase/seed.sql`

Deploy the Edge Function for owner-only staff provisioning:

```bash
supabase functions deploy staff-admin
```

Create your initial owner user in Supabase Auth, then insert their row into `public.staff_profiles` with `role = 'owner'` and `is_active = true`.

### 5. Run with Expo Go

```bash
npx expo start
# Or if testing over a different network / firewall:
npx expo start --tunnel
```

Scan the QR code with Expo Go (Android) or Camera app (iOS).

## Verification Commands

```bash
npm run typecheck      # TypeScript strict check
npm run lint           # ESLint validation
npm run format:check   # Prettier check
npm run test           # Jest + React Native Testing Library suite
npx expo-doctor        # Expo SDK compatibility check
```

## Documentation Index

- [System Architecture & ADRs](docs/architecture.md)
- [Database Schema, ER Diagram & RPC Contracts](docs/database.md)
- [Security Architecture & Authorization Matrix](docs/security.md)
- [Deployment, Environments & Backup/Recovery](docs/deployment.md)
