import { useState } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useDispatch, useSelector } from "react-redux";
import { format, parseISO } from "date-fns";
import { setDateRange } from "../../app/store/appSlice";
import { Sheet } from "./Sheet";

const months = Array.from({ length: 12 }, (_, i) => format(new Date(2020, i), "MMM"));

function PeriodSheet({ current, close }) {
  const dispatch = useDispatch();
  const today = format(new Date(), "yyyy-MM-dd");
  const anchor = current.dateMode === "range" ? current.startDate : current.selectedMonth;
  const [year, setYear] = useState(Number(anchor.slice(0, 4)));
  const [month, setMonth] = useState(Number(anchor.slice(5, 7)) || Number(today.slice(5, 7)));
  const [mode, setMode] = useState(current.dateMode);
  const [start, setStart] = useState(current.dateMode === "range" ? current.startDate : today);
  const [end, setEnd] = useState(current.dateMode === "range" ? current.endDate : today);
  const range = mode === "range";
  const valid = !range || (start && end && start <= end);
  function apply() {
    const annual = mode === "year";
    const label = annual ? String(year) : `${year}-${String(month).padStart(2, "0")}`;
    dispatch(setDateRange({
      mode, month: range ? `${format(parseISO(start), "d MMM yy")} – ${format(parseISO(end), "d MMM yy")}` : label,
      startDate: range ? start : annual ? `${year}-01-01` : null,
      endDate: range ? end : annual ? `${year}-12-31` : null,
    }));
    close();
  }
  return <Sheet title="Choose period" onClose={close}>
    <div className="fp-stack">
      <div className="fp-switch">
        {["month", "year", "range"].map(key => <button key={key} aria-pressed={mode === key} onClick={() => setMode(key)}>{key}</button>)}
      </div>
      {range ? <>
        <label className="fp-field">From<input type="date" value={start} onChange={e => setStart(e.target.value)} /></label>
        <label className="fp-field">To<input type="date" min={start} value={end} onChange={e => setEnd(e.target.value)} /></label>
        {!valid && <p role="alert">Choose an end date on or after the start date.</p>}
      </> : <>
        <div className="fp-year">
          <button aria-label="Previous year" disabled={year <= 1000} onClick={() => setYear(year - 1)}><ChevronLeft /></button>
          <strong>{year}</strong>
          <button aria-label="Next year" disabled={year >= 9999} onClick={() => setYear(year + 1)}><ChevronRight /></button>
        </div>
        {mode === "month" && <div className="fp-months">
          {months.map((name, i) => <button key={name} aria-pressed={i + 1 === month} onClick={() => setMonth(i + 1)}>{name}</button>)}
        </div>}
      </>}
      <button className="primary" disabled={!valid} onClick={apply}>Apply period</button>
    </div>
  </Sheet>;
}

export function DateRangePicker() {
  const current = useSelector(state => state.app);
  const [open, setOpen] = useState(false);
  const label = current.dateMode === "month" ? format(parseISO(`${current.selectedMonth}-01`), "MMMM yyyy") : current.selectedMonth;
  return <div className="fp-ui">
    <button className="fp-period" onClick={() => setOpen(true)} aria-haspopup="dialog"><CalendarDays />{label}<ChevronDown /></button>
    {open && <PeriodSheet current={current} close={() => setOpen(false)} />}
  </div>;
}
