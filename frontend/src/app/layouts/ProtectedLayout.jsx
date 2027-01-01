import { Logo } from "../../shared/components/Logo";
import { useEffect, useState } from "react";
import { Outlet, useLocation, useMatch, useNavigate } from "react-router-dom";
import { ArrowLeftRight, Eye, EyeOff, Home, Menu, Moon, PieChart, Plus, Sun, Users } from "lucide-react";
import { useSelector } from "react-redux";
import { useTheme } from "../../contexts/ThemeContext";
import { useAuth } from "../../contexts/AuthContext";
import { AddTransaction } from "../../features/transactions/components/AddTransaction";
import { NotificationBell } from "../../features/notifications/components/NotificationBell";
import { NotificationSheet } from "../../features/notifications/components/NotificationSheet";
import { useDeviceMessages } from "../../features/notifications/hooks/useDeviceMessages";
import { forgetDevice } from "../../services/pushApi";
import { Sheet } from "../../shared/components/Sheet";
import { formatMonthYear } from "../../shared/utils/formatDate";
import "../../styles/finance.css";

const tabs = [
  ["Home", Home, "/dashboard"], ["Activity", ArrowLeftRight, "/transactions"],
  ["Add", Plus], ["Groups", Users, "/groups"], ["Plan", PieChart, "/plan"],
];

export default function ProtectedLayout() {
  const { pathname } = useLocation();
  const group = useMatch("/groups/:groupId");
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { user, logout } = useAuth();
  const { dateMode, selectedMonth } = useSelector(s => s.app);
  const [sheet, setSheet] = useState(null);
  const [hidden, setHidden] = useState(false);
  const [offline, setOffline] = useState(!navigator.onLine);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  useDeviceMessages();
  const home = pathname === "/dashboard";
  // The AI chat adapts to the page it was opened from.
  const page = tabs.find(([, , path]) => path && pathname.startsWith(path))?.[0];
  const close = () => setSheet(null);
  useEffect(() => {
    setSheet(null);
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className={theme === "light" ? "fp-shell light" : "fp-shell"}>
      <main className="fp-main">
        <div className="fp-ui">
          <div className="brand"><Logo />FinPal</div>
          <header className="fp-header">
            <div>{home ? <div className="fp-welcome"><Logo /><div>
              <small>{dateMode === "month" ? formatMonthYear(selectedMonth) : selectedMonth}</small>
              <h1>Hi, {user?.firstName || "there"}</h1>
            </div></div> : <strong className="mobile-brand"><Logo />FinPal</strong>}</div>
            <div className="fp-header-actions">
              <button aria-label="Menu" onClick={() => setSheet("menu")}><Menu /></button>
              <NotificationBell onClick={() => setSheet("notifications")} />
              {home && <button aria-label="Hide amounts" aria-pressed={hidden} onClick={() => setHidden(!hidden)}>
                {hidden ? <EyeOff /> : <Eye />}
              </button>}
              <button aria-label="Switch theme" onClick={toggleTheme}>{theme === "light" ? <Moon /> : <Sun />}</button>
            </div>
          </header>
        </div>
        {offline && <p role="status" className="p-3 text-center">Offline · Balances may be out of date. Reconnect to save changes.</p>}
        <Outlet context={{ hidden, add: () => setSheet("add") }} />
      </main>
      <div className="fp-ui">
        <nav aria-label="Main">
          {tabs.map(([name, Icon, path]) => (
            <button key={name} aria-label={name}
              aria-current={path && (pathname === path || pathname.startsWith(`${path  }/`)) ? "page" : undefined}
              onClick={() => path ? navigate(path) : setSheet("add")}>
              <Icon /><span>{name}</span>
            </button>
          ))}
        </nav>
      </div>
      {sheet === "add" && <AddTransaction groupId={group?.params.groupId} onClose={close} />}
      {sheet === "notifications" && <NotificationSheet onClose={close} />}
      {sheet === "menu" && <Sheet title="FinPal" onClose={close}>
        {[["Goals", "/goals"], ["Profile", "/profile"], ["Categories", "/categories"], ["AI chat", "/chat"]].map(([title, path]) =>
          <button key={path} className="row" onClick={() => { close(); navigate(path, { state: { page } }); }}>{title}</button>,
        )}
        <button className="row" onClick={() => { forgetDevice().catch(() => {}); logout(); navigate("/", { replace: true }); }}>Log out</button>
      </Sheet>}
    </div>
  );
}
