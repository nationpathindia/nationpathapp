import React, { useState } from "react";
import {
  ArrowLeft,
  Compass,
  Facebook,
  Instagram,
  Linkedin,
  Menu,
  Moon,
  Rocket,
  Rss,
  Sparkles,
  Sun,
  Twitter,
  X,
  Youtube,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { PWAInstallButton } from "./PwaAndConsent";

const PORTAL_SOCIAL_LINKS = [
  { id: "youtube", label: "YouTube", href: "https://www.youtube.com/@NationPathIndia", icon: Youtube },
  {
    id: "facebook",
    label: "Facebook",
    href: "https://www.facebook.com/profile.php?id=61587529251948",
    icon: Facebook,
  },
  {
    id: "instagram",
    label: "Instagram",
    href: "https://www.instagram.com/nationpathindia/",
    icon: Instagram,
  },
  { id: "x", label: "X", href: "https://x.com/nationpathindia", icon: Twitter },
  {
    id: "linkedin",
    label: "LinkedIn",
    href: "https://www.linkedin.com/company/nationpathindia",
    icon: Linkedin,
  },
];

export function AstroHeader() {
  const { route, navigate, user, setAuthModalOpen } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const clean = route.split("?")[0].replace(/\/+$/, "") || "/";

  const astroNav = [
    { label: "Janam Kundli", path: "/astro/kundli", match: ["/astrology", "/astro", "/astro/kundli"] },
    { label: "Panchang", path: "/astro/panchang", match: ["/astro/panchang"] },
    { label: "Matchmaking", path: "/astro/matching", match: ["/astro/matching"] },
    { label: "Rashifal", path: "/astro/horoscope", match: ["/astro/horoscope"] },
    { label: "12 Zodiacs", path: "/astro/zodiac", match: ["/astro/zodiac"] },
  ];

  return (
    <header className="sticky top-0 z-40 border-b-2 border-[#D4AF37]/35 bg-[#FFF9E8]/95 text-[#3B2600] backdrop-blur-md shadow-xs">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Brand Wordmark */}
        <button
          type="button"
          onClick={() => navigate("/astro")}
          className="flex items-center gap-3 whitespace-nowrap shrink-0 text-left group"
        >
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#B8860B] to-[#D4AF37] text-white flex items-center justify-center shadow-sm">
            <Sun size={18} />
          </div>
          <div>
            <span className="font-[var(--font-heading)] text-xl font-bold tracking-tight block leading-none text-[#3B2600]">
              NationPath Astro
            </span>
            <span className="hidden lg:block text-[10px] uppercase tracking-[0.2em] text-[#8B5E00] font-semibold mt-1">
              Lahiri Sidereal · D1–D60 · Panchang
            </span>
          </div>
        </button>

        {/* Astro Navigation */}
        <nav className="hidden md:flex items-center gap-5 lg:gap-7 text-sm font-semibold">
          {astroNav.map((item) => {
            const active =
              item.match.includes(clean) ||
              (item.path === "/astro/zodiac" && clean.startsWith("/astro/zodiac"));
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => navigate(item.path)}
                className={`whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors ${
                  active
                    ? "border-[#B8860B] text-[#8B5E00]"
                    : "border-transparent text-[#5C3D0E] hover:text-[#3B2600]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Utility Actions (Zero social icons in header) */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D4AF37]/40 bg-white/80 text-xs font-semibold text-[#5C3D0E] hover:border-[#B8860B] hover:text-[#3B2600] whitespace-nowrap transition min-h-[38px]"
          >
            <ArrowLeft size={13} />
            <span>News Home</span>
          </button>

          <div className="hidden lg:block">
            <PWAInstallButton compact variant="astro" />
          </div>

          {user ? (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="px-3.5 py-2 rounded-lg bg-gradient-to-r from-[#B8860B] to-[#D4AF37] text-white text-xs font-bold whitespace-nowrap shrink-0 shadow-xs min-h-[38px]"
            >
              {user.isPro ? `${user.name.split(" ")[0]} · Astro Pro` : `${user.name.split(" ")[0]} · Account`}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="px-4 py-2 rounded-lg bg-[#3B2600] text-[#FFF9E8] text-xs font-semibold hover:bg-[#5C3D0E] whitespace-nowrap shrink-0 min-h-[38px]"
            >
              Sign In
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle Astro Menu"
            className="md:hidden p-2 rounded-lg border border-[#D4AF37]/40 text-[#3B2600] min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-[#D4AF37]/30 bg-[#FFFDF7] px-4 py-4 space-y-2">
          {astroNav.map((item) => (
            <button
              key={item.path}
              type="button"
              onClick={() => {
                navigate(item.path);
                setMobileOpen(false);
              }}
              className="block w-full text-left py-2.5 text-sm font-semibold text-[#3B2600] border-b border-[#D4AF37]/15"
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              navigate("/");
              setMobileOpen(false);
            }}
            className="inline-flex items-center gap-1.5 pt-2 text-xs font-bold text-[#8B5E00]"
          >
            <ArrowLeft size={14} /> Back to NationPath News
          </button>
        </div>
      )}
    </header>
  );
}

export function AstroFooter() {
  const { navigate, setCookieModalOpen } = useApp();

  return (
    <footer className="bg-[#231600] text-[#FFF9E8] border-t-4 border-[#D4AF37] mt-12">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-12 gap-8">
        <div className="md:col-span-5 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#B8860B] to-[#E7C978] text-[#231600] flex items-center justify-center">
              <Moon size={18} />
            </div>
            <div>
              <h2 className="font-[var(--font-heading)] text-2xl font-bold text-[#FFF9E8]">
                NationPath Astro
              </h2>
              <p className="text-[11px] uppercase tracking-[0.2em] text-[#E7C978]">
                Lahiri Chitrapaksha · Vedic Jyotish Engine
              </p>
            </div>
          </div>
          <p className="text-sm text-[#EADFC3]/80 leading-relaxed max-w-md">
            Precision Sidereal Janam Kundli across North, South &amp; East Indian charts, 3-level Vimshottari Mahadasha, Daily Drik Panchang, 36-point Gun Milan, and 12 Rashi Rashifal.
          </p>
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <PWAInstallButton variant="astro" />
            <div className="flex flex-wrap items-center gap-2">
              {PORTAL_SOCIAL_LINKS.map((s) => {
                const Icon = s.icon;
                return (
                  <a
                    key={s.id}
                    href={s.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={s.label}
                    className="w-9 h-9 rounded-full border border-white/15 flex items-center justify-center text-[#EADFC3]/80 hover:text-[#E7C978] hover:border-[#D4AF37] transition"
                  >
                    <Icon size={15} />
                  </a>
                );
              })}
              <a
                href="/rss.xml"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="RSS Feed"
                className="w-9 h-9 rounded-full border border-white/15 flex items-center justify-center text-[#EADFC3]/80 hover:text-[#E7C978] hover:border-[#D4AF37] transition"
              >
                <Rss size={15} />
              </a>
            </div>
          </div>
        </div>

        <div className="md:col-span-4 space-y-2.5 text-sm">
          <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-[#E7C978] mb-3">
            Vedic Calculators &amp; Desks
          </h3>
          {[
            { label: "Janam Kundli & D1–D60 Vargas", path: "/astro/kundli" },
            { label: "Daily Drik Panchang & Muhurat", path: "/astro/panchang" },
            { label: "36-Point Kundali Matchmaking", path: "/astro/matching" },
            { label: "Daily, Weekly & Monthly Rashifal", path: "/astro/horoscope" },
            { label: "12 Vedic Zodiac Signs", path: "/astro/zodiac" },
          ].map((item) => (
            <button
              key={item.path}
              type="button"
              onClick={() => navigate(item.path)}
              className="block text-left text-[#EADFC3]/80 hover:text-white transition py-0.5"
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="md:col-span-3 space-y-2.5 text-sm">
          <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-[#E7C978] mb-3">
            NationPath Ecosystem
          </h3>
          {[
            { label: "NationPath News", path: "/" },
            { label: "Election Hub", path: "/elections" },
            { label: "Kids Zone", path: "/kids" },
            { label: "Astro Pro Membership", path: "/pricing" },
            { label: "Advertise with Us", path: "/advertiser" },
            { label: "Astrology Disclaimer", path: "/disclaimer" },
            { label: "Privacy Policy", path: "/privacy-policy" },
          ].map((item) => (
            <button
              key={item.path}
              type="button"
              onClick={() => navigate(item.path)}
              className="block text-left text-[#EADFC3]/80 hover:text-white transition py-0.5"
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setCookieModalOpen(true)}
            className="block text-left text-[#EADFC3]/80 hover:text-white transition py-0.5"
          >
            Cookie Settings
          </button>
        </div>
      </div>

      <div className="border-t border-[#D4AF37]/20 py-4 px-4 text-center text-xs text-[#EADFC3]/75">
        <span className="inline-flex items-center gap-2">
          <Sparkles size={12} className="text-[#E7C978]" />
          © 2026 NationPath · Crafted by Titan Art Studio
        </span>
      </div>
    </footer>
  );
}

export function KidsHeader() {
  const { route, navigate } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);

  const kidsSubjects = [
    { label: "All Lessons", path: "/kids" },
    { label: "Space Lab", path: "/kids?subject=space_science" },
    { label: "Constitution", path: "/kids?subject=civics_constitution" },
    { label: "India Atlas", path: "/kids?subject=geography_atlas" },
    { label: "Vedic Maths", path: "/kids?subject=vedic_math" },
    { label: "Heritage", path: "/kids?subject=indian_history" },
  ];

  return (
    <header className="sticky top-0 z-40 border-b-2 border-blue-200 bg-white/95 text-[#172554] backdrop-blur-md shadow-xs">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => navigate("/kids")}
          className="flex items-center gap-3 whitespace-nowrap shrink-0 text-left"
        >
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#2563EB] to-[#0284C7] text-white flex items-center justify-center shadow-sm">
            <Rocket size={18} />
          </div>
          <div>
            <span className="font-[var(--font-heading)] text-xl font-bold tracking-tight block leading-none text-[#172554]">
              NationPath Kids
            </span>
            <span className="hidden lg:block text-[10px] uppercase tracking-[0.18em] text-[#2563EB] font-semibold mt-1">
              Safe Student Learning Lab · Ages 6–14
            </span>
          </div>
        </button>

        <nav className="hidden md:flex items-center gap-5 lg:gap-6 text-sm font-semibold">
          {kidsSubjects.map((item) => {
            const active = route === item.path || (item.path === "/kids" && route === "/kids");
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => navigate(item.path)}
                className={`whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors ${
                  active
                    ? "border-[#2563EB] text-[#2563EB]"
                    : "border-transparent text-[#334155] hover:text-[#2563EB]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 bg-[#F4F8FF] text-xs font-semibold text-[#172554] hover:border-[#2563EB] whitespace-nowrap transition min-h-[38px]"
          >
            <ArrowLeft size={13} />
            <span>News Home</span>
          </button>
          <div className="hidden lg:block">
            <PWAInstallButton compact variant="kids" />
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle Kids Menu"
            className="md:hidden p-2 rounded-lg border border-blue-200 text-[#172554] min-h-[40px] min-w-[40px] flex items-center justify-center"
          >
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-blue-100 bg-[#F4F8FF] px-4 py-4 space-y-2">
          {kidsSubjects.map((item) => (
            <button
              key={item.path}
              type="button"
              onClick={() => {
                navigate(item.path);
                setMobileOpen(false);
              }}
              className="block w-full text-left py-2.5 text-sm font-semibold text-[#172554] border-b border-blue-200/60"
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              navigate("/");
              setMobileOpen(false);
            }}
            className="inline-flex items-center gap-1.5 pt-2 text-xs font-bold text-[#2563EB]"
          >
            <ArrowLeft size={14} /> Back to NationPath News
          </button>
        </div>
      )}
    </header>
  );
}

export function KidsFooter() {
  const { navigate, setCookieModalOpen } = useApp();

  return (
    <footer className="bg-[#0F1E3D] text-white border-t-4 border-[#F59E0B] mt-12">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-12 gap-8">
        <div className="md:col-span-5 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#2563EB] to-[#38BDF8] text-white flex items-center justify-center">
              <Compass size={20} />
            </div>
            <div>
              <h2 className="font-[var(--font-heading)] text-2xl font-bold">NationPath Kids</h2>
              <p className="text-[11px] uppercase tracking-[0.18em] text-[#FBBF24]">
                100% Ad-Free · Bilingual Student Lab
              </p>
            </div>
          </div>
          <p className="text-sm text-blue-100/80 leading-relaxed max-w-md">
            Safe, distraction-free Indian space missions, Constitutional civics, river atlas, Vedic mental maths tricks, flip flashcards, and interactive quizzes for young explorers.
          </p>
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <PWAInstallButton variant="kids" />
            <div className="flex flex-wrap items-center gap-2">
              {PORTAL_SOCIAL_LINKS.map((s) => {
                const Icon = s.icon;
                return (
                  <a
                    key={s.id}
                    href={s.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={s.label}
                    className="w-9 h-9 rounded-full border border-white/15 flex items-center justify-center text-blue-100/80 hover:text-[#FBBF24] hover:border-[#FBBF24] transition"
                  >
                    <Icon size={15} />
                  </a>
                );
              })}
            </div>
          </div>
        </div>

        <div className="md:col-span-4 space-y-2.5 text-sm">
          <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-[#FBBF24] mb-3">
            Curiosity Desks
          </h3>
          {[
            { label: "ISRO Space & Green Science", path: "/kids?subject=space_science" },
            { label: "Our Constitution & Civics", path: "/kids?subject=civics_constitution" },
            { label: "Geography & Sacred Rivers", path: "/kids?subject=geography_atlas" },
            { label: "Vedic Maths Speed Tricks", path: "/kids?subject=vedic_math" },
            { label: "Harappa & Indian Heritage", path: "/kids?subject=indian_history" },
          ].map((item) => (
            <button
              key={item.path}
              type="button"
              onClick={() => navigate(item.path)}
              className="block text-left text-blue-100/80 hover:text-white transition py-0.5"
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="md:col-span-3 space-y-2.5 text-sm">
          <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-[#FBBF24] mb-3">
            Parent &amp; Portal Links
          </h3>
          {[
            { label: "NationPath News", path: "/" },
            { label: "Election Hub", path: "/elections" },
            { label: "Vedic Astrology", path: "/astro" },
            { label: "About Our Mission", path: "/about" },
            { label: "Privacy Policy", path: "/privacy-policy" },
            { label: "Contact Editorial Desk", path: "/contact" },
          ].map((item) => (
            <button
              key={item.path}
              type="button"
              onClick={() => navigate(item.path)}
              className="block text-left text-blue-100/80 hover:text-white transition py-0.5"
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setCookieModalOpen(true)}
            className="block text-left text-blue-100/80 hover:text-white transition py-0.5"
          >
            Cookie Settings
          </button>
        </div>
      </div>

      <div className="border-t border-white/10 py-4 px-4 text-center text-xs text-blue-100/75">
        <span className="inline-flex items-center gap-2">
          <Rocket size={12} className="text-[#FBBF24]" />
          © 2026 NationPath · Crafted by Titan Art Studio
        </span>
      </div>
    </footer>
  );
}
