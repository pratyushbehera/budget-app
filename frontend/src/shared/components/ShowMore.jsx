import { useState } from "react";

/** Keeps long lists short: shows the first `step` items and reveals more on request. */
export function ShowMore({ items, step = 5, label = "items", children }) {
  const [shown, setShown] = useState(step);
  const left = items.length - shown;
  return <>
    {children(items.slice(0, shown))}
    {items.length > step && <div className="fp-show-more">
      {left > 0 && <button type="button" onClick={() => setShown(shown + step * 2)}>Show {Math.min(left, step * 2)} more</button>}
      {shown > step && <button type="button" onClick={() => setShown(step)}>Show less</button>}
      <small>{Math.min(shown, items.length)} of {items.length} {label}</small>
    </div>}
  </>;
}
