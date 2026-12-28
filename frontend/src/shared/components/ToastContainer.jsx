import { useToast } from "../../contexts/ToastContext";
import { CheckCircle, AlertTriangle, XCircle, Info, X } from "lucide-react";

const icons = { success: CheckCircle, warning: AlertTriangle, error: XCircle, info: Info };

export function ToastContainer() {
  const { toasts, removeToast } = useToast();
  return <div className="fp-toasts" aria-live="polite">
    {toasts.map(toast => {
      const Icon = icons[toast.type] || Info;
      return <div key={toast.id} className="fp-toast" data-tone={toast.type} role={toast.type === "error" ? "alert" : "status"}>
        <Icon size={21} />
        <div><b>{toast.title}</b>{toast.message && <small>{toast.message}</small>}</div>
        <button aria-label="Dismiss notification" onClick={() => removeToast(toast.id)}><X size={17} /></button>
      </div>;
    })}
  </div>;
}
