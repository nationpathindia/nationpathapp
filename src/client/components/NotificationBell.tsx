import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCheck, Loader2 } from "lucide-react";
import "./admin-cms-2.0.css";

interface NotificationItem {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
  type: string;
  read: boolean;
  createdAt: string;
}

interface NotificationBellProps {
  token: string | null;
  showToast: (message: string) => void;
}

function formatTime(value: string): string {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return "";
  return new Date(timestamp).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

export function NotificationBell({ token, showToast }: NotificationBellProps) {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!token) return;
      if (!silent) setLoading(true);
      try {
        const response = await fetch("/api/admin/notifications", {
          headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
        });
        if (response.status === 401) {
          setError("Session expired. Please sign in again.");
          return;
        }
        if (!response.ok) throw new Error(`Notifications failed (${response.status}).`);
        const payload: unknown = await response.json();
        if (typeof payload !== "object" || payload === null) throw new Error("Unexpected notifications response.");
        const data = payload as { notifications?: unknown; unread?: unknown };
        const list = Array.isArray(data.notifications) ? (data.notifications as NotificationItem[]) : [];
        setItems(list);
        setUnread(Number(data.unread ?? list.filter((item) => !item.read).length) || 0);
        setError(null);
      } catch (err) {
        setError(err instanceof Error && err.message.length > 0 ? err.message : "Could not load notifications.");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [token],
  );

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(true), 60_000);
    const refresh = () => void load(true);
    window.addEventListener("focus", refresh);
    window.addEventListener("nationpath:notifications", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("nationpath:notifications", refresh);
    };
  }, [load]);

  const markRead = async (id: string) => {
    if (!token) return;
    setItems((current) => current.map((item) => (item.id === id ? { ...item, read: true } : item)));
    setUnread((current) => Math.max(0, current - 1));
    try {
      const response = await fetch(`/api/admin/notifications/${encodeURIComponent(id)}/read`, {
        method: "PATCH",
        headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        const payload: any = await response.json().catch(() => null);
        showToast(payload?.error || "Could not mark notification as read.");
        void load(true);
      }
    } catch {
      showToast("Could not mark notification as read.");
      void load(true);
    }
  };

  const markAllRead = async () => {
    if (!token) return;
    try {
      const response = await fetch("/api/admin/notifications/read-all", {
        method: "POST",
        headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error(`Mark-all failed (${response.status}).`);
      setItems((current) => current.map((item) => ({ ...item, read: true })));
      setUnread(0);
      showToast("All notifications marked as read.");
    } catch {
      showToast("Could not mark all notifications as read.");
      void load(true);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          if (open) {
            setOpen(false);
            return;
          }
          setOpen(true);
          void load(true);
        }}
        className="relative flex h-9 w-9 items-center justify-center rounded-lg text-[var(--cms2-text-muted)] hover:bg-white/10 hover:text-[var(--cms2-text)] transition"
        aria-label={unread > 0 ? `Notifications (${unread} unread)` : "Notifications"}
        aria-expanded={open}
      >
        <Bell size={18} aria-hidden="true" />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--cms2-danger,#dc2626)] px-1 text-[10px] font-bold text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-[var(--cms2-border)] bg-[var(--cms2-surface,#ffffff)] shadow-xl z-50">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--cms2-border)] px-3 py-2">
            <p className="text-sm font-semibold text-[var(--cms2-heading)]">Notifications</p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className="rounded-md px-2 py-1 text-xs font-medium text-[var(--cms2-primary,#163c80)] hover:bg-white/10"
                onClick={() => void markAllRead()}
                disabled={unread === 0}
              >
                <CheckCheck size={14} aria-hidden="true" />
                <span className="sr-only">Mark all read</span>
              </button>
              <button type="button" className="rounded-md p-1 text-[var(--cms2-text-muted)] hover:bg-white/10" onClick={() => setOpen(false)} aria-label="Close notifications">
                <Bell size={14} aria-hidden="true" />
              </button>
            </div>
          </div>

          {loading && items.length === 0 && (
            <div className="flex items-center gap-2 px-3 py-4 text-sm text-[var(--cms2-text-muted)]">
              <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              Loading notifications…
            </div>
          )}

          {error && (
            <div className="px-3 py-3 text-xs text-[var(--cms2-danger)]">
              {error}{" "}
              <button type="button" className="underline" onClick={() => void load(true)}>Retry</button>
            </div>
          )}

          {!error && items.length === 0 && (
            <div className="px-3 py-5 text-center text-sm text-[var(--cms2-text-muted)]">No notifications yet.</div>
          )}

          {!error && items.length > 0 && (
            <ul className="max-h-80 overflow-y-auto divide-y divide-[var(--cms2-border)]">
              {items.map((item) => (
                <li key={item.id} className={item.read ? "" : "bg-[var(--cms2-primary-soft,#eef2fa)]"}>
                  {item.link ? (
                    <a
                      href={item.link}
                      onClick={() => void markRead(item.id)}
                      className="block px-3 py-2.5 hover:bg-white/5"
                    >
                      <span className="block text-sm font-medium text-[var(--cms2-heading)]">{item.title}</span>
                      {item.body && <span className="mt-0.5 block text-xs text-[var(--cms2-text-muted)]">{item.body}</span>}
                      <span className="mt-1 block text-[10px] uppercase tracking-wide text-[var(--cms2-text-muted)]">{formatTime(item.createdAt)}</span>
                    </a>
                  ) : (
                    <button type="button" onClick={() => void markRead(item.id)} className="block w-full px-3 py-2.5 text-left hover:bg-white/5">
                      <span className="block text-sm font-medium text-[var(--cms2-heading)]">{item.title}</span>
                      {item.body && <span className="mt-0.5 block text-xs text-[var(--cms2-text-muted)]">{item.body}</span>}
                      <span className="mt-1 block text-[10px] uppercase tracking-wide text-[var(--cms2-text-muted)]">{formatTime(item.createdAt)}</span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          <div className="border-t border-[var(--cms2-border)] px-3 py-2 text-[11px] text-[var(--cms2-text-muted)]">
            {unread > 0 ? `${unread} unread` : "All caught up"}
          </div>
        </div>
      )}
    </div>
  );
}

export default NotificationBell;