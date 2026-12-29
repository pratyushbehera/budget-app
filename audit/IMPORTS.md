# Statement imports

Open Activity → Import. Pick an INR statement for a single account with up to 500 entries. Use a PDF downloaded from the bank (up to 10 MB and 100 pages, see below), or a UTF-8 file up to 500 KiB: CSV with a header, tab or semicolon delimited text, or standard OFX/QFX statement records with an INR CURDEF. Export Excel statements as CSV first. Remove bank preambles, footers and running totals from CSV files. Use one file per account.

1. Select the destination account. Entries dated up to the day the account was added leave its balance unchanged by default, because the opening balance already includes them. Clear **Keep today's balance** in the review to post them instead. Kept entries are listed under the account's linked history and can be undone together there. Undo leaves them in Activity without an account.
2. Check column mappings. Use ISO YYYY-MM-DD or day-first or month-first numeric dates with four-digit years. Signed amounts use negative expenses and positive income. For separate debit and credit columns use positive amounts. Do not map the running balance. Only map a bank ID unique to each posting.
3. Preview entries. File parsing runs locally. Preview sends mapped dates, amounts, descriptions, references, suggested category IDs and the destination account to the authenticated server. No transactions are written during preview. No third-party categorization service is used.
4. Verify each category. Suggestions use matching category text, names in descriptions or a single available category of the correct type. Add missing categories before importing. Exclude transfers, settlements and shared expenses. The importer records personal income and expenses only.
5. Check the selected count and the balance before and after. Confirm the import and use Activity’s date filter to see older rows. Existing edit and delete controls apply individually.

## PDF statements

The PDF is read on the device with pdf.js, loaded only when someone picks a PDF. The file and its password are never uploaded or stored. The entries found go through the same preview as every other format, without column mapping or saved layouts.

[pdfTable.js](../frontend/src/features/imports/pdfTable.js) rebuilds the table from the printed headings and the position of each word. It is not written for particular banks. It handles separate withdrawal and deposit columns, a single amount with Dr, Cr, plus or minus, descriptions that wrap below or around the row, value dates, newest-first order, pages without headings and statements without a year next to each date.

- When there is a running balance, every amount and direction is checked against it. A row where the balance jumps is marked, because an entry before it may be missing.
- A direction that neither the headings nor the balance settle is reported as an entry to add by hand. It is never guessed. This can happen to the first row when the statement prints one unsigned amount column.
- Without a running balance, such as on card statements, an unsigned amount in a single column counts as spending and Cr or plus as money in. The app says that there was nothing to check against.
- A table without recognizable headings is accepted only if the balance adds up on every row.
- Scanned images, statements in another currency and unrecognized layouts are refused with a reason. Use CSV for those.

The tests draw synthetic statements. No real bank statement has been checked yet, so compare the first import from each bank with the PDF.

## Duplicate behavior

The server checks every date in the batch regardless of the Activity filter. A repeated bank ID within an account is blocked. Without a reference, matching date, signed amount and normalized description form the identity. Supply distinct references for otherwise identical legitimate entries. PDF entries use the date, amount and running balance as their reference, so two equal purchases on one day stay separate and an overlapping statement repeats the same references. Without a running balance, repeats are numbered in statement order.

An entry with a different identity is unchecked for review, with the likely match named, when the same signed amount is already recorded on the account or without an account as:

- a personal entry within 3 days (the same day only if it was imported)
- a transfer to or from the account within 3 days, unless reversed
- a group expense this person paid, compared by the full amount, within 3 days
- a group repayment they made or received, within 3 days, unless reversed

Entries within one statement are not matched against each other unless they share an identity. A match discovered during confirmation is skipped unless explicitly accepted. Deleted entries can be imported again.

Writes use insert-only upserts with the existing unique transaction ID index. A batch is not an all-or-nothing database transaction. After an interrupted request, preview the same file with the same mapping and account before retrying. Review skips and corrections individually.

## Saved layouts

After selecting an account and checking a CSV or tab-delimited preview, choose **Save layout**. This is optional and separate from confirming transactions. The next time you select that account and the same set of headers, the importer restores the column choices and date order. Reordered columns are matched by name, ignoring case and surrounding spaces. Check the preview before importing. If your bank changes the meaning of a column without changing its name, adjust it manually.

Use **Edit mapping**, preview the changes and choose **Update layout** to replace the settings. **Forget layout** removes them from this browser and keeps the current file's choices intact. Each user and account can have one saved layout per header set. Changing accounts reloads that account's settings or the automatic defaults. New, renamed or removed headers require a fresh mapping. Empty and duplicate column names disable saving. OFX and QFX use standard fields and bypass saved layouts.

Layouts stay in this browser profile across sign-outs. Local storage contains user and account IDs, a digest of the header set, numeric column positions and date order. It does not contain statement rows, header text, filenames, category assignments or selections. Clearing site data erases saved layouts. Saving requires browser storage and Web Crypto on HTTPS or localhost. If either is unavailable, manual import still works.

## Verification

Install dependencies from both lockfiles. Run npm run test:imports in frontend (it covers [PDF layouts](pdf.test.mjs) too) and npm test in server. Follow the local preview and temporary MongoDB instructions in IMPLEMENTATION.md to run the import API and browser checks. Deploy the server before the frontend. No migration or SMS access is required.
