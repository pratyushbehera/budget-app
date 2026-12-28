import { Landscape } from "./Landscape";
import { Logo } from "./Logo";
import "../../styles/finance.css";

// Reads storage instead of ThemeContext because the error boundary renders outside every provider.
function isDark() {
  try {
    return localStorage.getItem("app-theme") === "dark";
  } catch {
    return false;
  }
}

export function StatusPage({ label, title, message, children }) {
  return <div className={`fp-shell fp-entry fp-status ${isDark() ? "" : "light"}`}>
    <div className="fp-ui">
      <header>
        <div className="flex items-center gap-2 text-xl font-semibold"><Logo />FinPal</div>
      </header>
      <main>
        <div className="fp-intro">
          <div className="hero">
            <Landscape />
            {label && <span>{label}</span>}
            <h1>{title}</h1>
          </div>
        </div>
        <p className="fp-status-message">{message}</p>
        {children}
      </main>
    </div>
  </div>;
}
