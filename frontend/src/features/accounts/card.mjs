import { formatCurrency } from "../../shared/utils/formatCurrency.js";

const rupees = formatCurrency;
export const toPaise = value => Math.round(Number(value) * 100);

// Cards show what is owed. Every other account shows its balance.
export function balanceText(account, paise = account.balancePaise, format = rupees) {
  if (account.type !== "card") return format(paise / 100);
  return paise > 0 ? `${format(paise / 100)} in credit` : `${format(Math.abs(paise) / 100)} owed`;
}

export const shortDay = date => new Date(`${date}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

export function billText({ bill }, format = rupees) {
  if (!bill.billPaise) return `Nothing due · Next bill closes ${shortDay(bill.nextCloseOn)}`;
  return `${format(bill.billPaise / 100)} ${bill.overdue ? "was due" : "due"} ${shortDay(bill.dueDate)}`;
}

/** Reads the card fields of the account form. Money owed is stored as a negative balance. */
export function readCard(form, creating) {
  const limit = form.get("limit");
  const body = { card: {
    statementDay: Number(form.get("statementDay")), dueDay: Number(form.get("dueDay")),
    limitPaise: limit ? toPaise(limit) : undefined,
  } };
  if (!creating) return body;
  return { ...body, openingPaise: -toPaise(form.get("owed")) || 0, openingBilledPaise: toPaise(form.get("billed")) };
}
