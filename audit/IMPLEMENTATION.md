# Responsive app

The signed-in app uses the same routes and data on phone and desktop. Home shows budget, recent activity and accounts. Expand analytics for detail. Open a transaction in Activity for available actions. Use Add inside a group to preselect it. Only the payer can choose their private account. Profile, notifications and categories remain in the menu.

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

On Home, tap an account to rename it, change its type or make it the default for new personal entries. The opening balance and historical postings stay intact. Enable Savings goal, give it a name and enter a target. Each account supports one optional goal. Its full current balance counts toward the target, so use a dedicated wallet for separate savings. A withdrawal can reopen a completed goal. Turning off the goal and saving removes only the target.

With two accounts, choose Transfer on Home to record a movement in INR. This is a ledger entry and can produce a negative balance. It does not initiate a bank payment or change the monthly budget. Transfer history shows 50 entries per page. Reversing a transfer preserves its history and removes its effect from both accounts.

PUT /api/v1/accounts/:id accepts name and type plus an optional goal object with name and targetPaise (positive integer). Omit goal to retain it or pass null to clear it. Existing accounts require no migration. Deploy the API before the frontend.

The browser integration check above exercises account creation, goal completion after reload, reversal, budget invariance and default selection. Set CAPTURE to an existing directory for screenshots.
