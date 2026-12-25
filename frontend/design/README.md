# FinPal responsive design review

Run npm run design from frontend after npm ci. Open design/preview.html in a browser. This standalone React preview has synthetic September data, no API requests and no storage. Reload to reset. The production entry point and routes are unchanged.

## Design decisions

- The first figure is remaining monthly budget. Account cards show cash separately. The engraved landscape is decorative. The bar and labels show budget use.
- Home, Activity, Groups and Plan stay visible. The center button starts a personal expense or a shared one inside Groups. Search stays on Activity. Account and payment details open on demand.
- Dark surfaces use #101313 and #1c2020 with mint #a1efcd. Light surfaces use #f4f6f4 and white with green #076647. Text uses system fonts with tabular numbers. Headings are 26 and 18 px. Amounts scale between 30 and 41 px.
- Buttons have a minimum 44 px height. Cards use 16–20 px rounding. The bottom bar and sheets reserve safe-area space. Press feedback takes 150 ms, page entry 200 ms and sheet entry 240 ms. Reduced motion disables transitions.
- Group entry starts with the selected trip and three equal shares. A different payer removes the account selector. Try ₹100 paid by Rahul. Verify spending increases by ₹33.34 and cash stays unchanged.

## Responsive navigation

Below 900 px, a glass dock floats 16 px above the bottom safe area. The selected tab has a tinted capsule, and Add stays in thumb reach. A solid surface replaces blur on browsers without backdrop filters. The dashboard shows the three most recent entries.

From 900 px, the same navigation moves above the dashboard with horizontal labels and an explicit Add label. The overview and five recent entries sit side by side. Groups and Plan also use two columns. Forms open in centered dialogs. Resizing preserves the current tab, theme and draft.

## Checks and rollout

With Playwright and Chromium available run node design/check.cjs. Set CHROMIUM to override the browser path and CAPTURE to an existing directory for phone and desktop screenshots. The check covers 320, 360, 390, 430, 768, 900 and 1280 px. Real device keyboards, standalone PWA navigation and screen readers still need validation.

After visual approval, map these styles to the existing Tailwind theme, shared controls and React Router layout. Keep form validation, non-equal splits, recurring options and income flows available during migration. This prototype only demonstrates expense entry and one example group. The Plan view is read-only.
