const LEFT = 40, RIGHT = 555, BOTTOM = 790, INDENT = 104;
const INK = "#111b18", MUTED = "#55635e", GREEN = "#076647", LINE = "#dae3df";

const money = units => (units / 100).toLocaleString("en-IN", { style: "currency", currency: "INR" });
const day = date => new Date(typeof date === "string" ? `${date.slice(0, 10)}T12:00:00` : date)
  .toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
// What the embedded Inter files cover. Keep in step with src/assets/fonts/README.md.
const COVERED = /^[\u0020-\u007e\u00a0-\u017f\u0218-\u021b\u1e00-\u1eff\u2010-\u2015\u2018-\u201e\u2020-\u2022\u2026\u2190-\u2193\u20ac\u20b9\u2212]*$/;
const letters = text => typeof Intl.Segmenter === "function" ?
  [...new Intl.Segmenter().segment(text)].map(part => part.segment) : Array.from(text);

/** Lays out the report on A4 pages. `picture` measures and draws text that the embedded fonts can't show. */
export function drawGroupPdf(JsPDF, report, { fonts, picture }) {
  const doc = new JsPDF({ unit: "pt", format: "a4", compress: true });
  ["normal", "bold"].forEach((style, i) => {
    doc.addFileToVFS(`inter-${style}.ttf`, fonts[i]);
    doc.addFont(`inter-${style}.ttf`, "Inter", style);
  });
  doc.setProperties({ title: `${report.name} - FinPal` });
  let y = 56;

  function width(text, size, weight) {
    if (!COVERED.test(text)) return picture(text, size, weight).width;
    doc.setFont("Inter", weight).setFontSize(size);
    return doc.getTextWidth(text);
  }
  function wrap(text, max, size, weight) {
    const lines = [];
    let line = "";
    const fits = value => width(value, size, weight) <= max;
    for (const word of text.replace(/\s+/g, " ").trim().split(" ")) {
      if (fits(line ? `${line} ${word}` : word)) {
        line = line ? `${line} ${word}` : word;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const letter of letters(word)) {
        if (line && !fits(line + letter)) {
          lines.push(line);
          line = "";
        }
        line += letter;
      }
    }
    return [...lines, line];
  }
  function write(text, x, at, { size = 10, weight = "normal", color = INK, right } = {}) {
    if (COVERED.test(text)) {
      doc.setFont("Inter", weight).setFontSize(size).setTextColor(color);
      doc.text(text, x, at, { align: right ? "right" : "left" });
      return;
    }
    const image = picture(text, size, weight, color);
    doc.addImage(image.data, "PNG", right ? x - image.width : x, at - image.above, image.width, image.height);
  }
  function space(height) {
    if (y + height <= BOTTOM) return false;
    doc.addPage();
    y = 56;
    return true;
  }
  // Writes lines one under another and moves on to a new page where needed.
  function paragraph(text, { x = LEFT, max = RIGHT - x, size = 10, gap = 4, ...style } = {}) {
    for (const line of wrap(text, max, size, style.weight || "normal")) {
      space(size + gap);
      write(line, x, y, { size, ...style });
      y += size + gap;
    }
  }
  // A row whose cells wrap inside their own column. Each cell is [text, x, width, style].
  function row(cells, extra = 0) {
    const wrapped = cells.map(([text, x, max, style = {}]) => ({ x, style, lines: wrap(text, max, 10, style.weight || "normal") }));
    const height = Math.max(...wrapped.map(cell => cell.lines.length)) * 14;
    const broke = space(Math.min(height + extra, BOTTOM - 56));
    for (const { x, style, lines } of wrapped) lines.forEach((line, i) => write(line, x, y + i * 14, style));
    y += height;
    return broke;
  }
  function rule() {
    doc.setDrawColor(LINE).setLineWidth(0.6).line(LEFT, y - 8, RIGHT, y - 8);
    y += 8;
  }
  function heading(text) {
    y += 16;
    space(70);
    write(text, LEFT, y, { size: 14, weight: "bold", color: GREEN });
    y += 24;
  }

  write("FinPal group report", LEFT, y, { size: 10, weight: "bold", color: GREEN });
  write(day(report.today), RIGHT, y, { color: MUTED, right: true });
  y += 28;
  paragraph(report.name, { size: 22, weight: "bold", gap: 6 });
  if (report.description) paragraph(report.description, { color: MUTED });
  const { length } = report.expenses;
  paragraph(`${length} ${length === 1 ? "expense" : "expenses"} · ${money(report.total)} in total`, { size: 11 });

  heading("Members");
  const head = { weight: "bold", color: MUTED };
  row([["Name", LEFT, 180, head], ["Paid", 320, 90, { ...head, right: true }], ["Share", 420, 90, { ...head, right: true }],
    ["Balance", RIGHT, 125, { ...head, right: true }]]);
  rule();
  for (const m of report.members) {
    const balance = m.balance === null ? "On hold" : !m.balance ? "Settled" : `${m.balance < 0 ? "Owes" : "Gets"} ${money(Math.abs(m.balance))}`;
    row([[m.name, LEFT, 180], [money(m.paid), 320, 95, { right: true }], [money(m.share), 420, 95, { right: true }],
      [balance, RIGHT, 125, { right: true, weight: "bold" }]]);
    rule();
  }

  if (report.onHold) {
    heading("Balance on hold");
    paragraph("The shares below don’t add up to the amount paid. The balance returns once the payer edits the split.", { color: MUTED });
    y += 6;
    for (const item of report.onHold) {
      row([[day(item.date), LEFT, 62, { color: MUTED }], [item.notes || "Group expense", INDENT, 350], [money(Math.round(item.amount * 100)), RIGHT, 90, { right: true }]]);
      rule();
    }
  } else {
    heading("Who pays whom");
    if (!report.payments.length) paragraph("Everyone is settled.");
    for (const p of report.payments) {
      row([[`${p.from} pays ${p.to}`, LEFT, 400], [money(p.amount), RIGHT, 100, { right: true, weight: "bold" }]]);
      rule();
    }
  }

  heading("Expenses");
  if (!length) paragraph("No expenses yet.");
  for (const item of report.expenses) {
    row([[day(item.date), LEFT, 62, { color: MUTED }], [item.title, INDENT, 340, { weight: "bold" }],
      [money(item.amount), RIGHT, 100, { right: true, weight: "bold" }]], 28);
    paragraph(`Paid by ${item.payer}`, { x: INDENT, size: 9, color: MUTED });
    if (item.shares.length) paragraph(item.shares.map(share => `${share.name} ${money(share.amount)}`).join(" · "), { x: INDENT, size: 9, color: MUTED });
    y += 4;
    rule();
  }

  if (report.repayments.length) {
    heading("Repayments");
    for (const item of report.repayments) {
      row([[day(item.date), LEFT, 62, { color: MUTED }], [`${item.from} paid ${item.to}${item.reversed ? " (reversed, not counted)" : ""}`, INDENT, 340],
        [money(item.amount), RIGHT, 100, { right: true, color: item.reversed ? MUTED : INK }]]);
      rule();
    }
  }

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    write(`Page ${page} of ${pages}`, RIGHT, 818, { size: 8, color: MUTED, right: true });
  }
  return doc;
}
