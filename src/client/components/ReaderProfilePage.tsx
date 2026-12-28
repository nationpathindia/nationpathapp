import React, { Suspense, lazy } from "react";
import { useApp } from "../context/AppContext";
import { ProfilePage } from "./ProfilePage";

const AdminCmsPage = lazy(() =>
  import("./AdminCmsPage").then((m) => ({ default: m.AdminCmsPage }))
);

export function ReaderProfilePage() {
  const { user } = useApp();
  const isAdmin = !!user?.role && ["superadmin", "admin", "editor", "reporter"].includes(user.role);
  if (isAdmin) return (
    <Suspense
      fallback={
        <main className="news-container py-20 text-center" aria-busy="true">
          <p className="text-sm text-[#5f6368] animate-pulse">Loading admin desk…</p>
        </main>
      }
    >
      <AdminCmsPage view="profile" />
    </Suspense>
  );
  return (
    <div className="min-h-screen bg-[#FAF7F1]">
      <ProfilePage />
    </div>
  );
}
