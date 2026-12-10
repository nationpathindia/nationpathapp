import React, { useEffect, useRef, useState } from "react";
import { useApp } from "../context/AppContext";

export function ProfilePage() {
  const { user, token, refreshMe } = useApp();
  const [profile, setProfile] = useState<any>(null);
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [payments, setPayments] = useState<any[]>([]);
  const [paymentsLoading, setPaymentsLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const authHeaders = (): Record<string, string> => {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (token) h.Authorization = `Bearer ${token}`;
    return h;
  };

  useEffect(() => {
    (async () => {
      const res = await fetch("/api/profile", { headers: authHeaders() });
      if (res.ok) {
        const j = await res.json();
        setProfile(j.user);
        setName(j.user?.name || "");
        setMobile(j.user?.mobile || "");
      }
    })();
    (async () => {
      setPaymentsLoading(true);
      try {
        const res = await fetch("/api/user/payments", { headers: authHeaders() });
        if (res.ok) {
          const j = await res.json();
          setPayments(j.payments || []);
        }
      } finally {
        setPaymentsLoading(false);
      }
    })();
  }, [token]);

  const onFile = (f: File | null) => {
    if (!f) { setFile(null); setPreview(null); return; }
    if (!f.type.startsWith("image/")) { setErr("Please select an image file."); return; }
    if (f.size > 2 * 1024 * 1024) { setErr("Image must be under 2MB."); return; }
    setErr(null);
    setFile(f);
    const r = new FileReader();
    r.onload = () => setPreview(String(r.result));
    r.readAsDataURL(f);
  };

  const saveProfile = async () => {
    setSaving(true); setErr(null); setMsg(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: authHeaders(),
        body: JSON.stringify({ name, mobile }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Save failed");
      setProfile(j.user);
      setMsg("Profile updated");
      await refreshMe();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setSaving(false);
    }
  };

  const uploadAvatar = async () => {
    if (!file || !preview) return;
    setUploading(true); setErr(null); setMsg(null);
    try {
      const res = await fetch("/api/profile/avatar", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ avatar: preview }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Upload failed");
      setProfile(j.user);
      setFile(null); setPreview(null);
      setMsg("Avatar saved");
      await refreshMe();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setUploading(false);
    }
  };

  const removeAvatar = async () => {
    setUploading(true); setErr(null); setMsg(null);
    try {
      const res = await fetch("/api/profile/avatar", { method: "DELETE", headers: authHeaders() });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Remove failed");
      setProfile(j.user);
      setMsg("Avatar removed");
      await refreshMe();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setUploading(false);
    }
  };

  const avatarSrc = (preview || profile?.avatar) as string | undefined;

  return (
    <main className="news-container py-10 max-w-3xl mx-auto space-y-6">
      <h1 className="news-display">My Profile</h1>
      <div className="flex items-center gap-4">
        <div className="w-24 h-24 rounded-full bg-[#FAF7F1] border border-[#E7DFD2] overflow-hidden flex items-center justify-center cursor-pointer" onClick={() => fileInputRef.current?.click()}>
          {avatarSrc ? <img src={avatarSrc} alt="avatar" className="w-full h-full object-cover" /> : <span className="text-2xl font-bold text-[#163C80]">{(profile?.name || "U").charAt(0)}</span>}
        </div>
        <div className="space-y-2">
          <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0] || null)} />
          <button type="button" onClick={() => fileInputRef.current?.click()} className="px-4 py-2 rounded border text-sm font-semibold">Change Photo</button>
          {preview && <button type="button" onClick={uploadAvatar} disabled={uploading} className="px-4 py-2 rounded bg-[#163C80] text-white text-sm font-semibold disabled:opacity-50">{uploading ? "Saving..." : "Save avatar"}</button>}
          {profile?.avatar && <button type="button" onClick={removeAvatar} disabled={uploading} className="px-4 py-2 rounded border text-sm font-semibold disabled:opacity-50">Remove avatar</button>}
        </div>
      </div>
      {msg && <p className="text-sm text-green-700">{msg}</p>}
      {err && <p className="text-sm text-red-700">{err}</p>}
      <div className="space-y-3">
        <label className="block text-sm font-semibold">Display name
          <input className="mt-1 w-full border rounded px-3 py-2" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block text-sm font-semibold">Mobile
          <input className="mt-1 w-full border rounded px-3 py-2" value={mobile} onChange={(e) => setMobile(e.target.value)} />
        </label>
        <label className="block text-sm font-semibold">Email (read-only)
          <input className="mt-1 w-full border rounded px-3 py-2 bg-gray-100" value={profile?.email || ""} readOnly />
        </label>
        <label className="block text-sm font-semibold">Role (read-only)
          <input className="mt-1 w-full border rounded px-3 py-2 bg-gray-100" value={profile?.role || ""} readOnly />
        </label>
      </div>
      <div className="border rounded p-4 space-y-2">
        <p className="font-semibold">Subscription</p>
        <p>Tier: {profile?.subscriptionTier || "free"}</p>
        <p>Status: {profile?.subscriptionTier && profile.subscriptionTier !== "free" ? "Premium" : "Free"}</p>
        <p>Expires: {profile?.subscriptionExpiresAt || "N/A"}</p>
        {(!profile?.subscriptionTier || profile.subscriptionTier === "free") && (
          <button type="button" onClick={() => { window.location.href = "/pricing"; }} className="px-4 py-2 rounded bg-[#163C80] text-white text-sm">Upgrade to Premium</button>
        )}
      </div>
      <div className="border rounded p-4 space-y-2">
        <p className="font-semibold">Payments</p>
        {paymentsLoading && <p className="text-sm">Loading...</p>}
        {!paymentsLoading && payments.length === 0 && <p className="text-sm text-[#5f6368]">No payment records.</p>}
        {payments.map((p: any, i: number) => (
          <div key={i} className="border rounded p-2 text-sm">
            <p>{p.planCode || p.id}</p>
            <p>{p.startsAt || p.createdAt}</p>
            <p>₹{p.amountInr}</p>
            <p>{p.status || "recorded"}</p>
          </div>
        ))}
      </div>
      <div className="border rounded p-4 space-y-2">
        <p className="font-semibold">Preferences</p>
        <p className="text-sm text-[#5f6368]">Manage reading preferences and notifications in the Reader Dashboard.</p>
        <button type="button" onClick={() => { window.location.href = "/dashboard"; }} className="px-4 py-2 rounded border text-sm">Open Dashboard Preferences</button>
      </div>
      <div className="flex gap-3">
        <button type="button" onClick={saveProfile} disabled={saving} className="px-5 py-2.5 rounded-lg bg-[#163C80] text-white text-sm font-semibold disabled:opacity-50">{saving ? "Saving..." : "Save changes"}</button>
        <button type="button" onClick={() => { setName(profile?.name || ""); setMobile(profile?.mobile || ""); }} className="px-5 py-2.5 rounded-lg border text-sm font-semibold">Cancel</button>
      </div>
    </main>
  );
}
