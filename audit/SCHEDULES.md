# Recurring bills and daily reminders

## Review status

Keep both GitHub schedules disabled until the reviewed API and workflow files are deployed together. Scheduled Actions use the default branch. The review branch is tested with synthetic accounts and an isolated database. The weekly insight workflow is independent and unchanged.

The historical daily and recurring runs visible during review showed success, but their logs had expired. Those results did not establish delivery. On main, plain curl could exit successfully after an HTTP failure. The original recurring job caught duplicate inserts without advancing nextRunAt even though rule creation already inserted the first instance. The original daily job also queried a string date field using Date range bounds. The original 03:00 India run used the previous UTC calendar date. Production credentials and the specific historical responses could not be verified.

## Rollout after approval

1. Deploy the backend with the new recurring and daily response contracts before enabling either action. Verify the unique indexes on recurringRuleId plus dueDate and the sparse unique Notification.jobKey. No backfill is required. Review the oldest active nextRunAt dates and pending approvals first.
2. Set GitHub Actions secrets BACKEND_URL (HTTPS API origin, optional /api, no redirect) and CRON_SECRET (same value as the server). Never place either value in workflow logs. Keep only one recurring scheduler.
3. Once approved, merge the workflows to main and enable Recurring Cron and Daily Reminder Cron individually. A manual dispatch writes real reminders and pending instances. Review the non-sensitive counts after each run. Repeated runs deduplicate by payment and reminder date. Check backlog before triggering another batch.
4. Recurring runs at 21:30 UTC (03:00 IST next day). Daily runs at 14:17 UTC (19:47 IST). Times are requested start times and GitHub can delay them. Both workflows require HTTP 200 and a JSON confirmation matching the job. A redirect, unexpected HTML, bad secret or timeout fails the step. To pause delivery, disable the two workflows. Existing pending items remain reviewable.

## Behavior

Home → Bills & subscriptions shows scheduled expenses still unpaid for the selected calendar month. The forecast includes overdue items in that month, excludes paused, skipped, approved and income entries, and counts the owner's share for group rules. Mark an expense as a subscription during creation under Date, group and repeat, or change it in the forecast. The label applies to the entire rule.

Recurring processing advances at most 12 overdue occurrences per rule per run. Pending items require approval before posting. Active expense rules generate in-app notifications for tomorrow and today in India time, once per due date and reminder stage. Daily reminders are separate and target users without a personal transaction that day. No bank debit, push, email or SMS is initiated.

## Local checks

Run npm test --prefix server and the browser suite in IMPLEMENTATION.md. The test adapter sends the workflow request to loopback with a generated test secret. It checks authorization, retries, schedule advancement, privacy and notification counts. Never run audit/trigger-job.cjs against production as a test.
