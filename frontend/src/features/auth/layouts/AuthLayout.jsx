import { Moon, Sun } from "lucide-react";
import { Link } from "react-router-dom";
import { useTheme } from "../../../contexts/ThemeContext";
import { Landscape } from "../../../shared/components/Landscape";
import { Logo } from "../../../shared/components/Logo";

export function AuthLayout({ title, subtitle, children }) {
  const { theme, toggleTheme } = useTheme();
  return <div className={`fp-shell fp-entry ${theme === "light" ? "light" : ""}`}>
    <div className="fp-ui">
      <header>
        <div className="flex items-center gap-2 text-xl font-semibold"><Logo />FinPal</div>
        <button aria-label="Switch theme" onClick={toggleTheme}>{theme === "light" ? <Moon /> : <Sun />}</button>
      </header>
      <main>
        <div className="fp-intro">
          <div className="hero fp-auth-hero">
            <Landscape />
            <h1>{title}</h1>
            <span>{subtitle}</span>
          </div>
        </div>
        <section className="panel fp-auth-card">
          <div className="fp-auth">
            {children}
            <div className="fp-switch-auth"><Link to="/">Back to sign in</Link></div>
          </div>
        </section>
      </main>
    </div>
  </div>;
}
