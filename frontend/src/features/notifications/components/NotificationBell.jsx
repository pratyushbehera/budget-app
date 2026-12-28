import { Bell } from "lucide-react";
import { useNotifications } from "../../../services/notificationApi";

export function NotificationBell({ onClick }) {
  const { data = [] } = useNotifications();
  const unread = data.filter(item => !item.isRead).length;
  return <button aria-label="Notifications" aria-describedby={unread ? "fp-unread" : undefined}
    className="fp-bell" onClick={onClick}>
    <Bell />
    {unread > 0 && <span id="fp-unread" className="fp-badge">{unread > 9 ? "9+" : unread}<span className="sr-only"> unread</span></span>}
  </button>;
}
