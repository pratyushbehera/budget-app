// Rebuilds a statement's table from positioned text. A PDF has no rows or columns, only words at
// coordinates, so columns come from the printed headings and every amount is checked against the
// running balance. Anything that cannot be read with confidence is reported instead of guessed.
export const MAX_ENTRIES = 500;

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONEY = /^\(?(?:[+-]|₹|Rs\.?|INR)*(\d{1,3}(?:,\d{2,3})+|\d+)\.(\d{2})-?\)?(?:\(?(cr|dr)\.?\)?)?$/i;
const MARKER = /^\(?(cr|dr|c|d)\.?\)?$/i;
const OPENING = /opening balance|brought forward|balance forward|\bb\/?f\b/i;
const CARRIED = /closing balance|carried forward|\bc\/?f\b|^total\b|grand total|page total/i;
const FOOTER = /^(page\b|statement summary|end of statement|legend|disclaimer|\*|this is a (computer|system))|computer.generated|registered office|opening balance|closing balance|carried forward|grand total|page total/i;
const FOREIGN = /currency\s*:?\s*(USD|EUR|GBP|AED|SGD|AUD|CAD|JPY|CHF|HKD|NZD|SAR|QAR|OMR|KWD|BHD)\b/i;
const FLOWS = ["debit", "credit", "amount"];

function wordsOf(items) {
  const words = [];
  for (const { text, x, y, width, height } of items) {
    for (const match of text.matchAll(/\S+/g)) {
      const left = x + width * match.index / text.length;
      words.push({ text: match[0], left, right: left + width * match[0].length / text.length, y, height });
    }
  }
  return words;
}

function linesOf(items) {
  const lines = [];
  for (const word of wordsOf(items).sort((a, b) => a.y - b.y)) {
    const line = lines.at(-1);
    if (line && word.y - line.y <= 0.4 * word.height) line.words.push(word);
    else lines.push({ y: word.y, height: word.height, words: [word] });
  }
  for (const line of lines) {
    line.words = line.words.sort((a, b) => a.left - b.left).reduce((all, word) => {
      const last = all.at(-1);
      const gap = last ? (word.left - last.right) / word.height : 1;
      // Some PDFs draw one number in several pieces.
      if (gap < 0.1 && gap > -0.3) {
        last.text += word.text;
        last.right = word.right;
      } else all.push({ ...word, start: gap >= 0.75 });
      return all;
    }, []);
    if (line.words.length) line.words[0].start = true;
    line.text = line.words.map(word => word.text).join(" ");
  }
  return lines;
}

function cellsOf(words) {
  const cells = [];
  for (const word of words) {
    if (word.start || !cells.length) cells.push({ text: word.text, left: word.left, right: word.right, y: word.y });
    else {
      const cell = cells.at(-1);
      cell.text += ` ${word.text}`;
      cell.right = word.right;
    }
  }
  return cells;
}

function pad(number) {
  return String(number).padStart(2, "0");
}

function fullYear(year) {
  return year.length === 2 ? `20${year}` : year;
}

function monthOf(name) {
  return MONTHS.indexOf(name?.slice(0, 3).toLowerCase()) + 1;
}

// Returns the date starting at a word: its parts and how many words it used.
function dateAt(words, index) {
  for (let count = 3; count > 0; count--) {
    if (index + count > words.length) continue;
    // "10 Mar" beside a value date of "10 Mar" is two dates, not the year 2010.
    if (words.slice(index + 1, index + count).some(word => word.start)) continue;
    if (count === 3 && monthOf(words[index + 3]?.text)) continue;
    const text = words.slice(index, index + count).map(word => word.text).join(" ").replace(/[,|]$/, "");
    let match = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/);
    if (match) return { count, first: pad(match[1]), second: pad(match[2]), year: fullYear(match[3]) };
    match = text.match(/^(\d{4})-(\d\d)-(\d\d)$/);
    if (match) return { count, year: match[1], month: match[2], day: match[3] };
    match = text.match(/^(\d{1,2})[\s/-]?([a-z]{3,9})\.?(?:[\s/,'-]+(\d{4}|[1-4]\d))?$/i);
    let [day, name, year] = match ? match.slice(1) : [];
    if (!match) {
      match = text.match(/^([a-z]{3,9})\.? (\d{1,2})(?:,? (\d{4}))?$/i);
      if (match) [name, day, year] = match.slice(1);
    }
    const month = monthOf(name);
    if (month && Number(day) >= 1 && Number(day) <= 31)
      return { count, year: year && fullYear(year), month: pad(month), day: pad(day) };
  }
  return null;
}

function kindOf(text) {
  const name = text.toLowerCase();
  const debit = /debit|withdraw|\bdr\b|paid out|money out/.test(name);
  const credit = /credit|deposit|\bcr\b|paid in|money in/.test(name);
  if (/balance/.test(name)) return "balance";
  if (debit && credit) return "amount";
  if (debit) return "debit";
  if (credit) return "credit";
  if (/value/.test(name) && /date|dt/.test(name)) return "value";
  if (/date|\bdt\b/.test(name)) return "date";
  if (/chq|cheque/.test(name)) return "reference";
  if (/narration|description|particular|remark|detail|merchant|transaction ref/.test(name)) return "notes";
  if (/\bref|utr|instrument/.test(name)) return "reference";
  if (/amount|amt/.test(name)) return "amount";
  return "other";
}

const overlaps = (a, b) => a.left < b.right && b.left < a.right;

// Headings can wrap, such as "Withdrawal" above "Amt.". Pieces join the column they sit under.
function headerAt(lines, index) {
  const line = lines[index];
  const plain = item => !item.words.some((word, i) => MONEY.test(word.text) || dateAt(item.words, i)?.year);
  if (!plain(line)) return null;
  const columns = cellsOf(line.words).map(cell => ({ ...cell, parts: [cell] }));
  if (columns.length < 2) return null;
  let bottom = line.y, top = line.y;
  const nearby = [...lines.slice(0, index).reverse(), ...lines.slice(index + 1)];
  for (const other of nearby) {
    const distance = Math.max(top - other.y, other.y - bottom);
    if (distance > 1.6 * line.height || Math.abs(other.y - line.y) > 2.6 * line.height || !plain(other)) continue;
    for (const cell of cellsOf(other.words)) {
      const above = columns.filter(column => overlaps(column, cell));
      if (above.length > 1 || (!above.length && kindOf(cell.text) === "other")) continue;
      if (above.length) above[0].parts.push(cell);
      else columns.push({ ...cell, parts: [cell] });
      bottom = Math.max(bottom, other.y);
      top = Math.min(top, other.y);
    }
  }
  for (const column of columns) {
    column.text = column.parts.sort((a, b) => a.y - b.y).map(part => part.text).join(" ");
    column.left = Math.min(...column.parts.map(part => part.left));
    column.right = Math.max(...column.parts.map(part => part.right));
    column.kind = kindOf(column.text);
  }
  columns.sort((a, b) => a.left - b.left);
  const kinds = columns.map(column => column.kind);
  if (!kinds.includes("date") && kinds.includes("value")) columns[kinds.indexOf("value")].kind = "date";
  const has = kind => columns.some(column => column.kind === kind);
  if (!has("date") || !has("notes") || !FLOWS.some(has)) return null;
  return { columns, bottom, score: new Set(kinds).size };
}

function findHeader(lines) {
  let best = null;
  lines.forEach((_, index) => {
    const header = headerAt(lines, index);
    if (header && (!best || (header.score > best.score && header.bottom - best.bottom < 40))) best = header;
  });
  return best;
}

function moneyOf(word) {
  const match = word.text.match(MONEY);
  if (!match) return null;
  const units = Number(match[1].replaceAll(",", "")) * 100 + Number(match[2]);
  const mark = match[3]?.toLowerCase();
  const sign = mark === "cr" || /^\(?[^\d]*\+/.test(word.text) ? 1 :
    mark === "dr" || /^\(|^[^\d]*-|-\)?$/.test(word.text) ? -1 : 0;
  return { units, sign, left: word.left, right: word.right };
}

// An amount inside a sentence, such as "refund of 20.00 from shop", belongs to the description.
function valuesOf(words, from, columns) {
  const used = new Set();
  const values = [];
  const notes = columns?.find(column => column.kind === "notes");
  for (let i = from; i < words.length; i++) {
    const money = moneyOf(words[i]);
    if (!money || (notes && money.right < notes.left)) continue;
    let end = i + 1;
    while (end < words.length && !words[end].start && (MONEY.test(words[end].text) || MARKER.test(words[end].text))) end++;
    const closesCell = end === words.length || words[end].start;
    const symbol = !words[i].start && /^([+-]|₹|Rs\.?|INR)$/i.test(words[i - 1]?.text) && words[i - 1].start;
    if (!closesCell && !words[i].start && !symbol) continue;
    if (symbol) {
      used.add(i - 1);
      if (words[i - 1].text === "-") money.sign = -1;
      if (words[i - 1].text === "+") money.sign = 1;
    }
    used.add(i);
    const marked = index => !used.has(index) && words[index]?.text.match(MARKER)?.[1][0].toLowerCase();
    const at = marked(i + 1) ? i + 1 : i - 1 >= from && marked(i - 1) ? i - 1 : -1;
    if (!money.sign && at >= 0) {
      money.sign = marked(at) === "c" ? 1 : -1;
      used.add(at);
    }
    values.push(money);
  }
  return { values, used };
}

// Text belongs to the description when it starts between the neighbouring headings.
function describe(words, columns) {
  const cells = cellsOf(words);
  const index = columns ? columns.findIndex(column => column.kind === "notes") : -1;
  if (index < 0) return cells.map(cell => cell.text).join(" ");
  const from = columns[index - 1]?.right ?? -Infinity, to = columns[index + 1]?.left ?? Infinity;
  // Text can start left of its own centred heading, such as a long reference number.
  const next = cell => columns[index + 1] && cell.left > columns[index].right && overlaps(cell, columns[index + 1]);
  return cells.filter(cell => cell.left > from - 2 && cell.left < to - 2 && !next(cell)).map(cell => cell.text).join(" ");
}

function leadingDate(line, columns) {
  let index = /^\d{1,4}[.)]?$/.test(line.words[0].text) && line.words.length > 1 && !dateAt(line.words, 0) ? 1 : 0;
  const dates = [];
  for (let date; (date = dateAt(line.words, index)) && dates.length < 2;) {
    dates.push({ ...date, left: line.words[index].left });
    index += date.count;
    while (/^\|?\d{1,2}:\d\d(:\d\d)?$|^[ap]m$|^\|$/i.test(line.words[index]?.text)) index++;
  }
  if (!dates.length) return null;
  const column = columns?.find(item => item.kind === "date");
  const distance = date => column ? Math.abs(date.left - column.left) : 0;
  const date = dates.reduce((best, item) => distance(item) < distance(best) ? item : best);
  // A wrapped description can also start with a date. It sits further right than the date column.
  if (column && date.left > column.right + 2 * line.height) return null;
  return { date, next: index };
}

function readPage(lines, columns, start) {
  const anchors = [], extras = [];
  let opening = null, unread = 0;
  for (const [index, line] of lines.entries()) {
    if (line.y <= start) continue;
    const lead = leadingDate(line, columns);
    const { values, used } = valuesOf(line.words, lead ? lead.next : 0, columns);
    if (OPENING.test(line.text) && values.length === 1) {
      const [{ units, sign }] = values;
      opening ??= sign < 0 ? -units : units;
      continue;
    }
    if (CARRIED.test(line.text) && values.length <= 1) continue;
    if (lead && values.length) {
      const { date } = lead;
      // Narrow date columns print the year on the next line.
      if (!date.year) {
        const below = lines[index + 1];
        const year = below && below.y - line.y < 2 * line.height &&
          below.words.find(word => /^20\d\d$/.test(word.text) && Math.abs(word.left - date.left) < 2 * line.height);
        if (year) date.year = year.text;
      }
      const valueDate = columns?.some(column => column.kind === "value");
      const rest = line.words.filter((word, i) => i >= lead.next && !used.has(i) &&
        !(valueDate && word.start && dateAt([word], 0)?.year));
      anchors.push({ date, values, y: line.y, height: line.height, notes: [{ y: line.y, text: describe(rest, columns) }] });
    } else {
      if (lead) unread++;
      if (!FOOTER.test(line.text)) extras.push({ y: line.y, text: describe(line.words, columns) });
      else extras.push({ y: line.y, text: "", stop: true });
    }
  }
  return { anchors, extras, opening, unread };
}

// Descriptions wrap below the dated line, or sit centred around it.
function attachNotes({ anchors, extras }, centred) {
  let current = null, last = 0;
  const all = [...anchors, ...extras].sort((a, b) => a.y - b.y);
  if (centred) {
    for (const extra of extras) {
      if (!extra.text) continue;
      const near = anchors.reduce((best, item) =>
        !best || Math.abs(item.y - extra.y) < Math.abs(best.y - extra.y) ? item : best, null);
      if (near && Math.abs(near.y - extra.y) < 4 * near.height) near.notes.push(extra);
    }
    return;
  }
  for (const item of all) {
    if (item.notes) current = item;
    else if (item.stop || (current && item.y - last > 2.2 * current.height)) current = null;
    else if (current && item.text) current.notes.push(item);
    if (current) last = item.y;
  }
}

function groupEdges(values, edge) {
  const groups = [];
  for (const position of values.map(value => value[edge]).sort((a, b) => a - b)) {
    const group = groups.at(-1);
    if (group && position - group.to < 6) group.to = position;
    else groups.push({ from: position, to: position });
  }
  return groups;
}

// Numbers rarely line up with their heading, but they line up with each other.
function columnFinder(rows, columns) {
  const money = columns.filter(column => [...FLOWS, "balance"].includes(column.kind));
  const values = rows.flatMap(row => row.values);
  const [edge, groups] = ["right", "left"].map(side => [side, groupEdges(values, side)])
    .reduce((best, item) => item[1].length < best[1].length ? item : best);
  if (groups.length === money.length)
    return value => ({ sure: true,
      kind: money[groups.findIndex(group => value[edge] >= group.from && value[edge] <= group.to)].kind });
  const gap = (value, column) => Math.max(column.left - value.right, value.left - column.right, 0) * 100 +
    Math.abs(value.left + value.right - column.left - column.right);
  return value => ({ sure: money.filter(column => overlaps(column, value)).length === 1,
    kind: money.reduce((best, column) => gap(value, column) < gap(value, best) ? column : best).kind });
}

function classify(rows, columns) {
  const find = columns && columnFinder(rows, columns);
  const hasBalance = !columns || columns.some(column => column.kind === "balance");
  const balanceLast = !columns || columns.filter(column => [...FLOWS, "balance"].includes(column.kind)).at(-1).kind === "balance";
  for (const row of rows) {
    const placed = row.values.map(value => ({ ...value, ...(find ? find(value) : { kind: "amount" }) }));
    let balance = placed.filter(value => value.kind === "balance");
    // Several values can never share the balance column, so fall back to reading order.
    if (hasBalance && placed.length > 1 && balance.length !== 1) balance = [balanceLast ? placed.at(-1) : placed[0]];
    if (balance.length) row.balance = balance[0].sign < 0 ? -balance[0].units : balance[0].units;
    row.flows = placed.filter(value => value !== balance[0] && value.units).map(value => ({
      units: value.units,
      // A number between two headings has no direction until the balance settles it.
      sign: value.kind === "amount" ? value.sign : !value.sure ? 0 : value.kind === "credit" ? 1 : -1,
    }));
  }
  return hasBalance;
}

function follows(previous, row) {
  return row.balance !== undefined && previous !== undefined && previous !== null &&
    row.flows.some(flow => Math.abs(row.balance - previous) === flow.units);
}

function settle(rows, opening) {
  const count = list => list.filter((row, i) => i && follows(list[i - 1].balance, row)).length;
  const reversed = [...rows].reverse();
  const score = count(reversed) - count(rows);
  // Some banks list the newest entry first.
  const ordered = score > 0 || (!score && rows.length > 1 && rows[0].date > rows.at(-1).date) ? reversed : rows;
  let running = ordered.length && follows(opening, ordered[0]) ? opening : null;
  let verified = 0, compared = 0;
  for (const row of ordered) {
    const [flow] = row.flows;
    if (row.balance !== undefined) {
      const match = running !== null && row.flows.find(item => Math.abs(row.balance - running) === item.units);
      if (running !== null) compared++;
      if (match) {
        row.units = row.balance - running;
        verified++;
      } else {
        row.gap = running !== null;
        if (row.flows.length === 1 && flow.sign) row.units = flow.sign * flow.units;
      }
      running = row.balance;
    } else {
      if (row.flows.length === 1 && flow.sign) row.units = flow.sign * flow.units;
      if (running !== null) running = row.units ? running + row.units : null;
    }
  }
  return { ordered, verified, compared };
}

function isoDates(rows, lines) {
  const numeric = rows.map(row => row.date).filter(date => date.first);
  const monthFirst = numeric.some(date => Number(date.second) > 12) && !numeric.some(date => Number(date.first) > 12);
  const iso = date => date.first
    ? [date.year, ...(monthFirst ? [date.first, date.second] : [date.second, date.first])].join("-")
    : `${date.year}-${date.month}-${date.day}`;
  // Card statements often omit the year. The latest full date printed bounds the period.
  let latest = "";
  if (rows.some(row => !row.date.year)) {
    for (const { words } of lines) words.forEach((_, i) => {
      const date = dateAt(words, i);
      if (date?.year && iso(date) > latest && Number(date.year) < 2100) latest = iso(date);
    });
    if (!latest) throw Error("This statement does not show a year. Download it as CSV from your bank instead.");
  }
  for (const row of rows) {
    if (!row.date.year) {
      row.date.year = latest.slice(0, 4);
      if (iso(row.date) > latest) row.date.year = String(Number(row.date.year) - 1);
    }
    row.date = iso(row.date);
  }
}

function amountText(units) {
  return units ? `${units < 0 ? "-" : ""}${Math.floor(Math.abs(units) / 100)}.${pad(Math.abs(units) % 100)}` : "";
}

export function tableFromPages(pages) {
  const pageLines = pages.map(linesOf);
  const lines = pageLines.flat();
  if (!lines.length)
    throw Error("This PDF is a scanned image without readable text. Download the statement from your bank’s app or website.");
  if (lines.some(line => FOREIGN.test(line.text))) throw Error("Only INR statements are supported.");
  let columns = null, centred = null, opening = null, unread = 0;
  const rows = [];
  const headers = pageLines.map(findHeader);
  const tabular = headers.some(Boolean);
  pageLines.forEach((list, index) => {
    const header = headers[index];
    if (header) ({ columns } = header);
    if (tabular && !columns) return;
    const start = header ? header.bottom : -Infinity;
    const page = readPage(list, columns, start);
    if (centred === null && page.anchors.length) {
      const [{ y, height }] = page.anchors;
      centred = page.extras.some(extra => extra.text && extra.y < y && y - extra.y < 2.6 * height);
    }
    attachNotes(page, centred);
    opening ??= page.opening;
    unread += page.unread;
    rows.push(...page.anchors.map(row => ({ ...row,
      notes: row.notes.sort((a, b) => a.y - b.y).map(note => note.text).join(" ").replace(/\s+/g, " ").trim() })));
  });
  if (!rows.length)
    throw Error("No transactions found in this PDF. Download the statement as CSV from your bank instead.");
  isoDates(rows, lines);
  const hasBalance = classify(rows, columns);
  const entries = rows.filter(row => row.flows.length);
  unread += rows.length - entries.length;
  if (!entries.length) throw Error("No transactions found in this PDF. Download the statement as CSV from your bank instead.");
  if (entries.length > MAX_ENTRIES)
    throw Error(`This statement has ${entries.length} entries. Choose a shorter period with up to ${MAX_ENTRIES}.`);
  // Cards print purchases without a sign and mark only refunds and payments.
  if (!hasBalance && !columns.some(column => ["debit", "credit"].includes(column.kind)))
    entries.forEach(({ flows }) => flows.forEach(flow => { flow.sign ||= -1; }));
  const { ordered, verified, compared } = settle(entries, opening);
  // Without headings, only an unbroken running balance shows that the right numbers were read.
  if (!tabular && (!compared || verified !== compared))
    throw Error("This statement’s layout is not recognized. Download it as CSV from your bank instead.");
  const seen = new Map();
  return {
    pdf: { verified, gaps: ordered.filter(row => row.gap).length, hasBalance, unread,
      from: ordered.reduce((min, row) => row.date < min ? row.date : min, ordered[0].date),
      to: ordered.reduce((max, row) => row.date > max ? row.date : max, ordered[0].date) },
    gaps: ordered.map(row => !!row.gap),
    rows: ordered.map(row => {
      const amount = amountText(row.units);
      const notes = row.notes.slice(0, 200);
      // The balance after an entry tells apart two equal purchases on one day, and stays the same
      // when the next statement overlaps this one. Repeats are numbered in statement order.
      const key = row.balance !== undefined ? `bal ${row.date} ${amount} ${row.balance}` :
        `pdf ${row.date} ${amount} ${notes.toLowerCase().slice(0, 60)}`;
      seen.set(key, (seen.get(key) || 0) + 1);
      return [row.date, notes, amount, seen.get(key) > 1 ? `${key} #${seen.get(key)}` : key];
    }),
  };
}
