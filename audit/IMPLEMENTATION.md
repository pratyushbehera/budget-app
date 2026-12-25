# Responsive app

The signed-in app uses the same routes and data on phone and desktop. Home shows budget, recent activity and accounts. Expand analytics for detail. Open a transaction in Activity for available actions. Use Add inside a group to preselect it. Only the payer can choose their private account. Profile, notifications and categories remain in the menu.

The design directory is a reference. Run the frontend and server for actual use. Follow the root README for configuration and the Phase 2 guide for account setup. The transfer API has no transfer screen in this release.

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
