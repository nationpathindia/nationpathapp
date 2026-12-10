import React from "react";
import { useApp } from "../context/AppContext";
import { AdminCmsPage } from "./AdminCmsPage";
import { ProfilePage } from "./ProfilePage";

export function ReaderProfilePage() {
  const { user } = useApp();
  const isAdmin = !!user?.role && ["superadmin", "admin", "editor", "reporter"].includes(user.role);
  if (isAdmin) return <AdminCmsPage view="profile" />;
  return (
    <div className="min-h-screen bg-[#FAF7F1]">
      <ProfilePage />
    </div>
  );
}