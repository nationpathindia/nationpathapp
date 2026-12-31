import React, { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { useApp } from "../context/AppContext";
import { DeleteUserDialog } from "./DeleteUserDialog";
import { NpSkeleton } from "./NpSkeleton";
import { NpErrorState } from "./NpErrorState";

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
  const [author, setAuthor] = useState<any>(null);
  const [authorName, setAuthorName] = useState("");
  const [authorDesignation, setAuthorDesignation] = useState("");
  const [authorBio, setAuthorBio] = useState("");
  const [authorExpertise, setAuthorExpertise] = useState("");
  const [authorLocation, setAuthorLocation] = useState("");
  const [authorBeat, setAuthorBeat] = useState("");
  const [authorSocial, setAuthorSocial] = useState("{}");
  const [authorPublic, setAuthorPublic] = useState(false);
  const [authorSaving, setAuthorSaving] = useState(false);
  const [authorMsg, setAuthorMsg] = useState<string | null>(null);
  const [authorErr, setAuthorErr] = useState<string | null>(null);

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
      await loadAuthor();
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

  const parseSocialInput = (raw: string): Record<string, string> | null => {
    const trimmed = raw.trim();
    if (!trimmed) return {};
    try {
      const parsed = JSON.parse(trimmed);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
      const out: Record<string, string> = {};
      for (const [key, value] of Object.entries(parsed)) {
        if (typeof value !== "string") return null;
        out[key] = value;
      }
      return out;
    } catch {
      return null;
    }
  };

  const loadAuthor = async () => {
    setAuthorErr(null);
    try {
      const res = await fetch(`/api/admin/authors?user_id=${encodeURIComponent(userId)}`, { headers: headers() });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Failed to load author profile");
      const row = j.author || null;
      setAuthor(row);
      if (row) {
        setAuthorName(row.name || "");
        setAuthorDesignation(row.designation || "");
        setAuthorBio(row.bio || "");
        setAuthorExpertise(row.expertise || "");
        setAuthorLocation(row.location || "");
        setAuthorBeat(row.beat || "");
        setAuthorSocial(row.socialLinks ? JSON.stringify(row.socialLinks, null, 2) : "{}");
        setAuthorPublic(row.publicProfile === true);
      } else {
        setAuthorName(data?.user?.name || "");
        setAuthorDesignation("");
        setAuthorBio("");
        setAuthorExpertise("");
        setAuthorLocation("");
        setAuthorBeat("");
        setAuthorSocial("{}");
        setAuthorPublic(false);
      }
    } catch (e: any) {
      setAuthorErr(e.message);
      setAuthor(null);
    }
  };

  const saveAuthor = async () => {
    const social = parseSocialInput(authorSocial);
    if (!social) {
      setAuthorErr("Social links must be a JSON object of platform -> URL.");
      return;
    }
    setAuthorSaving(true);
    setAuthorErr(null);
    setAuthorMsg(null);
    try {
      const fields: any = {
        designation: authorDesignation,
        bio: authorBio,
        expertise: authorExpertise,
        location: authorLocation,
        beat: authorBeat,
        socialLinks: social,
        publicProfile: authorPublic,
      };
      const res = author
        ? await fetch(`/api/admin/authors/${author.id}`, { method: "PATCH", headers: headers(), body: JSON.stringify(fields) })
        : await fetch("/api/admin/authors", { method: "POST", headers: headers(), body: JSON.stringify({ userId, name: authorName, ...fields }) });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Save failed");
      setAuthor(j.author);
      setAuthorMsg(author ? "Author profile updated" : "Author profile created");
      await load();
    } catch (e: any) {
      setAuthorErr(e.message);
    } finally {
      setAuthorSaving(false);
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
      {loading && (
        <div className="cms2-card p-6 space-y-4">
          <NpSkeleton className="h-12" />
          <NpSkeleton className="h-8" style={{ width: "60%" }} />
          <NpSkeleton className="h-8" style={{ width: "40%" }} />
          <NpSkeleton className="h-48" />
        </div>
      )}
      {err && (
        <NpErrorState
          type="server_error"
          variant="inline"
          retryable
          onRetry={() => load()}
          onHome={() => setErr(null)}
          titleOverride="Unable to load profile"
          messageOverride={err || "The profile could not be loaded. Please try again."}
          retryLabel="Retry"
        />
      )}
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
            <div className="flex items-center justify-between gap-3">
              <p className="font-semibold">Author Profile</p>
              {author?.slug ? (
                author.publicProfile ? (
                  <a href={`/authors/${author.slug}`} className="text-xs font-semibold text-[#163C80] hover:underline">View public author profile</a>
                ) : (
                  <span className="text-xs text-[#5f6368]">Author profile (private)</span>
                )
              ) : null}
            </div>
            {authorMsg && <p className="text-sm text-green-700">{authorMsg}</p>}
            {authorErr && <p className="text-sm text-red-700">{authorErr}</p>}
            {!author && <p className="text-sm text-[#5f6368]">No author profile is linked to this user. Create one to manage their public profile.</p>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {!author && (
                <label className="block text-sm font-semibold">Author name
                  <input className="mt-1 w-full border rounded px-3 py-2" value={authorName} onChange={(e) => setAuthorName(e.target.value)} />
                </label>
              )}
              <label className="block text-sm font-semibold">Designation
                <input className="mt-1 w-full border rounded px-3 py-2" value={authorDesignation} onChange={(e) => setAuthorDesignation(e.target.value)} />
              </label>
              <label className="block text-sm font-semibold">Expertise
                <input className="mt-1 w-full border rounded px-3 py-2" value={authorExpertise} onChange={(e) => setAuthorExpertise(e.target.value)} placeholder="Comma or semicolon separated" />
              </label>
              <label className="block text-sm font-semibold">Location
                <input className="mt-1 w-full border rounded px-3 py-2" value={authorLocation} onChange={(e) => setAuthorLocation(e.target.value)} />
              </label>
              <label className="block text-sm font-semibold">Beat
                <input className="mt-1 w-full border rounded px-3 py-2" value={authorBeat} onChange={(e) => setAuthorBeat(e.target.value)} />
              </label>
              <label className="block text-sm font-semibold sm:col-span-2">Bio
                <textarea className="mt-1 w-full border rounded px-3 py-2" rows={3} value={authorBio} onChange={(e) => setAuthorBio(e.target.value)} />
              </label>
              <label className="block text-sm font-semibold sm:col-span-2">Social links (JSON)
                <textarea className="mt-1 w-full border rounded px-3 py-2 font-mono text-xs" rows={3} value={authorSocial} onChange={(e) => setAuthorSocial(e.target.value)} placeholder={'{"twitter":"@handle","website":"https://example.com"}'} />
              </label>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={authorPublic} onChange={(e) => setAuthorPublic(e.target.checked)} />
              Public author profile
            </label>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={saveAuthor} disabled={authorSaving} className="px-5 py-2.5 rounded-lg bg-[#163C80] text-white text-sm font-semibold disabled:opacity-50">
                {authorSaving ? "Saving..." : author ? "Save author profile" : "Create author profile"}
              </button>
              {author?.publicProfile && author?.slug && (
                <a href={`/authors/${author.slug}`} className="px-4 py-2.5 rounded-lg border text-sm font-semibold">View public profile</a>
              )}
            </div>
            {author && (
              <div className="border-t pt-3 text-xs text-[#5f6368] space-y-1">
                <p><span className="font-semibold">Name:</span> {author.name} · <span className="font-semibold">Slug:</span> {author.slug}</p>
                {author.expertise && <p><span className="font-semibold">Expertise:</span> {author.expertise}</p>}
                {author.location && <p><span className="font-semibold">Location:</span> {author.location}</p>}
                {author.socialLinks && Object.keys(author.socialLinks).length > 0 && (
                  <p><span className="font-semibold">Social:</span> {Object.entries(author.socialLinks).map(([k, v]) => `${k}: ${v}`).join(" · ")}</p>
                )}
              </div>
            )}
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
