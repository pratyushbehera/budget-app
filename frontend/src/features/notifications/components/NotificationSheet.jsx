import { useState } from "react";
import { Bell, CalendarClock, Check, Lightbulb, Trash2, Users, X } from "lucide-react";
import {
  useClearNotifications, useMarkAllRead, useMarkRead, useNotifications, useRemoveNotification,
} from "../../../services/notificationApi";
import { ConfirmSheet } from "../../../shared/components/ConfirmSheet";
import { Sheet } from "../../../shared/components/Sheet";
import { DeviceSwitch } from "./DeviceSwitch";

const icons = { Reminder: CalendarClock, Insight: Lightbulb, Group: Users };

export function NotificationSheet({ onClose }) {
  const { data = [], isLoading, error, refetch } = useNotifications();
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();
  const remove = useRemoveNotification();
  const clear = useClearNotifications();
  const [until, setUntil] = useState(null);
  const failed = markRead.error || markAll.error || remove.error;
  if (until) return <ConfirmSheet title="Clear notifications" action="Clear all" request={clear}
    onConfirm={() => clear.mutate(until, { onSuccess: () => setUntil(null) })} onClose={() => setUntil(null)}>
    This deletes all your notifications. It cannot be undone.
  </ConfirmSheet>;
  return <Sheet title="Notifications" onClose={onClose}>
    <DeviceSwitch />
    {data.length > 0 && <div className="fp-actions">
      {data.some(item => !item.isRead) && <button className="secondary" disabled={markAll.isPending}
        onClick={() => markAll.mutate()}><Check />Mark all read</button>}
      <button className="secondary" onClick={() => { clear.reset(); setUntil(data[0].createdAt); }}><Trash2 />Clear all</button>
    </div>}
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
        <button aria-label={`Remove: ${item.title}`} onClick={() => remove.mutate(item._id)}><X /></button>
      </div>;
    })}
  </Sheet>;
}
