> Historical baseline at cc19440. The scripts now check the fixes. See [Phase 1](PHASE-1.md) for current behavior and migration checks.

# FinPal Phase 0 • main cc19440

Scope covers group entry, allocation, payer attribution and settlement. The probes use synthetic users only. No production connection, migration or application edits. No physical phone, installed PWA, live authentication, MongoDB persistence or offline sync was tested. Edit, delete, invite acceptance and legacy record reconciliation remain to be verified.

## Evidence and Phase 1 acceptance criteria

1. **Rounding.** Open Goa Trip with three members, add a transaction and enter 100. The React hook rounds each share independently. The form warns that 99.99 differs from 100. Entering 1500 removes the warning. Separately, the create controller accepted the rounded payload with a one-paisa imbalance. This does not imply the UI submitted it. Allocate in paise with deterministic remainder distribution, validate the sum on create and edit, and test equal, exact and percentage splits.
2. **Payer and categories.** A created a ₹1,500 dinner paid by B. The ordinary create path made zero category inserts. It retained A’s category ID. Transaction history filters by payer, so B can see A’s category label. Dashboard classification uses B’s categories and can omit that entry. Confirm this read path with persisted fixtures. Separate group labels from personal mappings, record only each person's share as spending and require confirmation before affecting another member’s account.
3. **Settlement.** In server/controllers/groupController.js, settleUp looks up Settlement by name globally. With no match it creates an Expense category for the sender. The next sender reused the first sender’s ID. Use a distinct settlement record, exclude it from spending and prevent any personal category writes. Inventory legacy records before migration. Never delete categories by name alone.
4. **Balances.** getGroupSummary returned −500/+1000/−500 and −300 for A after paying ₹200. A separate ₹0.01 debt produced no settlement suggestion because the threshold excludes exactly one paisa. Compare integer paise against zero and reconcile every ledger after edits, deletions and repayments.
5. **Mobile.** At 360 × 740 the required category placeholder is clipped, notes consume the first screen and the locked group is called optional. Save starts at y=654 while Equal starts at y=860. Both buttons are 36 px high. Put amount, payer and split preview first, make category optional for groups, collapse notes and recurring controls, and keep errors visible near Save. Verify at 320/360/390 px with keyboard and standalone mode.

[Initial form](entry.png) · [Scrolled split](split.png)

## Reproduction from repository root

Node 24.22.3. Install dependencies with npm ci --ignore-scripts in frontend and server separately. Run node audit/groups.cjs in a separate process. This replaces database methods in memory and runs actual controllers with Mongoose validation. Expected baseline is five passing checks and four failed invariants (exit 1). Exit 2 indicates a probe error.

For the UI use Playwright available to Node and Chromium at /usr/bin/chromium or set CHROMIUM. In frontend run:

    VITE_BACKEND_URL=http://127.0.0.1:4173 npm run build
    npm run preview -- --host 127.0.0.1 --strictPort

From repository root run node audit/mobile.cjs. CAPTURE=1 writes entry.png and split.png in the working directory. This reproduces the existing warning, so update the assertion when fixed. API responses are intercepted, external requests blocked and service workers disabled.

## Baseline

Vite production build passed. Main JS chunk 611.09 kB (185.65 kB gzip), above the 500 kB warning threshold. npm run lint failed in frontend (180 errors, 25 warnings) and server (709 errors, 35 warnings). No automatic lint fixes applied. The tracked frontend contains a manifest but no service worker registration was identified in src. Verify deployed offline behavior separately.
