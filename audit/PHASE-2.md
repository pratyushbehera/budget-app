# Phase 2 • Account and transfer foundation

The API tracks user-entered INR balances. It does not connect to a bank or initiate payments. Account screens are planned for Phase 5. Existing clients can continue without creating accounts.

## API

Send the existing bearer token. All paths below are relative to `/api/v1/accounts`. Money on these endpoints is integer paise, so ₹100 is 10000. The existing transaction endpoints still take rupees.

| Method and path | Request | Result |
|---|---|---|
| POST / | `{"name":"Everyday","type":"bank","openingPaise":500000}` | 201 and account. Types are bank, cash and wallet. Names are unique per owner. |
| GET / | None | Accounts with balancePaise and isDefault, default first. |
| PUT /:id/default | None | Most recently selected account becomes the default. Initially the first account by ID is used. |
| POST /transfers | `{"from":"<source ID>","to":"<destination ID>","amountPaise":25000,"requestId":"<unique client ID>"}` | 201 and transfer. Reuse the same request ID when retrying. An identical replay returns 200. Changed details return 409. |
| GET /transfers | Optional query `before=<last transfer _id>` | Up to 50 newest records, including reversals. |
| PUT /transfers/:id/reverse | None | Sets reversedAt once. Repeating the request leaves the original timestamp intact. |

A transfer contains both legs in a single document. It cannot change total cash, income, budget usage or spending. Both accounts must belong to the caller and differ. The tracker permits negative balances, including opening balances. To correct a transfer, reverse it and create a replacement with a fresh request ID.

## Linking transactions

Use optional `accountId` on POST /api/transactions, PUT /api/transactions/:id and POST /api/recurring-instances/:id/approve. Omit it to use the default for new personal entries or preserve a previous choice on edit. Send null to leave an entry unassigned or detach it. Without a configured account, new entries remain unassigned. History returns the account ID only for its owner.

Each assigned transaction stores one signed cash movement. New personal entries derive the sign from the owner's category. Edits preserve direction unless the category changes. Account balances use opening paise plus signed movements plus active incoming transfers minus active outgoing transfers. Balances include all recorded entries regardless of transaction date. Deletion removes the associated cash effect. Balances are computed on read, so measure query cost before large statement imports.

A group bill of ₹1,500 split three ways still counts as ₹500 spending per participant. Only the payer can explicitly assign the ₹1,500 outflow to their own account. Reassigning the payer clears the previous link. Repayments still adjust group debt only. Sender and receiver account confirmation for settlement cash flows remains future work. Do not classify a repayment as income or spending.

## Migration and rollback

1. Snapshot the database and verify restore on staging. Use a local transaction export from mongoexport with --jsonArray, default relaxed JSON and numeric rupee amounts. Keep the export outside the repository.
2. Run `node audit/account-preview.cjs < /private/transactions.json` from the root. It only counts linked, unassigned, group-confirmation, settlement and review records. It cannot confirm category or account ownership from a transaction export alone. Run the Phase 1 group audit separately.
3. Verify unique indexes on accounts (userId, name), transfers (userId, requestId) and transactions (id). Check the sparse posting index. Run the integration test below on a disposable instance. No historical rewrite is required.
4. For a forward-only start, enter current balances and leave earlier entries unassigned. For historical reconciliation, start with balances immediately before the first linked entry, then explicitly assign verified records. Never count the same history in both opening balances and transactions. Compare totals with statements before rollout.
5. If rolling back, pause writes, export new account, transfer and posting data, then restore matching application and data snapshots in staging. Older servers cannot maintain cash movements on edits. Reconcile post-snapshot activity before resuming writes.

## Tests

Install locked server dependencies, then run `npm test` from server. Run `MONGOD=/path/to/mongod npm run test:accounts` for MongoDB integration. The test launches a disposable local process and Express router with synthetic accounts. It never uses MONGODB_URI. MongoDB 8.0.12 and Node 24 were used for verification.

## Later phases

- Savings goals should allocate existing funds without duplicate spending. A contribution that moves money should link to one transfer.
- Rollover should adjust the next period's budget allocation without creating cash movements.
- Statement, CSV and SMS imports should stage proposed entries by owner and account, deduplicate before confirmation, then use the same transaction and transfer rules. Keep raw messages out of the ledger.
- Before release, verify production indexes and performance, and add recovery for an interruption between recurring transaction creation and updating its approval status. The deterministic transaction ID prevents a second charge but cannot finish that status update by itself.
