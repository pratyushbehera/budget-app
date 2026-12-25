# FinPal release checklist

Phase 7 is a workspace release candidate. No hosted deployment or production data migration has run. SMS remains deferred.

## Reproduce the checks

Use Node 24 with npm. Install dependencies from the server and frontend lockfiles. Run from the repository root.

```sh
npm ci --prefix server
HUSKY=0 npm ci --prefix frontend
npm run lint --prefix server
npm run lint --prefix frontend
npm test --prefix server
npm run test:imports --prefix frontend
VITE_BACKEND_URL='' npm run build --prefix frontend
MONGOD=/path/to/mongod CHROMIUM=/path/to/chromium bash audit/browser-checks.sh
```

Playwright must resolve from audit. For a temporary installation, see .github/workflows/verify.yml. The checks use a real local Express app, temporary MongoDB and synthetic users. No personal financial data or production credentials are needed. The workflow verifies pushes and pull requests once published, then packages a same-origin frontend artifact. It has read-only repository permissions and no deployment step.

## Before deployment

1. Compare the planned source with the current remote default branch. Resolve intervening changes and review the workflow before publishing. Automated deployment integrations may deploy a branch on push.
2. Take a consistent snapshot. Restore it into an isolated staging database and test rollback. Follow [account migration](PHASE-2.md). Verify unique indexes for transaction IDs, owner and account name, owner and transfer request ID, and recurring rule and due date. Resolve historical duplicates manually before enabling writes. No historical balances, expense categories or rollover records are backfilled.
3. Configure server-only MONGODB_URI, JWT_SECRET, FRONTEND_URL, CRON_SECRET, EMAIL_PROVIDER=brevo, BREVO_SMTP_HOST, BREVO_SMTP_PORT, BREVO_SMTP_USER, BREVO_SMTP_PASS, BREVO_FROM_NAME and BREVO_FROM_EMAIL. AI features use GOOGLE_API_KEY. Keep credentials out of frontend variables and archives.
4. Deploy server first using server/index.js for Vercel or npm start for a persistent process. Verify database readiness with an authenticated account read. Confirm unauthenticated calls return 401 and financial API responses use private, no-store. The root status alone does not establish database readiness.
5. Deploy frontend/dist on HTTPS at the site root. The same-origin build needs /api forwarded to Express before the SPA rewrite. For a separate backend set VITE_BACKEND_URL to the API origin without a trailing slash and rebuild. Serve /sw.js as JavaScript and revalidate on update.
6. Configure BACKEND_URL and CRON_SECRET for GitHub Actions. Use one recurring scheduler. The repository keeps GitHub Actions at 21:30 UTC and removes the second scheduled trigger in Vercel. Existing Vercel projects must pick up that configuration. Daily and weekly notifications use UTC calendar days. Review pending recurring entries before catching up missed runs. Each invocation advances one due interval per rule.
7. Test sign-in, verification emails, logout and a second user, account transfers, group payer changes, import retries, reporting, charts and the installed PWA on physical iOS and Android devices. Verify online recovery and an update from the previous production build. The worker supplies an offline page for navigations only. It does not persist balances, queue payments or synchronize offline changes.

## Rollback

Pause writes and scheduled jobs. Preserve a copy of post-release changes. Restore the previous matching web and API versions, and restore or reconcile data following the account migration guide before reopening traffic. A rollback to a build without worker registration should also serve an unregistering service worker at /sw.js during the transition.

## Review boundaries

The release checks cover key authenticated routes and ledger invariants. No third-party email, AI, cloud hosting or production scheduler calls are tested. This is a code review and regression suite, not an independent security certification. Bank imports support INR CSV, TSV, OFX and QFX. See [import limitations](IMPORTS.md).
