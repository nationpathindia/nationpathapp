import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { trackEvent } from "../utils/ga4";
import type {
  AdSlot,
  Article,
  AuthUser,
  Category,
  LiveEvent,
  MagazineIssue,
  NewsStory,
  Poll,
  SeoSettings,
  Subcategory,
  SupportedLanguage,
  TopicItem,
} from "../../shared/types";

export interface LocalizedArticleText {
  title: string;
  excerpt: string;
  content: string;
  shortBrief?: string;
  whyItMatters?: string;
  isTranslated: boolean;
  isMachineTranslated: boolean;
  verifiedEditorial: boolean;
  resolvedLang: SupportedLanguage;
}

export function getLocalizedArticleText(
  article: Article,
  lang: SupportedLanguage
): LocalizedArticleText {
  const primaryLang: SupportedLanguage = article.language || "en";
  const tr = article.translations?.[lang];
  if (lang !== primaryLang && tr && (tr.title || tr.content || tr.excerpt)) {
    return {
      title: tr.title || article.title,
      excerpt: tr.excerpt || article.excerpt,
      content: tr.content || article.content,
      shortBrief: tr.shortBrief ?? article.shortBrief,
      whyItMatters: tr.whyItMatters ?? article.whyItMatters,
      isTranslated: true,
      isMachineTranslated: Boolean(tr.isMachineTranslated),
      verifiedEditorial: Boolean(tr.verifiedEditorial),
      resolvedLang: lang,
    };
  }
  return {
    title: article.title,
    excerpt: article.excerpt,
    content: article.content,
    shortBrief: article.shortBrief,
    whyItMatters: article.whyItMatters,
    isTranslated: false,
    isMachineTranslated: false,
    verifiedEditorial: true,
    resolvedLang: primaryLang,
  };
}

export interface CookiePreferences {
  essential: boolean;
  analytics: boolean;
  advertising: boolean;
  saved: boolean;
}

interface BootstrapData {
  categories: Category[];
  subcategories: Subcategory[];
  categoryCounts?: Record<string, number>;
  subcategoryCounts?: Record<string, number>;
  articles: Article[];
  totalApprovedCount?: number;
  breakingTicker: Article[];
  mostRead: Article[];
  editorials: Article[];
  liveEvents: LiveEvent[];
  activePoll: Poll | null;
  pollArchive: Poll[];
  ads: AdSlot[];
  stories: NewsStory[];
  topics?: TopicItem[];
  magazines?: MagazineIssue[];
  seoSettings?: SeoSettings;
}

interface AppContextValue {
  route: string;
  navigate: (path: string) => void;
  user: AuthUser | null;
  token: string | null;
  adminClaimed: boolean;
  setAuth: (user: AuthUser | null, token: string | null) => void;
  logout: () => void;
  refreshMe: () => Promise<void>;
  data: BootstrapData | null;
  loading: boolean;
  refreshData: () => Promise<void>;
  activeStoryIndex: number | null;
  openStory: (index: number) => void;
  closeStory: () => void;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  upgradeModalOpen: boolean;
  setUpgradeModalOpen: (open: boolean) => void;
  toast: string | null;
  showToast: (msg: string) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  pinnedConstituencies: string[];
  togglePinConstituency: (code: string) => void;
  cookiePrefs: CookiePreferences;
  saveCookiePrefs: (prefs: CookiePreferences) => void;
  cookieModalOpen: boolean;
  setCookieModalOpen: (open: boolean) => void;
  preferredLang: SupportedLanguage;
  setPreferredLang: (lang: SupportedLanguage) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<string>(
    () => (window.location.pathname || "/") + window.location.search
  );
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setTokenState] = useState<string | null>(() => {
    try { return localStorage.getItem("np_token"); } catch { return null; }
  });
  const [adminClaimed, setAdminClaimed] = useState<boolean>(false);
  const [data, setData] = useState<BootstrapData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeStoryIndex, setActiveStoryIndex] = useState<number | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [pinnedConstituencies, setPinnedConstituencies] = useState<string[]>(["UP-77", "UP-36"]);
  const [cookieModalOpen, setCookieModalOpen] = useState<boolean>(false);
  const [preferredLang, setPreferredLangState] = useState<SupportedLanguage>(() => {
    try {
      const urlLang = new URLSearchParams(window.location.search).get("lang");
      if (urlLang && ["ne", "en", "hi", "bho", "new", "mai"].includes(urlLang)) {
        return urlLang as SupportedLanguage;
      }
      const saved = localStorage.getItem("np_lang");
      if (saved && ["ne", "en", "hi", "bho", "new", "mai"].includes(saved)) {
        return saved as SupportedLanguage;
      }
    } catch {
      // ignore storage errors
    }
    return "en";
  });

  const setPreferredLang = useCallback((lang: SupportedLanguage) => {
    setPreferredLangState(lang);
    try {
      localStorage.setItem("np_lang", lang);
    } catch {
      // ignore storage errors
    }
  }, []);
  const [cookiePrefs, setCookiePrefs] = useState<CookiePreferences>(() => {
    try {
      const raw = localStorage.getItem("np_cookie_prefs");
      if (raw) return JSON.parse(raw) as CookiePreferences;
    } catch {
      // ignore storage errors
    }
    return { essential: true, analytics: true, advertising: true, saved: false };
  });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 4200);
  }, []);

  const saveCookiePrefs = useCallback(
    (prefs: CookiePreferences) => {
      const next = { ...prefs, essential: true, saved: true };
      setCookiePrefs(next);
      setCookieModalOpen(false);
      try {
        localStorage.setItem("np_cookie_prefs", JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      showToast("Cookie preferences updated.");
    },
    [showToast]
  );

  const navigate = useCallback((path: string) => {
    const currentFull = (window.location.pathname || "/") + window.location.search;
    if (currentFull !== path) {
      window.history.pushState({}, "", path);
    }
    setRoute(path);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  useEffect(() => {
    const onPop = () => setRoute((window.location.pathname || "/") + window.location.search);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const refreshData = useCallback(async () => {
    try {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch("/api/news/bootstrap", { headers });
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  const refreshMe = useCallback(async () => {
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch("/api/auth/me", { headers });
    if (res.ok) {
      const json = await res.json();
      setUser(json.user || null);
      setAdminClaimed(Boolean(json.adminClaimed));
    }
  }, [token]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const setToken = useCallback((t: string | null) => {
    setTokenState(t);
    try {
      if (t) localStorage.setItem("np_token", t);
      else localStorage.removeItem("np_token");
    } catch {}
  }, []);

  const setAuth = useCallback((u: AuthUser | null, t: string | null) => {
    setUser(u);
    setToken(t);
  }, []);

  const logout = useCallback(() => {
    trackEvent("logout", { method: "email" });
    setUser(null);
    setToken(null);
    try { localStorage.removeItem("np_token"); } catch {}
    navigate("/");
  }, [navigate]);

  const togglePinConstituency = useCallback((code: string) => {
    setPinnedConstituencies((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  }, []);

  return (
    <AppContext.Provider
      value={{
        route,
        navigate,
        user,
        token,
        adminClaimed,
        setAuth,
        logout,
        refreshMe,
        data,
        loading,
        refreshData,
        activeStoryIndex,
        openStory: (idx) => setActiveStoryIndex(idx),
        closeStory: () => setActiveStoryIndex(null),
        authModalOpen,
        setAuthModalOpen,
        upgradeModalOpen,
        setUpgradeModalOpen,
        toast,
        showToast,
        searchQuery,
        setSearchQuery,
        pinnedConstituencies,
        togglePinConstituency,
        cookiePrefs,
        saveCookiePrefs,
        cookieModalOpen,
        setCookieModalOpen,
        preferredLang,
        setPreferredLang,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
