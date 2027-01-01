# FinPal roadmap

**Merged · Phases 14, 15, 17, 19, 20, 21 and 22** — In main since PRs [36](https://github.com/pratyushbehera/budget-app/pull/36), [50](https://github.com/pratyushbehera/budget-app/pull/50), [51](https://github.com/pratyushbehera/budget-app/pull/51), [52](https://github.com/pratyushbehera/budget-app/pull/52), [54](https://github.com/pratyushbehera/budget-app/pull/54), [55](https://github.com/pratyushbehera/budget-app/pull/55) and [56](https://github.com/pratyushbehera/budget-app/pull/56).

**In review · Phase 23** — On branch claude/project-thread-5lx654. The owner asked for phases 20–23 on 31 Dec 2026. Phases 16 and 18 are still open. A phase number does not imply release approval.

## Starting point on main

Through Phase 13 and the session and theme fixes in [3a57c59](https://github.com/pratyushbehera/budget-app/commit/3a57c59), FinPal supports group splits, accounts and transfers, savings deadlines, monthly comparisons, rollover, statement imports, reconciliation and recurring bill forecasts. Existing users can create an account with today's balance. Older transactions remain unassigned.

Read [agents.md](agents.md), [implementation notes](audit/IMPLEMENTATION.md) and the [release checklist](audit/RELEASE.md) first. Confirm the selected phase and any unresolved financial rules with the owner before coding. Update this file with the branch, decisions, test evidence and remaining work at handoff. Mark a phase merged only after checking main.

## 14 · Assign older transactions to accounts

**Why first** — Existing users need to organize their history without counting money already reflected in today's balance twice.

- [x] Start from an account. Filter unassigned personal transactions by month and category, select a batch and preview the count, signed total and resulting balance.
- [x] Decide how to represent history already covered by an opening balance. Recommend preserving today's balance by default. Require explicit confirmation for any balance change and explain its effect on savings progress.
- [x] Recheck ownership, amounts and eligibility on the server. Exclude transfers, settlements, adjustments, group entries and previously linked rows. Reject stale selections and make retries safe.
- [x] Record each batch and support undo without overwriting later edits. Show conflicts for review.

**Decision (28 Dec 2026)** — The owner chose to keep today's balance unchanged. No option to change it is offered. Only entries dated up to the day the account was added are eligible. See [linking rules](audit/PHASE-2.md) and [tests](audit/history.cjs).

**Acceptance example** — Starting at ₹10,000, linking an earlier ₹500 expense already covered by that balance leaves ₹10,000. A retry has no effect. Undo restores the unassigned row. Spending, rollover and reports stay identical throughout. Test mixed income and expense, concurrent edits and another user's IDs.

Start with [account rules](audit/PHASE-2.md), the read-only [preview](audit/account-preview.cjs), [account UI](frontend/src/features/accounts/components/) and [integration tests](audit/accounts.integration.cjs).

## 15 · Private account tracking for group repayments

- [x] Let each participant independently confirm their own account for a settlement. Keep account names and balances private.
- [x] Separate the debt update from cash postings. Handle partial repayments, corrections, duplicates and reversals.

**Decisions (29 Dec 2026)** — Reviewed in [PR 50](https://github.com/pratyushbehera/budget-app/pull/50). Only the payer can reverse a repayment, and a reversal restores the debt without changing anyone's account. Each person removes it from their own account. An amount is corrected by reversing and settling again. See [repayment rules](audit/PHASE-2.md) and [tests](audit/repayments.cjs).

**Acceptance example** — After a ₹300 repayment, group debt decreases once. Each confirmed side posts ₹300 in the correct direction. Neither person's income, spending nor categories change. Verify with two users and an unrelated third user in [group tests](audit/groups.cjs).

## 16 · Monthly report exports

- [ ] Export the selected month as CSV with category totals, budget, actual spending and rollover. Explain how group shares and transfers are treated.
- [ ] Match the on-screen report to the paise. Test refunds, empty months, year boundaries, escaped text, spreadsheet formula safety and account isolation in [report tests](audit/month-report.cjs).

## 17 · Statement matching and duplicate review

- [x] Extend [saved import layouts](audit/IMPORTS.md) with a review queue for likely matches against existing manual entries and transfers.
- [x] Show the proposed match and its balance impact before saving. Let users keep legitimate repeated purchases.

**Merged (29 Dec 2026)** — Built with PDF statement upload. Matches cover manual entries, transfers, group expenses and repayments. Entries the opening balance already includes keep today's balance by default, following the Phase 14 decision. See [import rules](audit/IMPORTS.md). Still to do: check statements from the owner's own banks.

**Acceptance** — Reimporting a statement cannot silently double-post. Equal amounts on the same date remain individually reviewable. Canceling makes no changes. Extend [import browser tests](audit/import-browser.cjs).

## 18 · Bills and reminder reliability

- [ ] Show overdue and pending approvals, next due date and last successful processing time where available. Keep approval explicit.
- [ ] Investigate failed scheduled runs using redacted logs. Verify authentication, timezone boundaries, missed dates and retry deduplication against disposable data using the [schedule guide](audit/SCHEDULES.md).

**Acceptance** — Repeated runs create one pending item per occurrence and never charge an account automatically. Leave production reminder, recurring and weekly jobs disabled until separately authorized. Manual production dispatch can write real data.

## 19 · Credit cards

- [x] Track what is owed on a card, with statement day, due day and optional limit. Purchases count as spending when made.
- [x] Pay a bill as a transfer that leaves spending and budget unchanged. Remind three days before the due date and on it.

**Merged (29 Dec 2026)** — The owner asked for this ahead of phases 16 and 18. See [card rules](audit/PHASE-2.md#credit-cards). Interest, fees, minimum due and EMIs are out of scope.

## 20 · One balance per person across groups

- [x] Show the total owed to and by each person over every shared group, with the amount in each group.
- [x] Settle a person once. Each shared group gets its own settlement, so amounts due in both directions clear together.
- [x] Reverse the whole payment at once. Count it as one entry in each person's private account and in statement matching.

**Merged (31 Dec 2026)** — Only the person who owes overall can record it, for the full amount. Partial payments stay on the group page. Groups on hold are left out and named. See [settling rules](audit/PHASE-2.md#settling-a-person-across-groups) and [tests](audit/settle-all.cjs).

**Acceptance example** — You owe Asha ₹500 in Goa and she owes you ₹200 in Flat. You pay ₹300 once. Both groups show nothing between you, your account drops by ₹300 and other Goa members see only the ₹500 settlement.

## 21 · Group QR code and PDF export

- [x] Show a QR code and link to join on the group page. The link must be revocable and expire. A signed-out person signs up or signs in and returns to the group. Opening the link must ask before joining.
- [x] Export a group as PDF with members, expenses, each person's share, settlements and current balances.

**Merged (31 Dec 2026)** — The owner decided that only the admin can create the code and turn it off. By default it lasts 7 days, every member can show it while it is on, and anyone holding it joins without approval. Removing a member turns it off. See [group links and PDF](audit/PHASE-2.md#group-links-and-pdf).

**Acceptance** — An expired, revoked or guessed link never reveals the group. Joining twice adds one member. The PDF matches the group page to the paise, prints ₹ and long names correctly and leaves out private accounts.

## 22 · Monthly group summary email

- [x] Email each active member a monthly summary per group in the current email theme, with the month's spending, their share and who owes whom. Skip a group when everything is settled.
- [x] Let each member unsubscribe per group, from a link in the email and from the group page, without affecting other groups or other members.

**Watch out** — GitHub starts this repository's scheduled runs hours late, so the job must use the previous month by date and send at most once per member, group and month. The email link must work without signing in and only change that one setting. Turning the schedule on sends real email, so confirm with the owner first.

**Merged (1 Jan 2027)** — Built with the schedule left out. The owner chose to keep emails off, so nothing is sent until they turn it on. Only verified addresses get the email, and it is on by default for every group. See [schedules](audit/SCHEDULES.md#monthly-group-email).

**Acceptance** — A repeated or late run sends nothing twice. A settled group, an unsubscribed member and a pending invitee get no email.

## 23 · Goals

- [x] Add, edit and delete goals with a name, target and optional deadline.
- [x] Contribute to a goal and correct a contribution. Show progress, contribution history and the monthly amount needed.

**In review (1 Jan 2027)** — A contribution sets money aside, and a transfer between two accounts is optional. This follows the recommendation, which the owner can still change. Goals set on an account stay there and are also shown on the Goals page. See [goals](audit/PHASE-2.md#goals).

**Acceptance** — Contributions never count as spending or income. Deleting a goal keeps account balances unchanged. Progress matches the contributions to the paise.

## Release and scope notes

- For each phase, reproduce the problem, agree on scope, build, test, review, document, ship and automate regression checks. Use temporary local staging with synthetic users. Check narrow mobile and desktop layouts, both themes, reload and offline recovery. Run the checks in [Verify](.github/workflows/verify.yml).
- For API changes, verify the deployed server revision before releasing dependent UI. The [backend build rule](server/vercel.json) can skip a multi-commit push when the final commit changes only the frontend.
- SMS remains parked. Do not assume a browser PWA can read the device inbox.
- Historical GitHub branches outside the cloud project work need separate decisions. `feature/mobile-version` includes a React Native prototype and server provider changes. `master` contains an MIT license. Neither is a dependency of Phase 14. Do not adopt a new platform, provider or license through branch cleanup.
