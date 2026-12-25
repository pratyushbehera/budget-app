import { useEffect, useRef } from "react";
import { X } from "lucide-react";

export function Sheet({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    el.querySelector("#amount")?.focus();
    return () => el.close();
  }, []);

  return (
    <div className="fp-ui">
      <dialog className="fp-sheet" ref={ref} aria-label={title} onCancel={onClose}
        onClick={event => { if (event.target === ref.current) onClose(); }}>
        <section>
          <header><h2>{title}</h2><button aria-label="Close" onClick={onClose}><X /></button></header>
          {children}
        </section>
      </dialog>
    </div>
  );
}
