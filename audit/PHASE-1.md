# Phase 1 group accounting

## Behavior

The existing MongoDB transaction collection stores group expenses and settlements as distinct kinds. Amounts remain in rupees at the persistence boundary. The ledger computes balances in integer paise. Equal and percentage splits use largest remainders with visible member order as the tie breaker. Only active registered members can participate in new splits. Exact shares may be zero. The API rejects negative, duplicate, invalid and unreconciled shares.

Personal history and dashboard count each recorded participant's share under Group expense. No personal category is created. The payer can edit the full amount from history. Nonpayers see their share without edit controls. New settlements require the sender to sign in and cannot exceed the smaller outstanding balance. Settlements adjust balances without increasing total paid for expenses. Settlement records cannot be edited as expenses.

## Verification

Run npm test from server after installing its locked dependencies. The controller tests stub persistence and exercise Mongoose validation. The accounting tests also import the production browser allocation helper. For mobile testing use the production build and preview commands in README.md, then run node audit/mobile.cjs from the repository root. The current test verifies a second payer and exact POST payload using a 360 × 740 Chromium viewport and synthetic API responses.

## Existing data and rollout

1. Take a restorable snapshot. Use an access-controlled staging copy and export transactions as a JSON array with numeric rupee amounts. Keep the export outside Git. From the repository root run **node audit/legacy.cjs < /private/transactions.json**. This reads standard input and reports record IDs and review reasons. It does not write to MongoDB.
2. Cross-check flagged rows against membership, category owners and group activity. The legacy settlement heuristic requires both the old category and generated notes. Confirm against activity before tagging. Reconcile email-only shares to verified IDs. Review old recurring rules with splits but no group. Never infer a payer from a category.
3. For mismatched amounts confirm intended allocations with the group. Summaries and settlement writes return 409 with the affected expenses in review until mismatches are corrected. Differences explained by older clients rounding each share separately (up to half a paisa per share, at least one paisa) are not mismatches. Participants keep their stored share and the payer absorbs the leftover paise. Do not automatically redistribute old debts. Preserve original IDs, amounts and participant records in a reversible change log. Do not delete personal categories by name.
4. Compare per-member balances, total spending and repayment history on staging. Verify edit, delete, repeated and simultaneous payments with real MongoDB before release. The current balance read and settlement insert are separate operations, so concurrent different requests can race. Verify pending invites, older clients and recurring approval. Deploy compatible server and client together. Older code expects group category IDs and must not process new records.
5. If reconciliation fails, stop writes, retain any post-snapshot changes, and restore the matching data and application versions together. No production migration has been run.
