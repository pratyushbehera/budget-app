# FinPal release checklist

Phase 8 is a workspace release candidate. No hosted deployment or production data migration has run. SMS remains deferred.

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
3. Configure server-only MONGODB_URI, JWT_SECRET, FRONTEND_URL, CRON_SECRET, EMAIL_PROVIDER=brevo, BREVO_SMTP_HOST, BREVO_SMTP_PORT, BREVO_SMTP_USER, BREVO_SMTP_PASS, BREVO_FROM_NAME and BREVO_FROM_EMAIL. AI features use GOOGLE_API_KEY. Device notifications use VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY from `npx web-push generate-vapid-keys`. Keep the pair: replacing it disconnects every device until its owner turns notifications on again. Without the pair the app hides the switch. Keep credentials out of frontend variables and archives.
4. Deploy server first using server/index.js for Vercel or npm start for a persistent process. Verify database readiness with an authenticated account read. Confirm unauthenticated calls return 401 and financial API responses use private, no-store. The root status alone does not establish database readiness.
5. Deploy frontend/dist on HTTPS at the site root. The same-origin build needs /api forwarded to Express before the SPA rewrite. For a separate backend set VITE_BACKEND_URL to the API origin without a trailing slash and rebuild. Serve /sw.js as JavaScript and revalidate on update.
6. Keep scheduled jobs disabled pending rollout approval. See [Recurring bills and daily reminders](SCHEDULES.md) for deployment order, India-time schedules, limited catch-up and verification.
7. Test sign-in, verification emails, logout and a second user, account transfers, group payer changes, import retries, reporting, charts and the installed PWA on physical iOS and Android devices. Verify online recovery and an update from the previous production build. The worker supplies an offline page for navigations only. It does not persist balances, queue payments or synchronize offline changes.

## Rollback

Pause writes and scheduled jobs. Preserve a copy of post-release changes. Restore the previous matching web and API versions, and restore or reconcile data following the account migration guide before reopening traffic. A rollback to a build without worker registration should also serve an unregistering service worker at /sw.js during the transition.

## Review boundaries

The release checks cover key authenticated routes and ledger invariants. No third-party email, AI, cloud hosting or production scheduler calls are tested. This is a code review and regression suite, not an independent security certification. Bank imports support INR PDF, CSV, TSV, OFX and QFX. See [import limitations](IMPORTS.md).

## Phase 8 local staging

The same-origin build can run through the actual login and account-switching flows with STAGE_WEB. Build with an empty VITE_BACKEND_URL and use the prerequisites above. Run this from the repository root.

```sh
STAGE_WEB=1 MONGOD=/path/to/mongod CHROMIUM=/path/to/chromium node audit/accounts.integration.cjs
```

Add INSTALL_PWA=1 to test installation with Chromium supporting the DevTools PWA domain. Add CAPTURE pointing to an existing output directory for screenshots. The script creates a temporary database and browser profile, serves the compiled files at the root and routes /api requests to the exported Express app. It signs in two synthetic users, checks category operations, balance masking, private profile fields, logout, relaunch and mobile route widths. The optional install check sets the Chromium launch preference to standalone, verifies the actual display mode, reloads offline, reconnects and uninstalls the temporary app. The hosted workflow runs the same-origin checks without the optional desktop installation.

Local verification used Chromium 156, a 390 × 844 touch viewport and a 1366 × 900 desktop viewport. The install check ran in desktop Chromium. The mobile layout checks emulate a phone. The new-install check does not exercise an upgrade from a live version. No hosted environment, real mailbox, external AI or financial account was used.

### Remaining device and hosting checks

- On physical iOS Safari and Android Chrome, install from HTTPS and relaunch while signed in. Confirm the dashboard opens and the install prompt stays hidden.
- Check safe areas, keyboard clearance for split inputs and chat, scrolling to the last row, and navigation after rotation. Test logout and a different account on each device.
- Test a service worker update from the previous build and an offline launch. Confirm that retry restores the signed-in view once connectivity returns.
- Verify hosted routing and the deployment-specific backend URL, sign-up and reset email delivery, scheduled jobs and backup restoration in an isolated staging environment before production rollout.
