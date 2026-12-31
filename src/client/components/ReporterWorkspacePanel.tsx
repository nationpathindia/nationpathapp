import { useCallback, useEffect, useState } from "react";
import { Briefcase, Loader2, RefreshCw, TriangleAlert } from "lucide-react";
import "./admin-cms-2.0.css";

interface Assignment {
  id: string;
  articleId?: string;
  title: string;
  reporterId?: string;
  reporterName?: string;
  editorId?: string;
  editorName?: string;
  priority?: string;
  deadline?: string | null;
  status: string;
  notes?: string | null;
  createdAt?: string;
  updatedAt?: string;
  completedAt?: string | null;
  overdue?: boolean;
}

interface ReporterWorkspacePanelProps {
  token: string | null;
  showToast: (message: string) => void;
  reload: () => void;
}

function istDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return "—";
  return new Date(timestamp).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function statusLabel(status: string): string {
  return status.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function ReporterWorkspacePanel({ token, showToast, reload }: ReporterWorkspacePanelProps) {
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!token) {
        setError("Authentication required. Please sign in again.");
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      try {
        const response = await fetch("/api/admin/editorial/assignments", {
          headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
        });
        if (!response.ok) throw new Error(`Could not load your assignments (${response.status}).`);
        const payload: unknown = await response.json();
        if (typeof payload !== "object" || payload === null) throw new Error("Unexpected assignments response.");
        const data = payload as { assignments?: unknown; count?: number };
        const list = Array.isArray(data.assignments) ? (data.assignments as Assignment[]) : [];
        setAssignments(list);
        setError(null);
      } catch (err) {
        setError(err instanceof Error && err.message.length > 0 ? err.message : "Could not load your assignments.");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [token],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const changeStatus = async (assignment: Assignment, next: "in_progress" | "submitted" | "cancelled") => {
    if (!token) return;
    if (next === "cancelled" && !window.confirm(`Cancel "${assignment.title}"? This cannot be undone.`)) return;
    setPendingId(assignment.id);
    setError(null);
    try {
      const response = await fetch(`/api/admin/editorial/assignments/${encodeURIComponent(assignment.id)}/status`, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ status: next }),
      });
      if (!response.ok) {
        let message = `Status update failed (${response.status}).`;
        try {
          const payload: any = await response.json();
          if (typeof payload?.error === "string") message = payload.error;
        } catch {
          /* keep default message */
        }
        throw new Error(message);
      }
      showToast(`"${assignment.title}" marked as ${statusLabel(next)}.`);
      await load(true);
      reload();
    } catch (err) {
      setError(err instanceof Error && err.message.length > 0 ? err.message : "Status update failed.");
    } finally {
      setPendingId(null);
    }
  };

  const actionsFor = (status: string): Array<{ next: "in_progress" | "submitted" | "cancelled"; label: string; outline?: boolean }> => {
    if (status === "open") return [{ next: "in_progress", label: "Start" }, { next: "cancelled", label: "Cancel", outline: true }];
    if (status === "in_progress") return [{ next: "submitted", label: "Submit" }, { next: "cancelled", label: "Cancel", outline: true }];
    if (status === "corrections_required") return [{ next: "submitted", label: "Resubmit" }, { next: "cancelled", label: "Cancel", outline: true }];
    return [];
  };

  return (
    <section aria-label="Reporter workspace" className="space-y-6">
      <header className="cms2-page-header">
        <div className="cms2-page-header-left">
          <p className="cms2-page-greeting">Reporter newsroom</p>
          <h1 className="cms2-page-title">Reporter Workspace</h1>
          <p className="cms2-page-desc">
            Your editorial assignments, deadlines, and submission status. Times are Asia/Kolkata (IST).
          </p>
        </div>
        <div className="cms2-page-actions">
          <button type="button" className="cms2-btn cms2-btn-outline" onClick={() => void load()} disabled={loading || pendingId !== null}>
            {loading ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <RefreshCw size={16} aria-hidden="true" />}
            Refresh
          </button>
        </div>
      </header>

      {error && (
        <div className="cms2-card flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex items-start gap-2">
            <TriangleAlert size={18} className="mt-0.5 text-[var(--cms2-danger)]" aria-hidden="true" />
            <p className="text-sm text-[var(--cms2-text-muted)]">{error}</p>
          </div>
          <button type="button" className="cms2-btn cms2-btn-outline cms2-btn-sm" onClick={() => void load()}>Retry</button>
        </div>
      )}

      <div className="cms2-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--cms2-text-muted)]">
          <Briefcase size={15} aria-hidden="true" />
          <span>{assignments.length} assignment{assignments.length === 1 ? "" : "s"}</span>
          <span className="ml-auto">Reporter-scoped view · reassignment and priority are managed by editors</span>
        </div>
      </div>

      {loading && assignments.length === 0 && (
        <div className="cms2-card flex items-center gap-2 p-5 text-sm text-[var(--cms2-text-muted)]">
          <Loader2 size={16} className="animate-spin" aria-hidden="true" />
          Loading your assignments…
        </div>
      )}

      {!loading && !error && assignments.length === 0 && (
        <div className="cms2-card p-6 text-center text-sm text-[var(--cms2-text-muted)]">
          No active assignments right now. New assignments will appear here.
        </div>
      )}

      {assignments.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-[var(--cms2-border)]">
          <table className="min-w-full divide-y divide-[var(--cms2-border)] text-sm">
            <thead className="bg-[var(--cms2-surface-soft,#f8fafc)]">
              <tr>
                <th className="px-4 py-2.5 text-left font-semibold text-[var(--cms2-heading)]">Assignment</th>
                <th className="px-4 py-2.5 text-left font-semibold text-[var(--cms2-heading)]">Status</th>
                <th className="px-4 py-2.5 text-left font-semibold text-[var(--cms2-heading)]">Priority</th>
                <th className="px-4 py-2.5 text-left font-semibold text-[var(--cms2-heading)]">Deadline</th>
                <th className="px-4 py-2.5 text-right font-semibold text-[var(--cms2-heading)]">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cms2-border)] bg-[var(--cms2-surface)]">
              {assignments.map((assignment) => {
                const actions = actionsFor(assignment.status);
                return (
                  <tr key={assignment.id}>
                    <td className="max-w-xs px-4 py-3">
                      <p className="font-medium text-[var(--cms2-heading)]">{assignment.title}</p>
                      <p className="text-xs text-[var(--cms2-text-muted)]">
                        Editor: {assignment.editorName || "—"} · {assignment.articleId ? "Article linked" : "No article"}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`cms2-badge ${/^[a-z0-9-]+$/.test(assignment.status) ? `status-${assignment.status}` : ""}`}>
                        {statusLabel(assignment.status)}
                      </span>
                      {assignment.overdue && <span className="ml-2 cms2-badge cms2-text-danger">Overdue</span>}
                    </td>
                    <td className="px-4 py-3">{assignment.priority || "normal"}</td>
                    <td className="px-4 py-3 text-[var(--cms2-text-muted)]">{istDateTime(assignment.deadline)}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {actions.map((action) => (
                          <button
                            key={action.next}
                            type="button"
                            className={`cms2-btn cms2-btn-xs ${action.outline ? "cms2-btn-outline" : "cms2-btn-primary"}`}
                            onClick={() => void changeStatus(assignment, action.next)}
                            disabled={pendingId === assignment.id}
                          >
                            {pendingId === assignment.id ? "Saving…" : action.label}
                          </button>
                        ))}
                        {actions.length === 0 && <span className="text-xs text-[var(--cms2-text-muted)]">No reporter actions</span>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="cms2-caption px-1">
        Submit only after the article is complete; corrections_required items can be resubmitted or cancelled. Editors handle reassignment and priority.
      </p>
    </section>
  );
}

export default ReporterWorkspacePanel;