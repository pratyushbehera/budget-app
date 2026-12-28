import { Bell, CalendarClock, Check, Lightbulb, Users } from "lucide-react";
import { useMarkAllRead, useMarkRead, useNotifications } from "../../../services/notificationApi";
import { Sheet } from "../../../shared/components/Sheet";

const icons = { Reminder: CalendarClock, Insight: Lightbulb, Group: Users };

export function NotificationSheet({ onClose }) {
  const { data = [], isLoading, error, refetch } = useNotifications();
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();
  const failed = markRead.error || markAll.error;
  return <Sheet title="Notifications" onClose={onClose}>
    {data.some(item => !item.isRead) && <button className="secondary w-full" disabled={markAll.isPending}
      onClick={() => markAll.mutate()}><Check />Mark all as read</button>}
    {failed && <p role="alert">{failed.message}</p>}
    {isLoading ? <p>Loading notifications…</p> : error ?
      <button className="secondary" onClick={() => refetch()}>Retry loading notifications</button> :
      !data.length && <p>You’re all caught up.</p>}
    {data.map(item => {
      const Icon = icons[item.type] || Bell;
      return <div key={item._id} className="row fp-notice" data-unread={!item.isRead}>
        <span className="icon"><Icon /></span>
        <span className="flex-1 min-w-0">{item.title}
          <small>{item.message}</small>
          <small>{new Date(item.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</small>
        </span>
        {!item.isRead && <button aria-label={`Mark as read: ${item.title}`} disabled={markRead.isPending}
          onClick={() => markRead.mutate(item._id)}><Check /></button>}
      </div>;
    })}
  </Sheet>;
}
