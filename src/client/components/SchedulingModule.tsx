import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
} from "lucide-react";
import "./admin-cms-2.0.css";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface ScheduledArticle {
  id: string;
  slug: string;
  title: string;
  status: string;
  scheduledAt: string;
  publishedAt: string;
  categoryId: string;
  authorName: string;
  views: number;
  categoryName?: string;
  category?: { id: string; name: string; slug: string } | null;
}

export interface SchedulingModuleProps {
  scheduledArticles: ScheduledArticle[];
  token: string | null;
  showToast: (message: string) => void;
  reload: () => void;
}

function parseDate(value: string | null | undefined): number | null {
  if (!value) return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : null;
}

function istParts(timestamp: number) {
  const date = new Date(timestamp + IST_OFFSET_MS);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth(),
    day: date.getUTCDate(),
    hour: date.getUTCHours(),
    minute: date.getUTCMinutes(),
    weekday: date.getUTCDay(),
  };
}

function istDateKey(timestamp: number): string {
  const { year, month, day } = istParts(timestamp);
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseDateKey(key: string): number {
  const [year, month, day] = key.split("-").map(Number);
  return Date.UTC(year, (month ?? 1) - 1, day ?? 1) - IST_OFFSET_MS;
}

function shiftDateKey(key: string, days: number): string {
  return istDateKey(parseDateKey(key) + days * DAY_MS);
}

function startOfWeekKey(reference: number): string {
  const { weekday } = istParts(reference);
  return shiftDateKey(istDateKey(reference), -((weekday + 6) % 7));
}

function formatIstTime(value: string): string {
  const timestamp = parseDate(value);
  if (timestamp === null) return "—";
  return new Date(timestamp).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatIstDateTime(value: string): string {
  const timestamp = parseDate(value);
  if (timestamp === null) return "—";
  return new Date(timestamp).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
}

function formatIstDateKey(key: string): string {
  return new Date(parseDateKey(key)).toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
  });
}

function formatIstWeekday(key: string): string {
  return new Date(parseDateKey(key)).toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
  });
}

function formatIstDayNumber(key: string): string {
  return new Date(parseDateKey(key)).toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
  });
}

function statusLabel(status: string): string {
  return status
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function statusClassName(status: string): string {
  return /^[a-z0-9-]+$/.test(status) ? `cms2-badge status-${status}` : "cms2-badge";
}

function categoryLabel(article: ScheduledArticle): string {
  return article.categoryName || article.category?.name || article.categoryId || "Uncategorized";
}

function isOverdue(article: ScheduledArticle, now: number): boolean {
  const scheduled = parseDate(article.scheduledAt);
  if (scheduled === null || scheduled >= now) return false;
  const published = parseDate(article.publishedAt);
  return published === null || published > now;
}

function publishingDate(article: ScheduledArticle): number | null {
  if (article.status === "approved") {
    const published = parseDate(article.publishedAt);
    if (published !== null) return published;
  }
  return parseDate(article.scheduledAt);
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.length > 0) return error.message;
  return "Something went wrong. Please try again.";
}

async function readErrorMessage(response: Response): Promise<string> {
  try {
    const payload: unknown = await response.json();
    if (typeof payload === "object" && payload !== null) {
      const error = (payload as { error?: unknown }).error;
      if (typeof error === "string" && error.length > 0) return error;
    }
  } catch {
    return `Request failed with status ${response.status}.`;
  }
  return `Request failed with status ${response.status}.`;
}

async function fetchScheduledArticles(token: string, signal: AbortSignal): Promise<ScheduledArticle[]> {
  const response = await fetch("/api/admin/articles?scheduled=1&status=scheduled", {
    headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
    signal,
  });
  if (!response.ok) throw new Error(await readErrorMessage(response));
  const payload: unknown = await response.json();
  if (typeof payload !== "object" || payload === null) {
    throw new Error("Unexpected response from the scheduled articles endpoint.");
  }
  const articles = (payload as { articles?: unknown }).articles;
  if (!Array.isArray(articles)) {
    throw new Error("Unexpected response from the scheduled articles endpoint.");
  }
  return articles as ScheduledArticle[];
}

async function patchArticle(
  id: string,
  token: string,
  body: { scheduledAt: string; status: string },
): Promise<void> {
  const response = await fetch(`/api/admin/articles/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(await readErrorMessage(response));
}

async function deleteArticle(id: string, token: string): Promise<void> {
  const response = await fetch(`/api/admin/articles/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error(await readErrorMessage(response));
}

export function SchedulingModule({
  scheduledArticles,
  token,
  showToast,
  reload,
}: SchedulingModuleProps) {
  const [articles, setArticles] = useState<ScheduledArticle[]>(scheduledArticles);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<{ id: string; kind: "publish" | "delete" } | null>(null);
  const [weekOffset, setWeekOffset] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const toastRef = useRef(showToast);

  useEffect(() => {
    toastRef.current = showToast;
  }, [showToast]);

  useEffect(() => {
    if (!token) setArticles(scheduledArticles);
  }, [token, scheduledArticles]);

  useEffect(() => {
    if (!token) {
      setError("Authentication required. Please sign in again.");
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetchScheduledArticles(token, controller.signal)
      .then((data) => {
        setArticles(data);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const message = getErrorMessage(err);
        setError(message);
        toastRef.current(message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [token, reloadKey]);

  const handleSchedule = () => {
    showToast("Studio create mode is not wired yet.");
  };

  const handleEdit = (article: ScheduledArticle) => {
    showToast(`Edit is not wired for "${article.title}".`);
  };

  const handlePublish = async (article: ScheduledArticle) => {
    if (!token) {
      showToast("Authentication required. Please sign in again.");
      return;
    }
    const scheduledAt = new Date().toISOString();
    setPending({ id: article.id, kind: "publish" });
    try {
      await patchArticle(article.id, token, { scheduledAt, status: "approved" });
      setArticles((current) =>
        current.map((item) =>
          item.id === article.id
            ? { ...item, status: "approved", scheduledAt, publishedAt: scheduledAt }
            : item,
        ),
      );
      showToast(`"${article.title}" published now.`);
      reload();
    } catch (err) {
      showToast(getErrorMessage(err));
    } finally {
      setPending(null);
    }
  };

  const handleDelete = async (article: ScheduledArticle) => {
    if (!token) {
      showToast("Authentication required. Please sign in again.");
      return;
    }
    setPending({ id: article.id, kind: "delete" });
    try {
      await deleteArticle(article.id, token);
      setArticles((current) => current.filter((item) => item.id !== article.id));
      showToast(`"${article.title}" deleted.`);
      reload();
    } catch (err) {
      showToast(getErrorMessage(err));
    } finally {
      setPending(null);
    }
  };

  const handleRetry = () => {
    setReloadKey((value) => value + 1);
  };

  const now = Date.now();
  const todayKey = istDateKey(now);
  const weekStartKey = startOfWeekKey(now + weekOffset * DAY_MS);
  const weekDays = Array.from({ length: 7 }, (_, index) => shiftDateKey(weekStartKey, index));
  const weekEndKey = weekDays[6];

  const sortedArticles = [...articles].sort((a, b) => {
    const left = parseDate(a.scheduledAt) ?? Number.POSITIVE_INFINITY;
    const right = parseDate(b.scheduledAt) ?? Number.POSITIVE_INFINITY;
    return left - right;
  });

  const articlesByDay = new Map<string, ScheduledArticle[]>();
  weekDays.forEach((key) => articlesByDay.set(key, []));
  for (const article of articles) {
    const scheduled = parseDate(article.scheduledAt);
    if (scheduled === null) continue;
    const bucket = articlesByDay.get(istDateKey(scheduled));
    if (bucket) bucket.push(article);
  }
  for (const bucket of articlesByDay.values()) {
    bucket.sort((a, b) => (parseDate(a.scheduledAt) ?? 0) - (parseDate(b.scheduledAt) ?? 0));
  }

  const scheduledCount = articles.filter((article) => {
    const scheduled = parseDate(article.scheduledAt);
    return (
      scheduled !== null &&
      scheduled > now &&
      article.status !== "rejected" &&
      article.status !== "archived"
    );
  }).length;

  const publishingToday = articles.filter((article) => {
    const date = publishingDate(article);
    return date !== null && istDateKey(date) === todayKey;
  }).length;

  const publishingThisWeek = articles.filter((article) => {
    const date = publishingDate(article);
    if (date === null) return false;
    const key = istDateKey(date);
    return key >= weekStartKey && key <= weekEndKey;
  }).length;

  const overdueCount = articles.filter((article) => isOverdue(article, now)).length;

  return (
    <section aria-label="Scheduled publishing">
      <header className="cms2-page-header">
        <div className="cms2-page-header-left">
          <p className="cms2-page-greeting">Editorial calendar</p>
          <h1 className="cms2-page-title">Scheduled Publishing</h1>
          <p className="cms2-page-desc">
            Track scheduled articles across the week, publish early, or remove items before they go live.
          </p>
        </div>
        <div className="cms2-page-actions">
          <button type="button" className="cms2-btn cms2-btn-primary" onClick={handleSchedule}>
            <Plus size={16} aria-hidden="true" />
            Schedule Article
          </button>
        </div>
      </header>

      {loading && articles.length === 0 ? (
        <section className="cms2-card p-4">
          <div className="cms2-loading-state">
            <div className="cms2-loading-spinner" aria-hidden="true" />
            <p>Loading scheduled articles…</p>
          </div>
        </section>
      ) : articles.length === 0 && !error ? (
        <section className="cms2-card p-2">
          <div className="cms2-empty-state">
            <div className="cms2-empty-icon">
              <Calendar size={32} aria-hidden="true" />
            </div>
            <h2 className="cms2-empty-title">No scheduled articles</h2>
            <p className="cms2-empty-desc">Schedule your first article</p>
            <button type="button" className="cms2-btn cms2-btn-primary cms2-btn-sm" onClick={handleSchedule}>
              <Plus size={14} aria-hidden="true" />
              Schedule Article
            </button>
          </div>
        </section>
      ) : articles.length === 0 && error ? (
        <section className="cms2-card p-2">
          <div className="cms2-empty-state">
            <div className="cms2-error-icon">
              <AlertTriangle size={28} aria-hidden="true" />
            </div>
            <h2 className="cms2-error-title">Unable to load scheduled articles</h2>
            <p className="cms2-error-desc">{error}</p>
            <button type="button" className="cms2-btn cms2-btn-outline cms2-btn-sm" onClick={handleRetry}>
              Retry
            </button>
          </div>
        </section>
      ) : (
        <>
          {error && (
            <div className="cms2-card mb-4 flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="flex items-start gap-2">
                <AlertTriangle size={18} className="mt-0.5 text-[var(--cms2-danger)]" />
                <div>
                  <p className="font-semibold text-[var(--cms2-heading)]">
                    Could not refresh scheduled articles
                  </p>
                  <p className="text-sm text-[var(--cms2-text-muted)]">{error}</p>
                </div>
              </div>
              <button type="button" className="cms2-btn cms2-btn-outline cms2-btn-sm" onClick={handleRetry}>
                Retry
              </button>
            </div>
          )}

          <div className="cms2-kpi-strip">
            <div className="cms2-kpi-card">
              <div className="flex flex-col gap-0.5">
                <p className="kpi-value">{scheduledCount.toLocaleString("en-IN")}</p>
                <p className="kpi-label">Scheduled Count</p>
                <p className="kpi-trend neutral">Upcoming scheduled items</p>
              </div>
              <div className="kpi-icon">
                <Calendar size={20} aria-hidden="true" />
              </div>
            </div>
            <div className="cms2-kpi-card">
              <div className="flex flex-col gap-0.5">
                <p className="kpi-value">{publishingToday.toLocaleString("en-IN")}</p>
                <p className="kpi-label">Publishing Today</p>
                <p className="kpi-trend neutral">Today · Asia/Kolkata</p>
              </div>
              <div className="kpi-icon">
                <Clock size={20} aria-hidden="true" />
              </div>
            </div>
            <div className="cms2-kpi-card">
              <div className="flex flex-col gap-0.5">
                <p className="kpi-value">{publishingThisWeek.toLocaleString("en-IN")}</p>
                <p className="kpi-label">Publishing This Week</p>
                <p className="kpi-trend neutral">Mon–Sun · Asia/Kolkata</p>
              </div>
              <div className="kpi-icon">
                <CalendarDays size={20} aria-hidden="true" />
              </div>
            </div>
            <div className="cms2-kpi-card">
              <div className="flex flex-col gap-0.5">
                <p className="kpi-value">{overdueCount.toLocaleString("en-IN")}</p>
                <p className="kpi-label">Overdue</p>
                <p className={`kpi-trend ${overdueCount > 0 ? "down" : "neutral"}`}>
                  {overdueCount > 0 ? "Needs attention" : "No overdue items"}
                </p>
              </div>
              <div className="kpi-icon">
                <AlertTriangle size={20} aria-hidden="true" />
              </div>
            </div>
          </div>

          <section className="cms2-card p-4 sm:p-5">
            <div className="cms2-schedule-toolbar">
              <div>
                <h2 className="cms2-section-heading">Weekly timeline</h2>
                <p className="cms2-schedule-week-range">
                  {formatIstDateKey(weekDays[0])} – {formatIstDateKey(weekDays[6])}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className="cms2-btn cms2-btn-outline cms2-btn-sm"
                  onClick={() => setWeekOffset((value) => value - 1)}
                  aria-label="Previous week"
                >
                  <ChevronLeft size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="cms2-btn cms2-btn-outline cms2-btn-sm"
                  onClick={() => setWeekOffset(0)}
                >
                  Today
                </button>
                <button
                  type="button"
                  className="cms2-btn cms2-btn-outline cms2-btn-sm"
                  onClick={() => setWeekOffset((value) => value + 1)}
                  aria-label="Next week"
                >
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="cms2-schedule-week-scroll">
              <div className="cms2-schedule-week">
                {weekDays.map((dayKey) => {
                  const items = articlesByDay.get(dayKey) ?? [];
                  const isToday = dayKey === todayKey;
                  return (
                    <div key={dayKey} className={isToday ? "cms2-schedule-day is-today" : "cms2-schedule-day"}>
                      <div className="cms2-schedule-day-head">
                        <p className="cms2-schedule-day-name">{formatIstWeekday(dayKey)}</p>
                        <p className="cms2-schedule-day-date">{formatIstDayNumber(dayKey)}</p>
                      </div>
                      <div className="cms2-schedule-day-body">
                        {items.length === 0 ? (
                          <p className="cms2-schedule-day-empty">No items</p>
                        ) : (
                          items.map((item) => {
                            const overdue = isOverdue(item, now);
                            return (
                              <article
                                key={item.id}
                                className={overdue ? "cms2-schedule-block overdue" : "cms2-schedule-block"}
                                title={`${item.title} — ${formatIstDateTime(item.scheduledAt)}`}
                              >
                                <span className="cms2-schedule-block-time">
                                  {formatIstTime(item.scheduledAt)}
                                </span>
                                <p className="cms2-schedule-block-title">{item.title}</p>
                                <div className="cms2-schedule-block-meta">
                                  <span className={statusClassName(item.status)}>
                                    {statusLabel(item.status)}
                                  </span>
                                  <span className="cms2-schedule-block-category">
                                    {categoryLabel(item)}
                                  </span>
                                </div>
                              </article>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="mt-6">
            <div className="cms2-section-header-wrap mb-3">
              <div>
                <p className="cms2-section-kicker">Upcoming</p>
                <h2 className="cms2-section-heading">Scheduled articles</h2>
              </div>
              <span className="cms2-badge status-scheduled">{sortedArticles.length}</span>
            </div>
            <div className="cms2-table-wrap">
              <table className="cms2-data-table">
                <thead>
                  <tr>
                    <th scope="col">Headline</th>
                    <th scope="col">Category</th>
                    <th scope="col">Author</th>
                    <th scope="col">Scheduled At (Asia/Kolkata)</th>
                    <th scope="col">Status</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedArticles.map((item) => {
                    const overdue = isOverdue(item, now);
                    const isPublishing = pending?.id === item.id && pending.kind === "publish";
                    const isDeleting = pending?.id === item.id && pending.kind === "delete";
                    return (
                      <tr key={item.id} className={overdue ? "bg-[var(--cms2-danger-soft)]" : undefined}>
                        <td>
                          <p className="cms2-table-headline">{item.title}</p>
                        </td>
                        <td>{categoryLabel(item)}</td>
                        <td>{item.authorName || "Unassigned"}</td>
                        <td>{formatIstDateTime(item.scheduledAt)}</td>
                        <td>
                          <span className={statusClassName(item.status)}>{statusLabel(item.status)}</span>
                          {overdue && (
                            <span className="ml-2 text-xs font-semibold text-[var(--cms2-danger)]">
                              Overdue
                            </span>
                          )}
                        </td>
                        <td>
                          <div className="cms2-table-actions">
                            <button
                              type="button"
                              className="cms2-action-btn edit"
                              onClick={() => handleEdit(item)}
                              disabled={pending !== null}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="cms2-btn cms2-btn-outline cms2-btn-sm"
                              onClick={() => {
                                void handlePublish(item);
                              }}
                              disabled={pending !== null || !token}
                            >
                              {isPublishing ? "Publishing…" : "Publish Now"}
                            </button>
                            <button
                              type="button"
                              className="cms2-action-btn delete"
                              onClick={() => {
                                void handleDelete(item);
                              }}
                              disabled={pending !== null}
                            >
                              {isDeleting ? "Deleting…" : "Delete"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </section>
  );
}

export default SchedulingModule;