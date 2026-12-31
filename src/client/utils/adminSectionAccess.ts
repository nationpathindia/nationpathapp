export type SectionAccessLevel = "admin" | "editor" | "staff";

/**
 * UI role gating for admin CMS sections.
 * Server enforcement remains authoritative; this map keeps the sidebar,
 * Quick Actions, and deep-link redirects consistent with the route permissions.
 */
const SECTION_ACCESS_LEVELS: Record<string, SectionAccessLevel> = {
  analytics: "admin",
  "news-performance": "editor",
  "audience-intelligence": "admin",
  "category-intelligence": "admin",
  "content-quality": "editor",
};

export function canAccessSection(role: string | undefined | null, sectionId: string): boolean {
  if (sectionId === "reporter") return role === "reporter";
  const level = SECTION_ACCESS_LEVELS[sectionId];
  if (!level) return true;
  if (level === "admin") return role === "superadmin" || role === "admin";
  return role === "superadmin" || role === "admin" || role === "editor";
}