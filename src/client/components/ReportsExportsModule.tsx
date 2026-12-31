import { useState } from "react";
import { Download, FileJson, FileSpreadsheet, Loader2 } from "lucide-react";
import "./admin-cms-2.0.css";

type DatasetId = "articles" | "comments" | "audit-logs" | "assignments";

interface Dataset {
  id: DatasetId;
  label: string;
  description: string;
  icon: "articles" | "comments" | "audit" | "assignments";
}

const DATASETS: Dataset[] = [
  { id: "articles", label: "Articles", description: "Slug, status, author, category, publish/schedule times, views, and timestamps.", icon: "articles" },
  { id: "comments", label: "Reader Comments", description: "Comment body, author, article, moderation status, and creation time.", icon: "comments" },
  { id: "audit-logs", label: "Audit Logs", description: "Actor, action, resource, summary, and timestamp for every audited write.", icon: "audit" },
  { id: "assignments", label: "Editorial Assignments", description: "Assignment ownership, priority, deadline, status, notes, and completion time.", icon: "assignments" },
];

interface ReportsExportsModuleProps {
  token: string | null;
  showToast: (message: string) => void;
  reload: () => void;
}

function datasetIcon(id: Dataset["icon"]) {
  if (id === "articles") return <FileSpreadsheet size={18} aria-hidden="true" />;
  if (id === "comments") return <FileText size={18} aria-hidden="true" />;
  if (id === "audit") return <FileSearch size={18} aria-hidden="true" />;
  return <FileJson size={18} aria-hidden="true" />;
}

export function ReportsExportsModule({ token, showToast, reload }: ReportsExportsModuleProps) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState<DatasetId | "all" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const buildQuery = (format: "csv" | "json") => {
    const params = new URLSearchParams({ format });
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    params.set("limit", "5000");
    return params.toString();
  };

  const exportDataset = async (dataset: DatasetId, format: "csv" | "json") => {
    if (!token) {
      setError("Authentication required. Please sign in again.");
      return;
    }
    setBusy(dataset);
    setError(null);
    try {
      const response = await fetch(`/api/admin/reports/export/${dataset}?${buildQuery(format)}`, {
        headers: { Accept: format === "json" ? "application/json" : "text/csv", Authorization: `Bearer ${token}` },
      });
      if (!response.ok) {
        let message = `Export failed (${response.status}).`;
        try {
          const payload: any = await response.json();
          if (typeof payload?.error === "string") message = payload.error;
        } catch {
          /* keep default message */
        }
        throw new Error(message);
      }
      const blob = await response.blob();
      const filename = `reports-${dataset}-${new Date().toISOString().slice(0, 10)}.${format}`;
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      const kb = Math.max(1, Math.round(blob.size / 1024));
      showToast(`${dataset} ${format.toUpperCase()} export downloaded (${kb} KB).`);
      await reload();
    } catch (err) {
      setError(err instanceof Error && err.message.length > 0 ? err.message : "Export failed. Please try again.");
    } finally {
      setBusy(null);
    }
  };

  const exportAll = async (format: "csv" | "json") => {
    setBusy("all");
    setError(null);
    let failures = 0;
    for (const dataset of DATASETS) {
      try {
        const response = await fetch(`/api/admin/reports/export/${dataset.id}?${buildQuery(format)}`, {
          headers: { Accept: format === "json" ? "application/json" : "text/csv", Authorization: `Bearer ${token ?? ""}` },
        });
        if (!response.ok) {
          failures += 1;
          continue;
        }
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = `reports-${dataset.id}-${new Date().toISOString().slice(0, 10)}.${format}`;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(url);
      } catch {
        failures += 1;
      }
    }
    setBusy(null);
    if (failures === 0) showToast(`All ${DATASETS.length} reports exported as ${format.toUpperCase()}.`);
    else setError(`${failures} report export(s) failed. Check your permissions and retry.`);
  };

  return (
    <section aria-label="Reports and exports" className="space-y-6">
      <header className="cms2-page-header">
        <div className="cms2-page-header-left">
          <p className="cms2-page-greeting">Newsroom reporting</p>
          <h1 className="cms2-page-title">Reports &amp; Exports</h1>
          <p className="cms2-page-desc">
            Export articles, reader comments, audit logs, and editorial assignments as CSV or JSON. Optional date filters apply to each record's creation date (Asia/Kolkata calendar days).
          </p>
        </div>
        <div className="cms2-page-actions">
          <button type="button" className="cms2-btn cms2-btn-outline" onClick={() => void exportAll("csv")} disabled={busy !== null || !token}>
            {busy === "all" ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}
            Export all CSV
          </button>
          <button type="button" className="cms2-btn cms2-btn-primary" onClick={() => void exportAll("json")} disabled={busy !== null || !token}>
            {busy === "all" ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <FileJson size={16} aria-hidden="true" />}
            Export all JSON
          </button>
        </div>
      </header>

      {error && (
        <div className="cms2-card flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex items-start gap-2">
            <FileSpreadsheet size={18} className="mt-0.5 text-[var(--cms2-danger)]" aria-hidden="true" />
            <p className="text-sm text-[var(--cms2-text-muted)]">{error}</p>
          </div>
          <button type="button" className="cms2-btn cms2-btn-outline cms2-btn-sm" onClick={() => setError(null)}>Dismiss</button>
        </div>
      )}

      <div className="cms2-card p-4 sm:p-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1">
            <span className="cms2-caption">From</span>
            <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="cms2-input" />
          </label>
          <label className="flex flex-col gap-1">
            <span className="cms2-caption">To</span>
            <input type="date" value={to} onChange={(event) => setTo(event.target.value)} className="cms2-input" />
          </label>
          <button type="button" className="cms2-btn cms2-btn-outline cms2-btn-sm" onClick={() => { setFrom(""); setTo(""); }}>
            Clear filters
          </button>
          <span className="cms2-caption ml-auto">Max 5,000 rows per export. Admin access required.</span>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {DATASETS.map((dataset) => (
          <div key={dataset.id} className="cms2-card flex flex-col gap-3 p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--cms2-primary-soft,#e8eef8)] text-[var(--cms2-primary,#163c80)]">
                {datasetIcon(dataset.icon)}
              </div>
              <div className="min-w-0">
                <h2 className="cms2-h3">{dataset.label}</h2>
                <p className="cms2-caption">{dataset.description}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                className="cms2-btn cms2-btn-outline cms2-btn-sm"
                onClick={() => void exportDataset(dataset.id, "csv")}
                disabled={busy !== null || !token}
              >
                {busy === dataset.id ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <FileSpreadsheet size={14} aria-hidden="true" />}
                CSV
              </button>
              <button
                type="button"
                className="cms2-btn cms2-btn-outline cms2-btn-sm"
                onClick={() => void exportDataset(dataset.id, "json")}
                disabled={busy !== null || !token}
              >
                {busy === dataset.id ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <FileJson size={14} aria-hidden="true" />}
                JSON
              </button>
            </div>
          </div>
        ))}
      </div>

      <p className="cms2-caption px-1">
        Exports are generated server-side from D1 and streamed as a file download. Advertising exports remain in the Advertising Management suite and are not duplicated here.
      </p>
    </section>
  );
}

export default ReportsExportsModule;