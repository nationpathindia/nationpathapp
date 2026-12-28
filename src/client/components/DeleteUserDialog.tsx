import React, { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { useApp } from "../context/AppContext";

export interface DeleteUserTarget {
  id: string;
  name: string;
  email: string;
  role: string;
}

/**
 * Permanent user deletion confirmation (Superadmin-only).
 * The server enforces authorization and safeguards regardless of this UI;
 * the dialog exists to make the irreversible action deliberate: the
 * operator must re-type the target's exact email before confirming.
 */
export function DeleteUserDialog({
  target,
  onClose,
  onDeleted,
}: {
  target: DeleteUserTarget | null;
  onClose: () => void;
  onDeleted: () => void | Promise<void>;
}) {
  const { token, user } = useApp();
  const [confirmText, setConfirmText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setConfirmText("");
    setBusy(false);
    setError(null);
  }, [target?.id]);

  if (!target) return null;
  // Belt-and-braces: the action is only ever rendered for Superadmins,
  // and the API re-checks the role on the server for every request.
  if (user?.role !== "superadmin") return null;

  const matches = confirmText.trim().toLowerCase() === target.email.trim().toLowerCase();

  const handleConfirm = async () => {
    if (!matches || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(target.id)}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ confirmEmail: confirmText.trim() }),
      });
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Deletion failed. The user was not deleted.");
        setBusy(false);
        return;
      }
      onClose();
      await onDeleted();
    } catch {
      setError("Deletion failed: network error. The user was not deleted — please retry.");
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-red-50 text-red-600">
            <Trash2 size={18} />
          </span>
          <h3 className="text-lg font-bold text-slate-900">Delete user permanently?</h3>
        </div>

        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm space-y-1">
          <p><span className="font-semibold">Name:</span> {target.name}</p>
          <p><span className="font-semibold">Email:</span> {target.email}</p>
          <p><span className="font-semibold">Role:</span> {target.role}</p>
        </div>

        <p className="text-sm text-slate-600">
          This permanently deletes the account. It cannot be undone. The user will be
          signed out everywhere. Published articles stay online without author linkage,
          and audit history is preserved under an anonymized reference.
        </p>

        <label className="block text-sm font-semibold text-slate-700">
          Type the user&apos;s email to confirm
          <input
            type="email"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder={target.email}
            autoFocus
            disabled={busy}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal focus:border-red-400 focus:outline-none"
            onKeyDown={(e) => { if (e.key === "Enter") void handleConfirm(); }}
          />
        </label>

        {error && <p className="text-sm font-medium text-red-700">{error}</p>}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={!matches || busy}
            className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-40"
          >
            <Trash2 size={14} />
            {busy ? "Deleting…" : "Delete user"}
          </button>
        </div>
      </div>
    </div>
  );
}
