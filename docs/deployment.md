# Deployment, Environments & Recovery

## 1. Environments

Maintain three isolated Supabase projects and corresponding `.env` / EAS environment profiles:

- **Development (`EXPO_PUBLIC_APP_ENV=development`)**: Local development and Expo Go testing (`Hypergloss (Dev)`).
- **Staging (`EXPO_PUBLIC_APP_ENV=staging`)**: Pre-release QA and CI integration test target (`Hypergloss (Staging)`).
- **Production (`EXPO_PUBLIC_APP_ENV=production`)**: Live shop operations (`Hypergloss`).

Never run `supabase/tests/001_business_rules_and_rls_test.sql` or destructive commands against Production.

## 2. CI/CD Pipeline (`.github/workflows/ci.yml`)

Triggered on pushes and PRs to `main` and `develop`:

1. `npm ci` (lockfile enforced)
2. `npm run typecheck` (`tsc --noEmit`)
3. `npm run lint` (`eslint .`)
4. `npm run format:check` (`prettier --check`)
5. `npm run test:ci` (Jest + RNTL)
6. `npx expo-doctor`
7. `npm audit --audit-level=high`
8. Optional `supabase-integration-tests` job executing all migrations and `supabase/tests/001_business_rules_and_rls_test.sql` against `TEST_SUPABASE_DB_URL` (gated by secret presence).

## 3. Standalone Builds (EAS Build)

While development uses Expo Go (`npx expo start`), the project is pre-configured for EAS standalone iOS/Android builds (`app.config.ts`):

```bash
eas build --platform android --profile production
eas build --platform ios --profile production
```

Production deployments require explicit owner/maintainer approval before running migrations or publishing updates.

## 4. Database Backup, Recovery & Rollback

- **Automated Backups**: Enable daily Point-in-Time Recovery (PITR) or scheduled `pg_dump` backups on the Production Supabase project before applying any schema migration.
- **Pre-Migration Backup**:
  ```bash
  pg_dump "$SUPABASE_DB_URL" --format=custom --file="backup_$(date +%Y%m%d_%H%M%S).dump"
  ```
- **Rollback Procedure**:
  1. Never edit previously applied migrations; add a new forward-fix migration (`0005_...sql`) for schema adjustments.
  2. If a critical release regression occurs, restore the pre-migration dump into a staging branch, verify data integrity, then promote/restore via `pg_restore` or Supabase Dashboard PITR.
