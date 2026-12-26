# Statement imports

Open Activity → Import. Pick a UTF-8 INR statement for a single account (up to 500 KiB and 100 entries). Use CSV with a header, tab or semicolon delimited text, or standard OFX/QFX statement records with an INR CURDEF. Export Excel and PDF statements as CSV first. Remove bank preambles, footers and running totals. Use one file per account.

1. Select the destination account. Imports change its balance. Exclude transactions already represented in the opening balance.
2. Check column mappings. Use ISO YYYY-MM-DD or day-first or month-first numeric dates with four-digit years. Signed amounts use negative expenses and positive income. For separate debit and credit columns use positive amounts. Do not map the running balance. Only map a bank ID unique to each posting.
3. Preview entries. File parsing runs locally. Preview sends mapped dates, amounts, descriptions, references, suggested category IDs and the destination account to the authenticated server. No transactions are written during preview. No third-party categorization service is used.
4. Verify each category. Suggestions use matching category text, names in descriptions or a single available category of the correct type. Add missing categories before importing. Exclude transfers, settlements and shared expenses. The importer records personal income and expenses only.
5. Check the selected count and net change. Confirm the import and use Activity’s date filter to see older rows. Existing edit and delete controls apply individually.

## Duplicate behavior

The server checks every date in the batch regardless of the Activity filter. A repeated bank ID within an account is blocked. Without a reference, matching date, signed amount and normalized description form the identity. Supply distinct references for otherwise identical legitimate entries. Same-date and amount matches with a different identity on the account or an unassigned personal entry are unchecked for review. A match discovered during confirmation is skipped unless explicitly accepted. Deleted entries can be imported again.

Writes use insert-only upserts with the existing unique transaction ID index. A batch is not an all-or-nothing database transaction. After an interrupted request, preview the same file with the same mapping and account before retrying. Review skips and corrections individually.

## Saved layouts

After selecting an account and checking a CSV or tab-delimited preview, choose **Save layout**. This is optional and separate from confirming transactions. The next time you select that account and the same set of headers, the importer restores the column choices and date order. Reordered columns are matched by name, ignoring case and surrounding spaces. Check the preview before importing. If your bank changes the meaning of a column without changing its name, adjust it manually.

Use **Edit mapping**, preview the changes and choose **Update layout** to replace the settings. **Forget layout** removes them from this browser and keeps the current file's choices intact. Each user and account can have one saved layout per header set. Changing accounts reloads that account's settings or the automatic defaults. New, renamed or removed headers require a fresh mapping. Empty and duplicate column names disable saving. OFX and QFX use standard fields and bypass saved layouts.

Layouts stay in this browser profile across sign-outs. Local storage contains user and account IDs, a digest of the header set, numeric column positions and date order. It does not contain statement rows, header text, filenames, category assignments or selections. Clearing site data erases saved layouts. Saving requires browser storage and Web Crypto on HTTPS or localhost. If either is unavailable, manual import still works.

## Verification

Install dependencies from both lockfiles. Run npm run test:imports in frontend and npm test in server. Follow the local preview and temporary MongoDB instructions in IMPLEMENTATION.md to run the import API and browser checks. Deploy the server before the frontend. No migration or SMS access is required.
