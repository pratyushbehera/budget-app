import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { Moon, Sun } from "lucide-react";
import { hasPendingJoin } from "../shared/utils/pendingJoin";
import { useTheme } from "../contexts/ThemeContext";
import { Logo } from "../shared/components/Logo";
import { Sheet } from "../shared/components/Sheet";
import { Hero } from "../features/landing/components";
import AuthPanel from "../features/landing/components/AuthPanel";
import { AUTH_CONFIG, AUTH_VIEWS } from "../features/landing/components/authConstants";

export default function HomePage() {
  const { theme, toggleTheme } = useTheme();
  const { expired } = useAuth();
  // Group invitation emails link to /#join=<address> for people without an account.
  const { hash } = useLocation();
  const invitedEmail = new URLSearchParams(hash.slice(1)).get("join") || "";
  const [view, setView] = useState(invitedEmail ? AUTH_VIEWS.SIGNUP : AUTH_VIEWS.LOGIN);
  const [open, setOpen] = useState(!!invitedEmail);
  const [desktop, setDesktop] = useState(() => window.matchMedia("(min-width: 900px)").matches);
  useEffect(() => {
    const media = window.matchMedia("(min-width: 900px)");
    const change = () => { setDesktop(media.matches); setOpen(false); };
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  const config = AUTH_CONFIG[view];
  const panel = <div className="fp-auth">
    <AuthPanel view={view} onNavigate={setView} invitedEmail={invitedEmail} />
    <div className="fp-switch-auth">{config.subtitle}
      <button onClick={() => setView(config.switchView)}>{config.switchLabel}</button>
    </div>
  </div>;
  return <div className={`fp-shell fp-entry ${theme === "light" ? "light" : ""}`}>
    <div className="fp-ui">
      <header>
        <div className="flex items-center gap-2 text-xl font-semibold"><Logo />FinPal</div>
        <button aria-label="Switch theme" onClick={toggleTheme}>{theme === "light" ? <Moon /> : <Sun />}</button>
      </header>
      {expired && <p className="panel" role="status">Your session expired. Log in again to continue.</p>}
      {hasPendingJoin() && <p className="panel" role="status">Log in or create an account to join the group.</p>}
      <main>
        <Hero />
        {desktop ? <section className="panel fp-auth-card"><h2>{config.title}</h2>{panel}</section> :
          <div className="fp-stack">
            <button className="primary" onClick={() => { setView(AUTH_VIEWS.LOGIN); setOpen(true); }}>Login</button>
            <button className="secondary" onClick={() => { setView(AUTH_VIEWS.SIGNUP); setOpen(true); }}>Create account</button>
            {open && <Sheet title={config.title} onClose={() => setOpen(false)}>{panel}</Sheet>}
          </div>}
      </main>
    </div>
  </div>;
}
