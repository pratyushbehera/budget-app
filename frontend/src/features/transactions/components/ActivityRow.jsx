import { ArrowDownLeft, Users, Wallet } from "lucide-react";
import { categoryIconMap } from "../../../shared/utils/categoryIconMap";

import { isIncome } from "../../../shared/utils/isIncome";

export function ActivityRow({ tx, categories, accounts, format, onClick }) {
  const income = isIncome(tx, categories);
  const Icon = income ? ArrowDownLeft : tx.groupId ? Users : categoryIconMap[tx.category.toLowerCase()] || Wallet;
  const account = accounts.find(a => a._id === tx.accountId);
  const tint = /food|dinner|eating/i.test(tx.category) ? "Food" : /travel|transport/i.test(tx.category) ? "Travel" : "";
  return <button className="row" onClick={() => onClick(tx)}>
    <span className={`icon ${  tint}`}><Icon /></span>
    <span className="description">{tx.notes || tx.category}
      <small>{tx.groupId ? "Your share" : tx.category}{account && ` · ${  account.name}`}{tx.isRecurring && " · Recurring"}</small>
    </span>
    <strong className={income ? "positive" : ""}>{income ? "+" : "−"}{format(tx.amount)}</strong>
  </button>;
}
