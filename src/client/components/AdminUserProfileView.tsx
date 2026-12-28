import React, { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { useApp } from "../context/AppContext";
import { DeleteUserDialog } from "./DeleteUserDialog";

export function AdminUserProfileView({ userId }: { userId: string }) {
  const { token, navigate, user: currentUser } = useApp();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [cpw, setCpw] = useState("");
  const [npw, setNpw] = useState("");
  const [cpw2, setCpw2] = useState("");
  const [pwSaving, setPwSaving] = useState(false);
  const [pwErr, setPwErr] = useState<string | null>(null);
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const headers = (): Record<string, string> => {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (token) h.Authorization = `Bearer ${token}`;
    return h;
  };

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/users/${userId}/profile`, { headers: headers() });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Failed");
      setData(j);
      setName(j.user?.name || "");
      setMobile(j.user?.mobile || "");
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [userId, token]);

  const save = async () => {
    setSaving(true); setErr(null); setMsg(null);
    try {
      const res = await fetch(`/api/admin/users/${userId}/profile`, { method: "PATCH", headers: headers(), body: JSON.stringify({ name, mobile }) });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Save failed");
      setData((d: any) => ({ ...d, user: j.user }));
      setMsg("Profile updated");
      await load();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async () => {
    setPwErr(null); setPwMsg(null);
    if (!npw || npw.length < 8) { setPwErr("New password must be at least 8 characters."); return; }
    if (!/[A-Z]/.test(npw)) { setPwErr("New password must contain at least one uppercase letter."); return; }
    if (!/[a-z]/.test(npw)) { setPwErr("New password must contain at least one lowercase letter."); return; }
    if (!/[0-9]/.test(npw)) { setPwErr("New password must contain at least one digit."); return; }
    if (!/[^A-Za-z0-9]/.test(npw)) { setPwErr("New password must contain at least one special character."); return; }
    if (npw !== cpw2) { setPwErr("Passwords do not match."); return; }
    setPwSaving(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ currentPassword: cpw, newPassword: npw }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Password change failed");
      setPwMsg("Password changed successfully.");
      setCpw(""); setNpw(""); setCpw2("");
    } catch (e: any) {
      setPwErr(e.message);
    } finally {
      setPwSaving(false);
    }
  };

  return (
    <main className="news-container py-10 max-w-4xl mx-auto space-y-6">
      <button type="button" onClick={() => navigate("/admin")} className="text-sm font-semibold text-[#163C80]">← Back to Admin</button>
      <h1 className="news-display">User Profile</h1>
      {loading && <p>Loading...</p>}
      {err && <p className="text-red-700">{err}</p>}
      {msg && <p className="text-green-700 text-sm">{msg}</p>}
      {data?.user && (
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-full bg-[#FAF7F1] border overflow-hidden flex items-center justify-center">
              {data.user.avatar ? <img src={data.user.avatar} alt="" className="w-full h-full object-cover" /> : <span className="text-xl font-bold text-[#163C80]">{data.user.name?.charAt(0)}</span>}
            </div>
            <div>
              <p className="font-bold text-lg">{data.user.name}</p>
              <p className="text-sm text-[#5f6368]">{data.user.email}</p>
              <p className="text-sm">Role: {data.user.role}</p>
            </div>
          </div>
          <div className="border rounded p-4 space-y-3">
            <label className="block text-sm font-semibold">Display name
              <input className="mt-1 w-full border rounded px-3 py-2" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="block text-sm font-semibold">Mobile
              <input className="mt-1 w-full border rounded px-3 py-2" value={mobile} onChange={(e) => setMobile(e.target.value)} />
            </label>
            <p><span className="font-semibold">ID:</span> {data.user.id}</p>
            <p><span className="font-semibold">Email:</span> {data.user.email}</p>
            <p><span className="font-semibold">Created:</span> {data.user.createdAt || "-"}</p>
            <div className="flex gap-3">
              <button type="button" onClick={save} disabled={saving} className="px-5 py-2.5 rounded-lg bg-[#163C80] text-white text-sm font-semibold disabled:opacity-50">{saving ? "Saving..." : "Save changes"}</button>
              <button type="button" onClick={() => { setName(data.user.name || ""); setMobile(data.user.mobile || ""); }} className="px-5 py-2.5 rounded-lg border text-sm font-semibold">Cancel</button>
              {currentUser?.role === "superadmin" && data.user.id !== currentUser.id && (
                <button
                  type="button"
                  onClick={() => setDeleteOpen(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-red-600 text-white text-sm font-semibold hover:bg-red-700"
                >
                  <Trash2 size={14} /> Delete user
                </button>
              )}
            </div>
          </div>
          <div className="border rounded p-4 space-y-3 mt-6">
            <h2 className="text-lg font-bold">Change Password</h2>
            {pwErr && <p className="text-red-700 text-sm">{pwErr}</p>}
            {pwMsg && <p className="text-green-700 text-sm">{pwMsg}</p>}
            <label className="block text-sm font-semibold">Current Password
              <input type="password" autoComplete="current-password" className="mt-1 w-full border rounded px-3 py-2" value={cpw} onChange={(e) => setCpw(e.target.value)} />
            </label>
            <label className="block text-sm font-semibold">New Password
              <input type="password" autoComplete="new-password" className="mt-1 w-full border rounded px-3 py-2" value={npw} onChange={(e) => setNpw(e.target.value)} />
            </label>
            <label className="block text-sm font-semibold">Confirm New Password
              <input type="password" autoComplete="new-password" className="mt-1 w-full border rounded px-3 py-2" value={cpw2} onChange={(e) => setCpw2(e.target.value)} />
            </label>
            <button type="button" onClick={changePassword} disabled={pwSaving} className="px-5 py-2.5 rounded-lg bg-[#163C80] text-white text-sm font-semibold disabled:opacity-50">{pwSaving ? "Changing..." : "Change Password"}</button>
          </div>
          <h2 className="text-lg font-bold">Activity History</h2>
          {data.activities?.length ? (
            <ul className="space-y-2">
              {data.activities.map((a: any, i: number) => (
                <li key={i} className="border rounded p-3">
                  <p className="font-semibold">{a.action}</p>
                  <p className="text-sm text-[#5f6368]">{a.summary}</p>
                  <p className="text-xs text-[#999]">{a.createdAt}</p>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-[#5f6368]">No activity.</p>}
        </div>
      )}
      <DeleteUserDialog
        target={deleteOpen && data?.user ? { id: data.user.id, name: data.user.name, email: data.user.email, role: data.user.role } : null}
        onClose={() => setDeleteOpen(false)}
        onDeleted={() => { setDeleteOpen(false); navigate("/admin"); }}
      />
    </main>
  );
}
