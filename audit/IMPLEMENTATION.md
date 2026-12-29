# Responsive app

The signed-in app uses the same routes and data on phone and desktop. Home shows budget, recent activity and accounts. Expand analytics for detail. Open a transaction in Activity for available actions. Use Add inside a group to preselect it. Only the payer can choose their private account. Notifications open from the bell in the header, which shows the unread count. Profile and categories remain in the menu.

The design directory is a reference. Run the frontend and server for actual use. Follow the root README for configuration and the Phase 2 guide for account setup. See the account and savings guide below for transfers.

## Local verification

Install frontend and server dependencies first. Use Node with Playwright resolvable from audit (for example, install playwright in a temporary directory and set NODE_PATH to its node_modules). Set CHROMIUM to a Chromium executable if outside /usr/bin/chromium. Run from the repository root.

```sh
(cd server && npm test)
(cd frontend && VITE_BACKEND_URL=http://127.0.0.1:4173 npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort)
```

In a second terminal run the following checks. The preview URL above is for tests only. Build with the actual API URL for deployment.

```sh
node audit/responsive.cjs
node audit/mobile.cjs
CHECK_BROWSER=1 MONGOD=/path/to/mongod node audit/accounts.integration.cjs
```

The first two scripts use synthetic API responses. Set CAPTURE to an existing directory for responsive screenshots. The final check uses a temporary database and a local Express server. It verifies the persisted dashboard and bank balance after personal spending and a friend-paid split. It bypasses interactive sign-in.

Before release, test installed mode on iOS and Android, including keyboard clearance, safe areas, updates from the previous service worker and sign-in with a staging account.

## Accounts and savings

Home lists up to three accounts and three credit cards, with a total for each and a button to show more. Settings (the profile page) lists all of them with the same actions.

Tap an account to rename it, change its type or make it the default for new personal entries. The opening balance and historical postings stay intact. Enable Savings goal, give it a name and enter a target. Each account supports one optional goal. Its full current balance counts toward the target, so use a dedicated wallet for separate savings. A withdrawal can reopen a completed goal. Turning off the goal and saving removes only the target.

With two accounts, choose Transfer on Home to record a movement in INR. This is a ledger entry and can produce a negative balance. It does not initiate a bank payment or change the monthly budget. Transfer history shows 50 entries per page. Reversing a transfer preserves its history and removes its effect from both accounts.

PUT /api/v1/accounts/:id accepts name and type plus an optional goal object with name and targetPaise (positive integer). Omit goal to retain it or pass null to clear it. Existing accounts require no migration. Deploy the API before the frontend.

The browser integration check above exercises account creation, goal completion after reload, reversal, budget invariance and default selection. Set CAPTURE to an existing directory for screenshots.

## Monthly reports and rollover

On Home, use Change period to select a month and expand Monthly report. The comparison uses the full previous calendar month, including categories with no activity this month. The current month includes all entries dated in that month, so an incomplete month may appear lower. Net savings is income less spending. Shared expenses use your share. Transfers and settlements are excluded. Hide balances to hide the report.

The plan editor sets a reusable monthly base. Historic base plans were never stored, so preview the previous month's surplus against the current plan before choosing Carry over. For example, if the base is ₹1,000 and last month’s expenses were ₹750, enabling rollover adds ₹250 to the selected month. This does not move funds or edit category limits.

Only the selected month changes. Enabling freezes the source base, while edits to the previous month's expenses recalculate the surplus. A later plan edit changes the destination base. Remove rollover and enable again to use an updated source base. Neither a deficit nor an older rollover is passed on.

GET /api/dashboard?month=YYYY-MM includes report amounts in integer paise. PUT /api/v1/plans/:month/rollover takes enabled (boolean) and, when enabling, base (the displayed base in paise). The server verifies the base against the authenticated user's plan and expense categories. The optional rolloverBases map needs no migration. Deploy the server before the frontend. The existing account integration command also runs month-report.cjs.

### Savings deadlines

Open an existing account on Home, enable Savings goal, enter the target and optionally choose a deadline month. Save changes to update the account card. Clear deadline to retain the goal without a schedule. Old goals require no migration. Deploy the account API before the client.

The account's entire balance counts. The remaining amount includes any overdraft. Divide it by calendar months from the device's current month through the deadline month, inclusive, rounding up to a whole paise. For example, ₹100 over three months suggests ₹33.34 per month. The estimate recalculates from the latest balance, including transactions, transfers and reversals. It does not track installments, reserve funds or trigger automatic transfers. Completed goals take precedence over overdue status.

PUT /api/v1/accounts/:id accepts an optional goal.dueMonth in YYYY-MM format. Replacing the goal without dueMonth removes the deadline. Sending goal as null removes the goal without changing the account balance.

### Phase 10 · Category comparisons and spending trends

Open Home → Monthly report in month mode. Choose Last month or 3-month avg. The average uses the three calendar months before the selected month, including zeros, rounded to the nearest paise. Recorded amounts appear even when the selected month is incomplete. A category with no baseline shows “No prior spend” instead of an undefined percentage. Categories are sorted by selected spend, then comparison spend.

Open a category row for its history or choose Six-month trend for the total. The picker includes categories with spending anywhere in the six-month window, even when they have dropped out of both comparison periods. Bars scale to the largest month in the selected series. Income, transfers and settlements are excluded. Group costs use only the signed-in member's share.

GET /api/dashboard?month=YYYY-MM adds report.trends, a list of category names with six integer paise amounts from oldest to selected month. The existing rolling query supplies the data. No migration or additional query is required. Deploy the API before the client. Older responses still show previous-month amounts.

Run npm test --prefix server for comparison math. The existing audit/browser-checks.sh suite covers the year boundary, user isolation, missing months, category selection, shared expenses and aggregate totals.

### Phase 12 · Account reconciliation

Home → select an account → Reconcile balance. Enter the current balance in INR, including a minus sign for an overdraft. Matching balances need no correction. Check for missing transactions first. If the difference is real, review the signed adjustment and enter a short reason without sensitive bank details. Record adjustment saves it immediately. Use History to check the time, reason, difference and before/after balances. To correct a mistake, reconcile again with the right amount. Earlier entries stay visible.

This is a present-day balance comparison. It does not match individual bank entries, initiate transfers or change the original opening balance. The full corrected balance counts toward savings goals. Adjustments are independent of transactions and have no effect on spending, income, budget rollover or reports. Later edits to older transactions still change the current balance. Refresh and compare again after importing or editing transactions.

Deploy the API first. No backfill is needed. The new BalanceAdjustment collection requires unique indexes on (userId, requestId) and (userId, accountId, sequence). The account list returns adjustmentVersion, initially zero. POST /api/v1/accounts/:id/adjustments takes recordedPaise, actualPaise, version, reason and requestId. Only the server computes the signed delta. Concurrent adjustments for the same version cannot both succeed. Retries with identical request data return the existing entry. Stale comparisons return HTTP 409. The balance read and insert do not lock unrelated transaction and transfer writes. A simultaneous posting remains additive, so compare again if the refreshed balance differs from the bank.

GET /api/v1/accounts/:id/adjustments returns up to 20 entries newest first. Use the last sequence as the exclusive before cursor. Both endpoints enforce account ownership. Run the existing account integration and browser suites for concurrency, user isolation, arithmetic, savings and report regression tests.
