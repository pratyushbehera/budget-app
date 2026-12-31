# Recurring bills and daily reminders

## Review status

The recurring, daily and weekly schedules have been on since the owner authorized them on 28 December 2026. The monthly group email has no schedule yet and needs separate approval. Scheduled Actions use the default branch. Changes are tested with synthetic accounts and an isolated database.

The runs of 27 and 28 December 2026 failed with "Backend did not confirm the requested job". Production still served the August backend ce9dbd4, which answered HTTP 200 with only a message and no job confirmation. Replaying the current trigger against that revision gives the same error, and the current backend passes. The HTTP 200 also shows that BACKEND_URL and CRON_SECRET were accepted. Those runs still executed the old jobs, so they may have written reminders.

The historical daily and recurring runs visible during review showed success, but their logs had expired. Those results did not establish delivery. On main, plain curl could exit successfully after an HTTP failure. The original recurring job caught duplicate inserts without advancing nextRunAt even though rule creation already inserted the first instance. The original daily job also queried a string date field using Date range bounds. The original 03:00 India run used the previous UTC calendar date. Production credentials and the specific historical responses could not be verified.

## Rollout after approval

1. Deploy the backend with the new recurring and daily response contracts before enabling either action. Verify the unique indexes on recurringRuleId plus dueDate and the sparse unique Notification.jobKey. No backfill is required. Review the oldest active nextRunAt dates and pending approvals first.
2. Set GitHub Actions secrets BACKEND_URL (HTTPS API origin, optional /api, no redirect) and CRON_SECRET (same value as the server). Never place either value in workflow logs. Keep only one recurring scheduler.
3. Once approved, merge the workflows to main and enable Recurring Cron, Daily Reminder Cron and Weekly Insight Cron individually. A manual dispatch writes real reminders and pending instances. Review the non-sensitive counts after each run. Repeated runs deduplicate by payment and reminder date. Check backlog before triggering another batch.
4. Recurring runs at 21:30 UTC (03:00 IST next day). Daily runs at 14:17 UTC (19:47 IST). Weekly runs on Mondays at 09:00 UTC (14:30 IST). Times are requested start times and GitHub can delay them by hours: the 27 December daily run started at 00:23 IST the next day. A daily run before 06:00 IST therefore checks the previous day. All workflows require HTTP 200 and a JSON confirmation matching the job. A redirect, unexpected HTML, bad secret or timeout fails the step. To pause delivery, disable the workflows. Existing pending items remain reviewable.

## Behavior

Home → Bills & subscriptions shows scheduled expenses still unpaid for the selected calendar month. The forecast includes overdue items in that month, excludes paused, skipped, approved and income entries, and counts the owner's share for group rules. Mark an expense as a subscription during creation under Date, group and repeat, or change it in the forecast. The label applies to the entire rule.

Choose Add to transactions on a bill to confirm its amount and payment date and record it, including before its due date. This settles the same recurringRuleId plus dueDate item that Home approves, so a bill recorded in one place leaves the other and the recurring job does not raise it again. Deploy the backend before the frontend, because the button needs POST /api/v1/bills/:id/record.

Recurring processing advances at most 12 overdue occurrences per rule per run. Pending items require approval before posting. Active expense rules generate in-app notifications for tomorrow and today in India time, once per due date and reminder stage. The same job reminds about unpaid [credit card bills](PHASE-2.md#credit-cards) three days before the due date and on it. Daily reminders are separate and target users without a personal transaction that day. Weekly insights are written once per user and end date, and emailed to people with a verified address who have not turned off Weekly spending email in Settings: the total, the change from the 7 days before, the top categories and the largest expense. People without spending that week get nothing. The run fails if an email could not be sent, and running it again on the same day sends only the missing ones. New reminders and insights are also sent to devices whose owner turned on device notifications, if the server has VAPID keys. Deleting a reminder also stops a retry of the same job from recreating it for three days. Only the weekly insight and the monthly group email send email. No bank debit or SMS is initiated.

## Monthly group email

Each member of a group gets last month's total, their share, what they paid, the largest expenses and who pays whom now. The month is the one before today's date in India, so a late or repeated run covers the same month. GroupEmail stores one row per member, group and month before sending. A failed send removes its row, the run fails, and the next run sends only the missing emails.

Nothing is sent for a settled group, to a pending invitee, to an unverified address or to someone who turned it off. A group whose only debts are old still gets the email. If some shares don't add up, the email says the balance is on hold instead of showing one.

Members turn it off per group with the switch on the group page or the link in the email. The link is signed with JWT_SECRET, works signed out and changes only that person's setting for that group. Opening it changes nothing until the button is pressed, because mail scanners open links. Changing JWT_SECRET breaks links in emails already sent. The switch still works.

[group-summary.yml](../.github/workflows/group-summary.yml) has no schedule. A manual run emails real members. After the owner approves, add the schedule written at the top of that file.

## Local checks

Run npm test --prefix server and the browser suite in IMPLEMENTATION.md. The test adapter sends the workflow request to loopback with a generated test secret. It checks authorization, retries, schedule advancement, privacy and notification counts. Never run audit/trigger-job.cjs against production as a test.
