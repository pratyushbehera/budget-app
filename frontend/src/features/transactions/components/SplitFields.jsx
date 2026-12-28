/** Payer and split controls shared by the add and edit sheets. */
export function SplitFields({ split, members, userId, paidBy, onPayer, valid }) {
  const name = s => s.userId === userId ? "You" :
    members.find(m => m.userId?._id === s.userId)?.userId.firstName || s.email;
  const { splitDetails, splitMode } = split;
  return <>
    <label>Paid by<select name="paidBy" value={paidBy || ""} onChange={e => onPayer(e.target.value)}>
      {!splitDetails.some(s => s.userId === paidBy) && <option disabled value={paidBy || ""}>Former member</option>}
      {splitDetails.map(s => <option key={s.userId} value={s.userId}>{name(s)}</option>)}
    </select></label>
    <div className="split">
      <label>Split · {splitDetails.length} people<select aria-label="Split method" value={splitMode} onChange={e => split.setSplitMode(e.target.value)}>
        <option value="equal">Equally</option><option value="exact">Exact amounts</option><option value="percent">Percentages</option>
      </select></label>
      {splitDetails.map((s, i) => <div key={s.userId}><span>{name(s)}</span>
        {splitMode !== "equal" && <input aria-label={`${name(s)} ${splitMode}`} inputMode="decimal"
          value={splitMode === "exact" ? s.amount : s.percent}
          onChange={e => (splitMode === "exact" ? split.updateExact : split.updatePercent)(i, e.target.value)} />}
        {splitMode !== "exact" && <b>{split.isSplitValid ? `₹${s.amount.toFixed(2)}` : "—"}</b>}
      </div>)}
      {valid && !split.isSplitValid && <p role="alert">{splitMode === "percent" ? "Percentages must total 100%." : "Shares must match the amount."}</p>}
    </div>
  </>;
}
