# Phase 2 • Account and transfer foundation

The API tracks user-entered INR balances. It does not connect to a bank or initiate payments. Account screens are available on Home. Existing clients can continue without creating accounts.

## API

Send the existing bearer token. All paths below are relative to `/api/v1/accounts`. Money on these endpoints is integer paise, so ₹100 is 10000. The existing transaction endpoints still take rupees.

| Method and path | Request | Result |
|---|---|---|
| POST / | `{"name":"Everyday","type":"bank","openingPaise":500000}` | 201 and account. Types are bank, cash, wallet and [card](#credit-cards). Names are unique per owner. |
| GET / | None | Accounts with balancePaise and isDefault, default first. |
| PUT /:id/default | None | Most recently selected account becomes the default. Initially the first account by ID is used. |
| POST /transfers | `{"from":"<source ID>","to":"<destination ID>","amountPaise":25000,"requestId":"<unique client ID>"}` | 201 and transfer. Reuse the same request ID when retrying. An identical replay returns 200. Changed details return 409. |
| GET /transfers | Optional query `before=<last transfer _id>` | Up to 50 newest records, including reversals. |
| PUT /transfers/:id/reverse | None | Sets reversedAt once. Repeating the request leaves the original timestamp intact. |

A transfer contains both legs in a single document. It cannot change total cash, income, budget usage or spending. Both accounts must belong to the caller and differ. The tracker permits negative balances, including opening balances. To correct a transfer, reverse it and create a replacement with a fresh request ID.

## Linking transactions

Use optional `accountId` on POST /api/transactions, PUT /api/transactions/:id and POST /api/recurring-instances/:id/approve. Omit it to use the default for new personal entries or preserve a previous choice on edit. Send null to leave an entry unassigned or detach it. Without a configured account, new entries remain unassigned. History returns the account ID only for its owner.

Each assigned transaction stores one signed cash movement. New personal entries derive the sign from the owner's category. Edits preserve direction unless the category changes. Account balances use opening paise plus signed movements plus active incoming transfers minus active outgoing transfers. Balances include all recorded entries regardless of transaction date. Deletion removes the associated cash effect. Balances are computed on read, so measure query cost before large statement imports.

A group bill of ₹1,500 split three ways still counts as ₹500 spending per participant. Only the payer can explicitly assign the ₹1,500 outflow to their own account. Reassigning the payer clears the previous link. Repayments adjust group debt only. Each side can add one to their own account, as described below. Do not classify a repayment as income or spending.

## Group repayments

A settlement changes group debt and nothing else. The payer can settle part of the debt. Each participant then chooses their own account under Your repayments in the group, or under Group repayments on an account. The payer can also choose it while settling. The payer's account goes down and the receiver's goes up. Neither side can see whether the other chose an account. Spending, income, categories, rollover and reports stay the same.

Only the payer can reverse a settlement. The debt returns once and the record stays, marked as reversed. Account balances do not change. Each participant who had added the repayment sees a prompt to remove it from their own account. To correct an amount, reverse the settlement and settle again.

An account added after the repayment was recorded is not offered, because its opening balance already includes the money. If a balance was reconciled after an older repayment, the adjustment may already include it too, so check the balance preview before saving.

| Method and path | Request | Result |
|---|---|---|
| POST /api/groups/:groupId/settle | id, from, to and amount in rupees | The settlement. A retry with the same id returns the first one, even if it was reversed since. Changed details return 409. |
| PUT /api/groups/:groupId/settlements/:id/reverse | None | Sets reversedAt once. Payer only. |
| GET /repayments | Optional query groupId, before=<last _id> | Up to 50 newest repayments of the caller, with signed deltaPaise, accountId and the accounts that can be chosen. |
| PUT /repayments/:id | `{"accountId":"<account ID>"}` or null | Sets, moves or removes the caller's posting. :id is the settlement's _id. A reversed settlement accepts only null. |

The RepaymentPosting collection needs its unique index on (userId, transactionId). No backfill is needed. Deploy the API before the frontend. An older server ignores reversals and these postings, so do not roll back once they are in use. Two different settlements sent at the same moment can still exceed the debt, as noted in Phase 1. Reverse the extra one.

## Settling a person across groups

Groups shows one balance per person, added up over every group you both belong to. The amounts are the same suggestions each group page shows. A settlement clears all of them with one payment of the net amount. If you owe ₹500 in one group and are owed ₹200 in another, you pay ₹300 and both groups clear. When the amounts are equal, either person can clear them with no payment.

Each group stores its own settlement, and all of them share a hidden batch. Other group members see only their group's settlement. The batch counts once, as the net amount, in Your repayments, account balances and statement matching. The person who recorded it can reverse it, which restores every group together. They must still belong to all of those groups.

Only the person who owes overall can record it, always for the full amount. Settle part of a debt from the group page. A group with mismatched shares is left out until it is fixed. Debts to former members stay on the group page.

Suggestions now pair debtors and creditors in a fixed order. Before, they were sorted by amount, so clearing one suggestion could create another between the same two people. Balances are unchanged, but a group of four or more may suggest different pairs than before.

| Method and path | Request | Result |
|---|---|---|
| GET /api/groups/balances | None | people with netPaise and groups, and the groups on hold in review. Positive amounts are owed to the caller. |
| POST /api/groups/balances/:memberId/settle | `{"id":"<UUID>","legs":[{"groupId":"<ID>","deltaPaise":-50000}]}` | Settles exactly the amounts the caller saw. A retry with the same id returns the first result and finishes an interrupted one. If a balance changed, 409 and nothing is recorded. |

No migration is needed. Deploy the API before the frontend. Do not roll the server back once these settlements exist, because an older version would count each group's amount separately in accounts. The race between two different settlements noted above applies here too.

Tests: [API](settle-all.cjs) and [browser](settle-all-browser.cjs).

## Group links and PDF

The admin can create a QR code and link for a group. It lasts 7 days, and a new one ends the old one. Every member can show it while it is on. Anyone holding it can join without approval, after signing in and confirming. A signed-out visitor sees nothing about the group. Someone with a waiting invitation joins through that invitation. Removing a member turns the link off, because they may have saved it.

| Method and path | Request | Result |
|---|---|---|
| GET /api/groups/:groupId/join-link | None | link with token and expiresAt, or null. Members only. |
| POST /api/groups/:groupId/join-link | None | 201 and a new link. Admin only. |
| DELETE /api/groups/:groupId/join-link | None | Turns the link off. Admin only. |
| GET /api/groups/join/:token | None | Name, description, admin's first name, member count and whether the caller already joined. 404 when expired, replaced or unknown. |
| POST /api/groups/join/:token | None | Adds the caller once and returns groupId. |

Export PDF builds the report on the device, from the same balances the group page shows. It lists members, who pays whom, expenses with shares, and repayments. Account choices are private and never included. Text the bundled font lacks, such as Hindi and emoji, is drawn as pictures and can't be selected or searched. A group on hold lists the expenses to fix instead of balances.

No migration is needed. Deploy the API before the frontend. Tests: [links](join.cjs), [PDF](group-pdf.test.mjs) and [browser](join-browser.cjs).

## Credit cards

A card is an account of type card. Its balance is negative while money is owed, and screens show the amount owed. A purchase counts as spending on the day it is made. Paying the bill is a transfer from another account to the card, so it changes no income, spending, category, rollover or report. Record cards from Home, Add account.

- A card needs statementDay and dueDay (1 to 31, shortened to the last day of short months) and can have limitPaise. An account cannot change to or from a card, and a card has no savings goal.
- A bill covers purchases up to and including the statement day and appears the day after. It is due on the first due day after that. Every payment, refund and other credit reduces the latest bill first, whatever its date. The bank may treat a late refund differently.
- openingPaise is minus the amount owed. openingBilledPaise is the part of it that was still due on the last bill. The rest joins the next bill.
- Interest, fees, minimum due and EMIs are not calculated. Add fees as expenses.
- The recurring job reminds the owner three days before the due date and on it, while part of the bill is unpaid.

GET / returns card and, for cards, bill with billPaise, dueDate, overdue, closedOn and nextCloseOn. POST / and PUT /:id accept card. Omit card on PUT to keep it. No migration is needed. Deploy the API before the frontend. Do not roll the server back once cards exist, because older versions refuse to save the type.

Tests: [bill dates](card-bill.test.mjs), [API](cards.cjs) and [browser](card-browser.cjs).

## Linking older transactions

Open an account on Home and choose Link older transactions. The list holds unassigned personal entries dated up to the day the account was added (India time), because the opening balance already includes them. Filter by month or category, select entries, check the count and net total, then link. Later unassigned entries are not listed. Assign those from Edit transaction, which changes the balance.

Linking never changes an account balance, savings progress, spending, rollover or reports. A linked entry stores a posting with deltaPaise 0 and a historyBatchId. It stays at zero through later edits, deletion and a move to another account. To let an entry affect a balance, set its account to none in Edit transaction, save, then assign it again.

| Method and path | Request | Result |
|---|---|---|
| GET /:id/history | Optional query month=YYYY-MM, categoryId | Up to 200 newest eligible entries with version and signed deltaPaise, plus cutoff, more and needsReview (entries left out for an unusable amount or category). |
| POST /:id/history | `{"requestId":"<unique client ID>","entries":[{"id":"<_id>","version":0}]}` | 201 and batch. An identical retry returns 200 and finishes an interrupted batch. If any entry is stale or not eligible, 409 lists it in conflicts and nothing is linked. |
| GET /:id/history/batches | Optional query before=<last batch _id> | Up to 20 newest batches. linked counts the entries still linked by that batch. |
| PUT /:id/history/batches/:batchId/undo | None | Unassigns entries still linked by the batch and keeps other edits. conflicts reports entries moved to another account or no longer available. Safe to repeat. |

The HistoryBatch collection needs its unique index on (userId, requestId). No backfill is needed. Deploy the API before the frontend. An older server keeps the zero amount unless the entry's category changes, so do not leave it running after entries are linked.

## Migration and rollback

1. Snapshot the database and verify restore on staging. Use a local transaction export from mongoexport with --jsonArray, default relaxed JSON and numeric rupee amounts. Keep the export outside the repository.
2. Run `node audit/account-preview.cjs < /private/transactions.json` from the root. It only counts linked, unassigned, group-confirmation, settlement and review records. It cannot confirm category or account ownership from a transaction export alone. Run the Phase 1 group audit separately.
3. Verify unique indexes on accounts (userId, name), transfers (userId, requestId) and transactions (id). Check the sparse posting index. Run the integration test below on a disposable instance. No historical rewrite is required.
4. For a forward-only start, enter current balances and leave earlier entries unassigned. For historical reconciliation, start with balances immediately before the first linked entry, then explicitly assign verified records. Never count the same history in both opening balances and transactions. Compare totals with statements before rollout.
5. If rolling back, pause writes, export new account, transfer and posting data, then restore matching application and data snapshots in staging. Older servers cannot maintain cash movements on edits. Reconcile post-snapshot activity before resuming writes.

## Tests

Install locked server dependencies, then run `npm test` from server. Run `MONGOD=/path/to/mongod npm run test:accounts` for MongoDB integration. The test launches a disposable local process and Express router with synthetic accounts. It overrides MONGODB_URI with a disposable loopback connection. MongoDB 8.0.12 and Node 24 were used for verification.

## Goals

Open Goals from the menu or the Plan page. A goal has a name, a target and an optional deadline month. Progress is the sum of its contributions. The monthly amount uses the same rule as account goals. Goals tracked by an account balance are listed below and are changed under Accounts.

A contribution only marks money as saved. It is stored apart from transactions, so it never changes spending, income, budgets or account balances. With two accounts that aren't cards, a contribution can also record a transfer between them. That transfer then decides whether the contribution counts: reversing it in Transfer history removes the contribution from the goal, and removing the contribution reverses it. Its amount can't be edited, only removed and added again.

Deleting a goal deletes its contribution history. Transfers and balances stay.

- GET and POST /api/v1/goals, PUT and DELETE /api/v1/goals/:id. Body: name, targetPaise and optional dueMonth (YYYY-MM). Names are unique per person.
- GET and POST /api/v1/goals/:id/contributions, PUT and DELETE /api/v1/goals/:id/contributions/:entryId. Body: amountPaise, date, and for a new one requestId and optional move with from and to. Sending the same requestId again adds nothing.
- Deploy the backend before the frontend.
