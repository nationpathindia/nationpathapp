import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookmarkCheck,
  Calendar,
  ChevronRight,
  Compass,
  HeartHandshake,
  Lock,
  Moon,
  Printer,
  Sparkles,
  Star,
  Sun,
  Trash2,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { DynamicAdSlot } from "./AdSlotRenderer";
import { applySeoMetadata } from "../utils/seo";
import { Breadcrumbs } from "./Breadcrumbs";
import type {
  AstroCalculationResult,
  HoroscopeForecast,
  KundaliMatchResult,
  PanchangFullResult,
  SavedKundliRecord,
  VargaChartData,
  ZodiacProfileRecord,
} from "../../shared/types";

const CITY_PRESETS = [
  { name: "New Delhi, India", lat: 28.6139, lon: 77.209, tz: 5.5 },
  { name: "Mumbai, India", lat: 19.076, lon: 72.8777, tz: 5.5 },
  { name: "Bengaluru, India", lat: 12.9716, lon: 77.5946, tz: 5.5 },
  { name: "Varanasi, India", lat: 25.3176, lon: 82.9739, tz: 5.5 },
  { name: "Chennai, India", lat: 13.0827, lon: 80.2707, tz: 5.5 },
  { name: "Kolkata, India", lat: 22.5726, lon: 88.3639, tz: 5.5 },
  { name: "Jaipur, India", lat: 26.9124, lon: 75.7873, tz: 5.5 },
  { name: "Ahmedabad, India", lat: 23.0225, lon: 72.5714, tz: 5.5 },
  { name: "Hyderabad, India", lat: 17.385, lon: 78.4867, tz: 5.5 },
  { name: "Pune, India", lat: 18.5204, lon: 73.8567, tz: 5.5 },
];

const SIGN_SHORT = ["Ar", "Ta", "Ge", "Cn", "Le", "Vi", "Li", "Sc", "Sg", "Cp", "Aq", "Pi"];

const ZODIAC_SLUGS = [
  "aries",
  "taurus",
  "gemini",
  "cancer",
  "leo",
  "virgo",
  "libra",
  "scorpio",
  "sagittarius",
  "capricorn",
  "aquarius",
  "pisces",
] as const;

function NorthIndianChartSvg({ varga }: { varga: VargaChartData }) {
  const houseCoords: Record<number, { x: number; y: number }> = {
    1: { x: 200, y: 112 },
    2: { x: 100, y: 55 },
    3: { x: 52, y: 105 },
    4: { x: 112, y: 200 },
    5: { x: 52, y: 295 },
    6: { x: 100, y: 345 },
    7: { x: 200, y: 288 },
    8: { x: 300, y: 345 },
    9: { x: 348, y: 295 },
    10: { x: 288, y: 200 },
    11: { x: 348, y: 105 },
    12: { x: 300, y: 55 },
  };

  const getHouseSign = (house: number) => ((varga.ascendantSignIndex + house - 1) % 12) + 1;
  const getPlanetsInHouse = (house: number) =>
    varga.placements
      .filter((p) => p.house === house)
      .map((p) => `${p.short}${p.isRetrograde ? "*" : ""}`)
      .join(" ");

  return (
    <svg viewBox="0 0 400 400" className="w-full max-w-[380px] mx-auto">
      <rect x="4" y="4" width="392" height="392" rx="12" fill="#FFFDF7" stroke="#B8860B" strokeWidth="1.6" />
      <line x1="4" y1="4" x2="396" y2="396" stroke="#D4AF37" strokeOpacity="0.6" strokeWidth="1.2" />
      <line x1="396" y1="4" x2="4" y2="396" stroke="#D4AF37" strokeOpacity="0.6" strokeWidth="1.2" />
      <polygon points="200,4 396,200 200,396 4,200" fill="none" stroke="#B8860B" strokeOpacity="0.75" strokeWidth="1.4" />

      {Array.from({ length: 12 }, (_, idx) => idx + 1).map((house) => {
        const pos = houseCoords[house];
        const signNum = getHouseSign(house);
        const text = getPlanetsInHouse(house);
        return (
          <g key={house}>
            <text
              x={pos.x}
              y={pos.y - 12}
              textAnchor="middle"
              fill="#8B5E00"
              fontSize="11"
              fontWeight="600"
              fontFamily="JetBrains Mono, monospace"
            >
              {signNum}
            </text>
            {house === 1 && (
              <text
                x={pos.x}
                y={pos.y + 4}
                textAnchor="middle"
                fill="#B45309"
                fontSize="11"
                fontWeight="700"
              >
                As
              </text>
            )}
            <text
              x={pos.x}
              y={pos.y + (house === 1 ? 20 : 8)}
              textAnchor="middle"
              fill="#3B2600"
              fontSize="12"
              fontWeight="700"
            >
              {text}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function SouthIndianChartSvg({ varga }: { varga: VargaChartData }) {
  const cells: Array<[number, number, number]> = [
    [11, 0, 0], [0, 1, 0], [1, 2, 0], [2, 3, 0],
    [10, 0, 1], [3, 3, 1],
    [9, 0, 2], [4, 3, 2],
    [8, 0, 3], [7, 1, 3], [6, 2, 3], [5, 3, 3],
  ];

  return (
    <svg viewBox="0 0 400 400" className="w-full max-w-[380px] mx-auto">
      <rect x="4" y="4" width="392" height="392" rx="12" fill="#FFFDF7" stroke="#B8860B" strokeWidth="1.6" />
      <rect x="102" y="102" width="196" height="196" fill="#FFF9E8" stroke="#D4AF37" strokeOpacity="0.55" />
      <text x="200" y="190" textAnchor="middle" fill="#8B5E00" fontSize="16" fontWeight="700">
        {varga.code} · {varga.name}
      </text>
      <text x="200" y="214" textAnchor="middle" fill="#7C5C2B" fontSize="11">
        South Indian Rashi Grid
      </text>

      {cells.map(([signIdx, col, row]) => {
        const x = 4 + col * 98;
        const y = 4 + row * 98;
        const isAsc = varga.ascendantSignIndex === signIdx;
        const planets = varga.placements
          .filter((p) => p.signIndex === signIdx)
          .map((p) => `${p.short}${p.isRetrograde ? "*" : ""}`)
          .join(" ");
        return (
          <g key={signIdx}>
            <rect
              x={x}
              y={y}
              width="98"
              height="98"
              fill={isAsc ? "rgba(212,175,55,0.18)" : "transparent"}
              stroke="#D4AF37"
              strokeOpacity="0.55"
            />
            <text x={x + 8} y={y + 18} fill="#8B5E00" fontSize="10" fontWeight="600" fontFamily="JetBrains Mono, monospace">
              {SIGN_SHORT[signIdx]}
            </text>
            {isAsc && (
              <text x={x + 76} y={y + 18} fill="#B45309" fontSize="10" fontWeight="700">
                As
              </text>
            )}
            <text x={x + 49} y={y + 56} textAnchor="middle" fill="#3B2600" fontSize="12" fontWeight="700">
              {planets}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function EastVedicChartSvg({ varga }: { varga: VargaChartData }) {
  const boxes: Array<{ signIdx: number; x: number; y: number; w: number; h: number }> = [
    { signIdx: 0, x: 136, y: 4, w: 128, h: 130 },
    { signIdx: 1, x: 4, y: 4, w: 132, h: 65 },
    { signIdx: 2, x: 4, y: 69, w: 132, h: 65 },
    { signIdx: 3, x: 4, y: 134, w: 132, h: 132 },
    { signIdx: 4, x: 4, y: 266, w: 132, h: 65 },
    { signIdx: 5, x: 4, y: 331, w: 132, h: 65 },
    { signIdx: 6, x: 136, y: 266, w: 128, h: 130 },
    { signIdx: 7, x: 264, y: 331, w: 132, h: 65 },
    { signIdx: 8, x: 264, y: 266, w: 132, h: 65 },
    { signIdx: 9, x: 264, y: 134, w: 132, h: 132 },
    { signIdx: 10, x: 264, y: 69, w: 132, h: 65 },
    { signIdx: 11, x: 264, y: 4, w: 132, h: 65 },
  ];

  return (
    <svg viewBox="0 0 400 400" className="w-full max-w-[380px] mx-auto">
      <rect x="4" y="4" width="392" height="392" rx="12" fill="#FFFDF7" stroke="#B8860B" strokeWidth="1.6" />
      <rect x="136" y="134" width="128" height="132" fill="#FFF9E8" stroke="#D4AF37" strokeOpacity="0.55" />
      <text x="200" y="194" textAnchor="middle" fill="#8B5E00" fontSize="14" fontWeight="700">
        {varga.code} Vedic
      </text>
      <text x="200" y="214" textAnchor="middle" fill="#7C5C2B" fontSize="10">
        East Indian Style
      </text>

      {boxes.map((b) => {
        const isAsc = varga.ascendantSignIndex === b.signIdx;
        const planets = varga.placements
          .filter((p) => p.signIndex === b.signIdx)
          .map((p) => `${p.short}${p.isRetrograde ? "*" : ""}`)
          .join(" ");
        return (
          <g key={b.signIdx}>
            <rect
              x={b.x}
              y={b.y}
              width={b.w}
              height={b.h}
              fill={isAsc ? "rgba(212,175,55,0.18)" : "transparent"}
              stroke="#D4AF37"
              strokeOpacity="0.55"
            />
            <text x={b.x + 8} y={b.y + 18} fill="#8B5E00" fontSize="10" fontWeight="600" fontFamily="JetBrains Mono, monospace">
              {SIGN_SHORT[b.signIdx]} {isAsc ? "· As" : ""}
            </text>
            <text x={b.x + b.w / 2} y={b.y + b.h / 2 + 8} textAnchor="middle" fill="#3B2600" fontSize="11" fontWeight="700">
              {planets}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export type AstroHubTab = "kundli" | "panchang" | "matching" | "horoscope";

export function AstrologyPage({ initialTab }: { initialTab?: AstroHubTab }) {
  const { user, token, setAuthModalOpen, setUpgradeModalOpen, showToast, refreshMe, navigate } = useApp();
  const [activeTab, setActiveTab] = useState<AstroHubTab>(initialTab || "kundli");

  // --- TAB 1: KUNDLI & D1-D60 ---
  const [fullName, setFullName] = useState("Aarav Sharma");
  const [birthDate, setBirthDate] = useState("1994-08-14");
  const [birthTime, setBirthTime] = useState("08:42");
  const [cityIdx, setCityIdx] = useState(0);
  const [useCustomCoords, setUseCustomCoords] = useState(false);
  const [customPlace, setCustomPlace] = useState("Lucknow, India");
  const [customLat, setCustomLat] = useState(26.8467);
  const [customLon, setCustomLon] = useState(80.9462);
  const [customTz, setCustomTz] = useState(5.5);

  const [chartStyle, setChartStyle] = useState<"north" | "south" | "vedic">("north");
  const [selectedVargaNum, setSelectedVargaNum] = useState<number>(1);
  const [activeReportId, setActiveReportId] = useState<number>(1);
  const [result, setResult] = useState<AstroCalculationResult | null>(null);
  const [loadingCalc, setLoadingCalc] = useState(false);
  const [aiTextMap, setAiTextMap] = useState<Record<number, string>>({});
  const [loadingAi, setLoadingAi] = useState(false);
  const [savedKundlis, setSavedKundlis] = useState<SavedKundliRecord[]>([]);

  // --- DASHA DRILLDOWN STATE ---
  const [selectedMahadashaIdx, setSelectedMahadashaIdx] = useState<number>(0);
  const [selectedAntardashaIdx, setSelectedAntardashaIdx] = useState<number>(0);

  // --- TAB 2: PANCHANG & MUHURAT ---
  const [panchangDate, setPanchangDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [panchangCityIdx, setPanchangCityIdx] = useState(0);
  const [panchang, setPanchang] = useState<PanchangFullResult | null>(null);
  const [loadingPanchang, setLoadingPanchang] = useState(false);

  // --- TAB 3: KUNDALI MATCHING (36-POINT ASHTAKOOTA) ---
  const [boyName, setBoyName] = useState("Rohan Kulkarni");
  const [boyDate, setBoyDate] = useState("1995-03-22");
  const [boyTime, setBoyTime] = useState("09:15");
  const [boyCityIdx, setBoyCityIdx] = useState(1);
  const [girlName, setGirlName] = useState("Ananya Deshmukh");
  const [girlDate, setGirlDate] = useState("1997-07-11");
  const [girlTime, setGirlTime] = useState("18:30");
  const [girlCityIdx, setGirlCityIdx] = useState(9);
  const [matchResult, setMatchResult] = useState<KundaliMatchResult | null>(null);
  const [loadingMatch, setLoadingMatch] = useState(false);

  // --- TAB 4: HOROSCOPE / RASHIFAL ---
  const [horoscopePeriod, setHoroscopePeriod] = useState<"daily" | "weekly" | "monthly">("daily");
  const [horoscopes, setHoroscopes] = useState<HoroscopeForecast[]>([]);
  const [selectedSignIdx, setSelectedSignIdx] = useState(0);
  const [loadingHoroscope, setLoadingHoroscope] = useState(false);

  const city = CITY_PRESETS[cityIdx] || CITY_PRESETS[0];

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  // Sync active Mahadasha / Antardasha selection whenever a new chart is calculated
  useEffect(() => {
    if (!result?.dashas?.length) return;
    const curMdIdx = result.dashas.findIndex((d) => d.isCurrent);
    const mdIdx = curMdIdx >= 0 ? curMdIdx : 0;
    setSelectedMahadashaIdx(mdIdx);
    const md = result.dashas[mdIdx];
    const curAdIdx = md?.subPeriods?.findIndex((ad) => ad.isCurrent) ?? -1;
    setSelectedAntardashaIdx(curAdIdx >= 0 ? curAdIdx : 0);
  }, [result]);

  // --- SEO METADATA FOR ASTRO HUB TABS ---
  useEffect(() => {
    const baseUrl = "https://nationpathindia.com";
    const tabMeta: Record<AstroHubTab, { title: string; description: string; canonicalPath: string }> = {
      kundli: {
        title: "NationPath Astro — Vedic Kundli D1–D60, Mahadasha & 15 Intelligence Reports",
        description: "Generate your sidereal Janam Kundli with D1–D60 divisional charts, Vimshottari Mahadasha, and 15 Vedic intelligence reports. Free birth chart calculator by NationPath Jyotish.",
        canonicalPath: "/astro/kundli",
      },
      panchang: {
        title: "Daily Panchang & Shubh Muhurat — Vedic Calendar",
        description: "Accurate Drik Panchang with Tithi, Nakshatra, Yoga, Karana, Abhijit Muhurat, Rahu Kaal, and Choghadiya. Daily Vedic calendar by NationPath Astro.",
        canonicalPath: "/astro/panchang",
      },
      matching: {
        title: "Kundali Matching (36-Point Ashtakoota) — Guna Milan",
        description: "Marriage compatibility analysis across Varna, Vashya, Tara, Yoni, Graha Maitri, Gana, Bhakoot, Nadi and Mangal Dosha. Free 36-point Kundali matching by NationPath.",
        canonicalPath: "/astro/matching",
      },
      horoscope: {
        title: "Daily, Weekly & Monthly Rashifal — Vedic Horoscope",
        description: "Sidereal transit forecasts across all 12 Rashis for Career, Love, Finance & Health. Daily Vedic horoscope by NationPath Astro.",
        canonicalPath: "/astro/horoscope",
      },
    };
    const meta = tabMeta[activeTab];
    applySeoMetadata(
      {
        title: meta.title,
        description: meta.description,
        canonicalPath: meta.canonicalPath,
        ogType: "website",
        siteName: "NationPath Astro",
        themeColor: "#D4AF37",
        jsonLd: {
          "@context": "https://schema.org",
          "@type": "WebApplication",
          name: `NationPath ${meta.title}`,
          applicationCategory: "LifestyleApplication",
          url: `${baseUrl}${meta.canonicalPath}`,
          offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
        },
        lang: "en",
      },
      undefined,
      Boolean(user?.isPro)
    );
  }, [activeTab, user?.isPro]);

  const loadSavedKundlis = useCallback(async () => {
    if (!token) {
      setSavedKundlis([]);
      return;
    }
    const res = await fetch("/api/astrology/saved", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const json = await res.json();
      setSavedKundlis(json.savedKundlis || []);
    }
  }, [token]);

  const fetchPanchang = useCallback(async (date: string, cIdx: number) => {
    const c = CITY_PRESETS[cIdx] || CITY_PRESETS[0];
    setLoadingPanchang(true);
    try {
      const res = await fetch("/api/astrology/panchang", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          place: c.name,
          latitude: c.lat,
          longitude: c.lon,
          timezoneOffset: c.tz,
        }),
      });
      if (res.ok) {
        const json = await res.json();
        setPanchang(json.panchang || null);
      }
    } finally {
      setLoadingPanchang(false);
    }
  }, []);

  const fetchHoroscopes = useCallback(async (period: "daily" | "weekly" | "monthly") => {
    setLoadingHoroscope(true);
    try {
      const res = await fetch(`/api/astrology/horoscope?period=${period}`);
      if (res.ok) {
        const json = await res.json();
        setHoroscopes(json.horoscopes || []);
      }
    } finally {
      setLoadingHoroscope(false);
    }
  }, []);

  const fetchPreviewChart = useCallback(
    async (payload?: {
      fullName: string;
      birthDate: string;
      birthTime: string;
      birthPlace: string;
      latitude: number;
      longitude: number;
      timezoneOffset: number;
    }) => {
      setLoadingCalc(true);
      try {
        const res = await fetch("/api/astrology/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            payload || {
              fullName: "Aarav Sharma",
              birthDate: "1994-08-14",
              birthTime: "08:42",
              birthPlace: "New Delhi, India",
              latitude: 28.6139,
              longitude: 77.209,
              timezoneOffset: 5.5,
            }
          ),
        });
        if (res.ok) {
          const json = await res.json();
          if (json.chart) setResult(json.chart);
        }
      } finally {
        setLoadingCalc(false);
      }
    },
    []
  );

  // Immediately populate sample Kundli + Dashas + Horoscopes on mount so nothing is gated behind login
  useEffect(() => {
    void fetchPreviewChart();
    void fetchHoroscopes("daily");
  }, [fetchPreviewChart, fetchHoroscopes]);

  useEffect(() => {
    void loadSavedKundlis();
  }, [loadSavedKundlis]);

  useEffect(() => {
    if (activeTab === "panchang" && !panchang) {
      void fetchPanchang(panchangDate, panchangCityIdx);
    }
    if (activeTab === "horoscope" && horoscopes.length === 0) {
      void fetchHoroscopes(horoscopePeriod);
    }
  }, [activeTab, panchang, panchangDate, panchangCityIdx, fetchPanchang, horoscopes.length, horoscopePeriod, fetchHoroscopes]);

  const computeChartPayload = async (payload: {
    fullName: string;
    birthDate: string;
    birthTime: string;
    birthPlace: string;
    latitude: number;
    longitude: number;
    timezoneOffset: number;
  }) => {
    setLoadingCalc(true);
    try {
      const res = await fetch("/api/astrology/calculate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (res.status === 402) {
        setUpgradeModalOpen(true);
        showToast(json.error || "Upgrade to Pro to unlock unlimited charts.");
        return;
      }
      if (!res.ok) {
        showToast(json.error || "Unable to compute chart.");
        return;
      }
      setResult(json.chart);
      await refreshMe();
      await loadSavedKundlis();
      showToast("Vedic birth chart computed and saved.");
    } finally {
      setLoadingCalc(false);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      fullName,
      birthDate,
      birthTime,
      birthPlace: useCustomCoords ? customPlace : city.name,
      latitude: useCustomCoords ? Number(customLat) : city.lat,
      longitude: useCustomCoords ? Number(customLon) : city.lon,
      timezoneOffset: useCustomCoords ? Number(customTz) : city.tz,
    };
    if (!user) {
      // Allow instant preview calculation without login blocker, and nudge for saving
      await fetchPreviewChart(payload);
      showToast("Preview Kundli & Dashas updated! Sign in to save charts to your vault.");
      return;
    }
    await computeChartPayload(payload);
  };

  const handleLoadSaved = async (rec: SavedKundliRecord) => {
    setFullName(rec.fullName);
    setBirthDate(rec.birthDate);
    setBirthTime(rec.birthTime);
    const matchedIdx = CITY_PRESETS.findIndex((c) => c.name === rec.birthPlace);
    if (matchedIdx >= 0) {
      setUseCustomCoords(false);
      setCityIdx(matchedIdx);
    } else {
      setUseCustomCoords(true);
      setCustomPlace(rec.birthPlace);
      setCustomLat(rec.latitude);
      setCustomLon(rec.longitude);
      setCustomTz(rec.timezoneOffset);
    }
    await computeChartPayload({
      fullName: rec.fullName,
      birthDate: rec.birthDate,
      birthTime: rec.birthTime,
      birthPlace: rec.birthPlace,
      latitude: rec.latitude,
      longitude: rec.longitude,
      timezoneOffset: rec.timezoneOffset,
    });
  };

  const handleDeleteSaved = async (id: string) => {
    if (!token) return;
    const res = await fetch(`/api/astrology/saved/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setSavedKundlis((prev) => prev.filter((k) => k.id !== id));
      showToast("Saved Kundli profile removed.");
    }
  };

  const handleEnrichReportAI = async () => {
    if (!result) return;
    if (!user?.isPro) {
      setUpgradeModalOpen(true);
      return;
    }
    const report = result.reports.find((r) => r.id === activeReportId);
    if (!report) return;
    setLoadingAi(true);
    try {
      const res = await fetch("/api/astrology/report-ai", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          fullName: result.profile.fullName,
          ascendant: result.ascendant.signName,
          moonSign: result.moonSign,
          nakshatra: result.birthNakshatra,
          reportTitle: report.title,
          summary: report.summary,
          keyFindings: report.keyFindings,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error || "AI deep analysis failed.");
        return;
      }
      setAiTextMap((prev) => ({ ...prev, [report.id]: json.analysis }));
    } finally {
      setLoadingAi(false);
    }
  };

  const handleComputeMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    const boyCity = CITY_PRESETS[boyCityIdx] || CITY_PRESETS[0];
    const girlCity = CITY_PRESETS[girlCityIdx] || CITY_PRESETS[0];
    setLoadingMatch(true);
    try {
      const res = await fetch("/api/astrology/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          boy: {
            fullName: boyName,
            birthDate: boyDate,
            birthTime: boyTime,
            birthPlace: boyCity.name,
            latitude: boyCity.lat,
            longitude: boyCity.lon,
            timezoneOffset: boyCity.tz,
          },
          girl: {
            fullName: girlName,
            birthDate: girlDate,
            birthTime: girlTime,
            birthPlace: girlCity.name,
            latitude: girlCity.lat,
            longitude: girlCity.lon,
            timezoneOffset: girlCity.tz,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error || "Kundali matching failed.");
        return;
      }
      setMatchResult(json.match);
      showToast("Ashtakoota 36-point Kundali Milan computed.");
    } finally {
      setLoadingMatch(false);
    }
  };

  const activeVarga = result?.vargas.find((v) => v.number === selectedVargaNum) || result?.vargas[0];
  const isVargaLocked = Boolean(result?.lockedByQuota && selectedVargaNum !== 1 && selectedVargaNum !== 9);
  const activeReport = result?.reports.find((r) => r.id === activeReportId) || result?.reports[0];
  const isReportLocked = Boolean(result?.lockedByQuota && activeReportId > 1);
  const selectedHoroscope = horoscopes.find((h) => h.signIndex === selectedSignIdx) || horoscopes[0];

  const currentMd = result?.dashas.find((d) => d.isCurrent) || result?.dashas[0];
  const currentAd = currentMd?.subPeriods?.find((a) => a.isCurrent) || currentMd?.subPeriods?.[0];
  const currentPd = currentAd?.subSubPeriods?.find((p) => p.isCurrent) || currentAd?.subSubPeriods?.[0];

  const inspectedMd = result?.dashas[selectedMahadashaIdx] || result?.dashas[0];
  const inspectedAd = inspectedMd?.subPeriods?.[selectedAntardashaIdx] || inspectedMd?.subPeriods?.[0];

  const tabs: Array<{ id: AstroHubTab; label: string; icon: React.ReactNode }> = [
    { id: "kundli", label: "Kundli, Dashas & D1–D60", icon: <Compass size={15} /> },
    { id: "panchang", label: "Daily Panchang & Muhurat", icon: <Calendar size={15} /> },
    { id: "matching", label: "Kundali Matching (36 Guna)", icon: <HeartHandshake size={15} /> },
    { id: "horoscope", label: "Horoscope & Zodiacs", icon: <Moon size={15} /> },
  ];

  return (
    <div className="astro-theme min-h-screen bg-[#FFF9E8] text-[#3B2600] relative">
      {/* Subtle Sacred Parchment Radial Glow */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div
          className="cosmic-nebula-primary absolute -top-40 -left-40 w-[520px] h-[520px] rounded-full blur-3xl"
          style={{ background: "rgba(212, 175, 55, 0.16)" }}
        />
        <div
          className="cosmic-nebula-secondary bottom-0 -right-32 absolute w-[480px] h-[480px] rounded-full blur-3xl"
          style={{ background: "rgba(184, 134, 11, 0.1)" }}
        />
      </div>

      <main className="relative z-10 max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
        {/* AS01 HEADER / AS-M01 MOBILE TOP */}
        <div className="hidden md:flex justify-center">
          <DynamicAdSlot code="AS01" section="astro" astroModule={activeTab} pagePath="/astrology" variant="astro" />
        </div>
        <div className="md:hidden flex justify-center">
          <DynamicAdSlot code="AS-M01" section="astro" astroModule={activeTab} pagePath="/astrology" variant="astro" />
        </div>

        {/* HERO BANNER */}
        <section className="rounded-2xl overflow-hidden border border-[#D4AF37]/30 bg-white/75 shadow-sm p-6 sm:p-9 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#8B5E00]">
                <Sparkles size={15} className="text-[#D4AF37]" />
                <span>NationPath Jyotish · Lahiri Chitrapaksha Sidereal</span>
              </div>
              <button
                type="button"
                onClick={() => navigate("/astro/zodiac")}
                className="text-xs font-semibold text-[#8B5E00] underline hover:text-[#3B2600] whitespace-nowrap"
              >
                All 12 Zodiac Signs Directory →
              </button>
            </div>
            <h1 className="font-[var(--font-heading)] text-3xl sm:text-4xl lg:text-5xl font-bold leading-tight text-[#3B2600]">
              Vedic Kundli, Mahadasha, Panchang, Matching & Rashifal
            </h1>
            <p className="text-sm sm:text-base text-[#5C3D0E] max-w-2xl leading-relaxed">
              Full sidereal ephemeris workbench featuring D1–D60 Divisional Charts, Mahadasha / Antardasha / Pratyantardasha drilldown, Yogini Dasha, Shadbala, Daily Panchang & Choghadiya, 36-Guna Milan, and Rashifal.
            </p>

            {/* QUOTA STATUS BAR */}
            <div className="inline-flex flex-wrap items-center gap-3 px-4 py-2.5 rounded-xl border border-[#D4AF37]/30 bg-[#FFF9E8] text-xs">
              {user ? (
                user.isPro ? (
                  <span className="text-[#15803D] font-semibold">
                    Pro Active · Unlimited Kundli Charts, D1–D60 & 15 Intelligence Reports Unlocked
                  </span>
                ) : (
                  <>
                    <span className="text-[#8B5E00] font-semibold tabular-nums">
                      Free Quota: {Math.max(0, user.freeChartLimit - user.freeChartsUsed)} / {user.freeChartLimit} Free Saved Chart · Panchang, Rashifal & Dashas Open
                    </span>
                    <button
                      type="button"
                      onClick={() => setUpgradeModalOpen(true)}
                      className="underline text-[#3B2600] font-bold whitespace-nowrap shrink-0"
                    >
                      Unlock D1–D60 ₹199/mo
                    </button>
                  </>
                )
              ) : (
                <>
                  <span className="text-[#8B5E00] font-semibold">
                    Live Preview Mode · Sign in with Email to save Kundlis & claim 1 Free Full Chart
                  </span>
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(true)}
                    className="underline text-[#3B2600] font-bold whitespace-nowrap shrink-0"
                  >
                    Sign In / Register →
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="lg:col-span-5">
            <img
              src="/src/assets/images/vedic_cosmos_astro_1796214377574.jpg"
              alt="NationPath Vedic Cosmic Astrolabe"
              className="w-full h-56 sm:h-64 object-cover rounded-xl border border-[#D4AF37]/35 shadow-sm"
            />
          </div>
        </section>

        {/* QUICK 12-ZODIAC PNG BAR */}
        <section className="rounded-2xl border border-[#D4AF37]/25 bg-white/70 p-4">
          <div className="flex items-center justify-between gap-3 mb-3">
            <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#8B5E00]">
              Explore 12 Vedic Zodiac Signs (Rashi)
            </span>
            <button
              type="button"
              onClick={() => navigate("/astro/zodiac")}
              className="text-xs font-semibold text-[#8B5E00] hover:underline"
            >
              View Index →
            </button>
          </div>
          <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-12 gap-2">
            {ZODIAC_SLUGS.map((slug, idx) => (
              <button
                key={slug}
                type="button"
                onClick={() => navigate(`/astro/zodiac/${slug}`)}
                className="flex flex-col items-center gap-1.5 p-2 rounded-xl border border-[#D4AF37]/20 bg-[#FFF9E8]/60 hover:bg-[#D4AF37]/15 transition text-center"
              >
                <img
                  src={`/zodiac/${slug}.webp`}
                  alt={slug}
                  className="w-10 h-10 rounded-lg object-cover border border-[#D4AF37]/30"
                />
                <span className="text-[11px] font-semibold capitalize text-[#3B2600]">
                  {slug}
                </span>
                <span className="text-[10px] text-[#7C5C2B] hidden sm:block">
                  {horoscopes[idx]?.rashiHindi?.replace(" राशि", "") || ""}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* AS02 BILLBOARD BELOW ASTRO HERO */}
        <div className="hidden md:flex justify-center">
          <DynamicAdSlot code="AS02" section="astro" astroModule={activeTab} pagePath="/astrology" variant="astro" />
        </div>

        {/* FULL-PHASE 4-TAB MODULE SWITCHER */}
        <nav aria-label="Vedic Astrology Modules" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center justify-center gap-2 px-4 py-3.5 rounded-2xl border text-xs sm:text-sm font-semibold transition whitespace-nowrap ${
                  active
                    ? "bg-gradient-to-r from-[#B8860B] to-[#D4AF37] text-white border-[#B8860B] shadow-sm"
                    : "bg-white/75 text-[#3B2600] border-[#D4AF37]/25 hover:bg-[#D4AF37]/10"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* AS03 BELOW INTRO & MODULE SWITCHER */}
        <div className="hidden md:flex justify-center">
          <DynamicAdSlot code="AS03" section="astro" astroModule={activeTab} pagePath="/astrology" variant="astro" />
        </div>

        {/* =================================================================
            TAB 1: KUNDLI GENERATOR, DASHA HIERARCHY & D1-D60 SUITE
        ================================================================= */}
        {activeTab === "kundli" && (
          <div className="space-y-8">
            <section className="rounded-2xl border border-[#D4AF37]/25 bg-white/80 p-6 sm:p-8 space-y-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-[var(--font-heading)] text-xl font-bold text-[#3B2600]">
                  Generate Sidereal Birth Chart (Janam Kundli)
                </h2>
                <button
                  type="button"
                  onClick={() => setUseCustomCoords((v) => !v)}
                  className="text-xs px-3 py-1.5 rounded-lg border border-[#D4AF37]/30 bg-[#FFF9E8] text-[#3B2600] font-medium hover:bg-[#D4AF37]/15"
                >
                  {useCustomCoords ? "Use Indian City Presets" : "Enter Custom Coordinates"}
                </button>
              </div>

              <form onSubmit={handleGenerate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
                <div>
                  <label className="block text-xs font-medium text-[#7C5C2B] mb-1.5">Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full rounded-lg px-3 py-2.5 text-sm bg-[#FFFDF7] border border-[#D4AF37]/30 text-[#3B2600] focus:outline-none focus:border-[#B8860B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#7C5C2B] mb-1.5">Birth Date</label>
                  <input
                    type="date"
                    required
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                    className="w-full rounded-lg px-3 py-2.5 text-sm bg-[#FFFDF7] border border-[#D4AF37]/30 text-[#3B2600] focus:outline-none focus:border-[#B8860B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#7C5C2B] mb-1.5">Birth Time (Local)</label>
                  <input
                    type="time"
                    required
                    value={birthTime}
                    onChange={(e) => setBirthTime(e.target.value)}
                    className="w-full rounded-lg px-3 py-2.5 text-sm bg-[#FFFDF7] border border-[#D4AF37]/30 text-[#3B2600] focus:outline-none focus:border-[#B8860B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#7C5C2B] mb-1.5">
                    {useCustomCoords ? "Place Name" : "Birth City"}
                  </label>
                  {useCustomCoords ? (
                    <input
                      type="text"
                      required
                      value={customPlace}
                      onChange={(e) => setCustomPlace(e.target.value)}
                      className="w-full rounded-lg px-3 py-2.5 text-sm bg-[#FFFDF7] border border-[#D4AF37]/30 text-[#3B2600] focus:outline-none focus:border-[#B8860B]"
                    />
                  ) : (
                    <select
                      value={cityIdx}
                      onChange={(e) => setCityIdx(Number(e.target.value))}
                      className="w-full rounded-lg px-3 py-2.5 text-sm bg-[#FFFDF7] border border-[#D4AF37]/30 text-[#3B2600] focus:outline-none focus:border-[#B8860B]"
                    >
                      {CITY_PRESETS.map((c, idx) => (
                        <option key={c.name} value={idx}>{c.name}</option>
                      ))}
                    </select>
                  )}
                </div>
                <button
                  type="submit"
                  disabled={loadingCalc}
                  className="px-5 py-2.5 rounded-lg font-semibold text-sm text-white bg-gradient-to-r from-[#B8860B] to-[#D4AF37] hover:opacity-95 transition whitespace-nowrap shrink-0 shadow-sm"
                >
                  {loadingCalc ? "Calculating..." : user ? "Generate & Save Kundli" : "Compute Preview Kundli"}
                </button>

                {useCustomCoords && (
                  <div className="sm:col-span-2 lg:col-span-5 grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-[#D4AF37]/20">
                    <div>
                      <label className="block text-xs text-[#7C5C2B] mb-1">Latitude (°N/+)</label>
                      <input
                        type="number"
                        step="0.0001"
                        value={customLat}
                        onChange={(e) => setCustomLat(Number(e.target.value))}
                        className="w-full rounded-lg px-3 py-2 text-xs bg-[#FFFDF7] border border-[#D4AF37]/30 text-[#3B2600] font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#7C5C2B] mb-1">Longitude (°E/+)</label>
                      <input
                        type="number"
                        step="0.0001"
                        value={customLon}
                        onChange={(e) => setCustomLon(Number(e.target.value))}
                        className="w-full rounded-lg px-3 py-2 text-xs bg-[#FFFDF7] border border-[#D4AF37]/30 text-[#3B2600] font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#7C5C2B] mb-1">Timezone Offset (IST = 5.5)</label>
                      <input
                        type="number"
                        step="0.5"
                        value={customTz}
                        onChange={(e) => setCustomTz(Number(e.target.value))}
                        className="w-full rounded-lg px-3 py-2 text-xs bg-[#FFFDF7] border border-[#D4AF37]/30 text-[#3B2600] font-mono"
                      />
                    </div>
                  </div>
                )}
              </form>
            </section>

            {/* SAVED KUNDLI VAULT */}
            {savedKundlis.length > 0 && (
              <section className="rounded-2xl border border-[#D4AF37]/25 bg-white/75 p-5 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#8B5E00]">
                  <BookmarkCheck size={15} />
                  <span>My Saved Kundli Profiles ({savedKundlis.length})</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {savedKundlis.map((k) => (
                    <div
                      key={k.id}
                      className="p-3.5 rounded-xl bg-[#FFFDF7] border border-[#D4AF37]/25 flex items-center justify-between gap-2 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => handleLoadSaved(k)}
                        className="text-left min-w-0 flex-1"
                      >
                        <p className="font-semibold text-[#3B2600] truncate hover:text-[#8B5E00]">
                          {k.fullName}
                        </p>
                        <p className="text-[11px] text-[#7C5C2B] truncate">
                          {k.birthDate} · {k.ascendantSign} Lagna · {k.moonSign}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSaved(k.id)}
                        aria-label="Delete saved Kundli"
                        className="p-1.5 rounded border border-[#D4AF37]/20 text-[#7C5C2B] hover:text-red-700"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* GENERATED RESULT WORKBENCH */}
            {result && (
              <div className="space-y-10">
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-8 rounded-2xl border border-[#D4AF37]/30 bg-white/80 p-6 grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div>
                      <span className="text-xs text-[#7C5C2B] block">Lagna (Ascendant)</span>
                      <span className="text-lg font-bold text-[#8B5E00]">{result.ascendant.signName}</span>
                      <span className="text-xs text-[#5C3D0E] block font-mono">{result.ascendant.degreeFormatted}</span>
                    </div>
                    <div>
                      <span className="text-xs text-[#7C5C2B] block">Moon Sign (Rashi)</span>
                      <span className="text-lg font-bold text-[#3B2600]">{result.moonSign}</span>
                      <span className="text-xs text-[#5C3D0E] block">{result.birthNakshatra}</span>
                    </div>
                    <div>
                      <span className="text-xs text-[#7C5C2B] block">Sun Sign</span>
                      <span className="text-lg font-bold text-[#3B2600]">{result.sunSign}</span>
                      <span className="text-xs text-[#5C3D0E] block font-mono">Lahiri {result.ayanamsaFormatted}</span>
                    </div>
                    <div>
                      <span className="text-xs text-[#7C5C2B] block">Profile</span>
                      <span className="text-base font-bold text-[#3B2600] truncate block">{result.profile.fullName}</span>
                      <span className="text-xs text-[#7C5C2B] block">{result.profile.birthPlace}</span>
                    </div>
                  </div>

                  <div className="lg:col-span-4 rounded-2xl border border-[#D4AF37]/25 bg-[#FFFDF7] p-6 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-2 text-[#8B5E00] font-bold uppercase tracking-wider">
                        <Star size={14} className="text-[#D4AF37]" /> Birth Panchang
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveTab("panchang")}
                        className="text-[11px] font-semibold underline text-[#8B5E00]"
                      >
                        Full Panchang →
                      </button>
                    </div>
                    <p className="text-[#5C3D0E]">
                      <strong>Nakshatra:</strong> {result.panchang.nakshatra} · <strong>Yoga:</strong> {result.panchang.yoga}
                    </p>
                    <p className="text-[#15803D]">
                      <strong>Abhijit Muhurat:</strong> {result.panchang.abhijitMuhurat}
                    </p>
                    <p className="text-[#B91C1C]">
                      <strong>Rahu Kaal:</strong> {result.panchang.rahuKaal}
                    </p>
                  </div>
                </section>

                {/* D1-D60 CHART RENDERER + PLANETARY POSITIONS */}
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                  <div className="lg:col-span-6 rounded-2xl border border-[#D4AF37]/25 bg-white/80 p-6 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="font-[var(--font-heading)] text-xl font-bold text-[#3B2600]">
                          {activeVarga?.code} — {activeVarga?.name}
                        </h2>
                        <p className="text-xs text-[#7C5C2B]">{activeVarga?.domain}</p>
                      </div>

                      <div className="flex items-center gap-1 p-1 rounded-lg bg-[#FFF9E8] border border-[#D4AF37]/30">
                        {[
                          { key: "north", label: "North" },
                          { key: "south", label: "South" },
                          { key: "vedic", label: "East Indian" },
                        ].map((st) => (
                          <button
                            key={st.key}
                            type="button"
                            onClick={() => setChartStyle(st.key as "north" | "south" | "vedic")}
                            className={`px-3 py-1 text-xs font-semibold rounded-md transition ${
                              chartStyle === st.key
                                ? "bg-[#B8860B] text-white"
                                : "text-[#5C3D0E] hover:text-[#3B2600]"
                            }`}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <label className="text-xs text-[#7C5C2B] font-medium shrink-0">Divisional Chart (D1–D60):</label>
                      <select
                        value={selectedVargaNum}
                        onChange={(e) => setSelectedVargaNum(Number(e.target.value))}
                        className="flex-1 rounded-lg px-3 py-2 text-xs bg-[#FFFDF7] border border-[#D4AF37]/30 text-[#3B2600]"
                      >
                        {result.vargas.map((v) => (
                          <option key={v.code} value={v.number}>
                            {v.code} — {v.name} {result.lockedByQuota && v.number !== 1 && v.number !== 9 ? "(Pro)" : ""}
                          </option>
                        ))}
                      </select>
                    </div>

                    {isVargaLocked ? (
                      <div className="h-[340px] rounded-xl border border-[#D4AF37]/35 bg-[#FFF9E8] p-8 flex flex-col items-center justify-center text-center space-y-4">
                        <Lock size={28} className="text-[#B8860B]" />
                        <h3 className="text-lg font-bold text-[#3B2600]">
                          {activeVarga?.code} Divisional Chart Locked on Free Tier
                        </h3>
                        <p className="text-xs text-[#7C5C2B] max-w-sm">
                          Free charts include D1 Rashi & D9 Navamsha. Upgrade to Pro (₹199/mo or ₹1,999/yr) to unlock all 60 Vargas (D1–D60).
                        </p>
                        <button
                          type="button"
                          onClick={() => setUpgradeModalOpen(true)}
                          className="px-5 py-2.5 rounded-lg font-semibold text-xs text-white bg-gradient-to-r from-[#B8860B] to-[#D4AF37]"
                        >
                          Unlock All D1–D60 Charts
                        </button>
                      </div>
                    ) : activeVarga ? (
                      chartStyle === "north" ? (
                        <NorthIndianChartSvg varga={activeVarga} />
                      ) : chartStyle === "south" ? (
                        <SouthIndianChartSvg varga={activeVarga} />
                      ) : (
                        <EastVedicChartSvg varga={activeVarga} />
                      )
                    ) : null}
                  </div>

                  <div className="lg:col-span-6 rounded-2xl border border-[#D4AF37]/25 bg-white/80 p-6 space-y-4">
                    <h2 className="font-[var(--font-heading)] text-xl font-bold text-[#3B2600]">
                      Sidereal Planetary Positions (Graha Sphuta)
                    </h2>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-[#D4AF37]/25 text-left text-[#7C5C2B] uppercase">
                            <th className="py-2 pr-3">Planet</th>
                            <th className="py-2 px-2">Sign (Rashi)</th>
                            <th className="py-2 px-2">Degree</th>
                            <th className="py-2 px-2">Nakshatra</th>
                            <th className="py-2 pl-2 text-right">House</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#D4AF37]/15">
                          {[result.ascendant, ...result.planets].map((p) => (
                            <tr key={p.name} className="hover:bg-[#FFF9E8]/70">
                              <td className="py-2.5 pr-3 font-semibold text-[#8B5E00]">
                                {p.name} {p.isRetrograde ? "(R)" : ""}
                              </td>
                              <td className="py-2.5 px-2 text-[#3B2600] font-medium">{p.signName}</td>
                              <td className="py-2.5 px-2 font-mono text-[#5C3D0E] tabular-nums">
                                {p.degreeFormatted}
                              </td>
                              <td className="py-2.5 px-2 text-[#5C3D0E]">
                                {p.nakshatra} (P{p.pada})
                              </td>
                              <td className="py-2.5 pl-2 text-right font-mono text-[#3B2600] font-semibold tabular-nums">
                                H{p.house}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="pt-4 border-t border-[#D4AF37]/20 space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#8B5E00]">
                        Yogas & Doshas Audit
                      </h3>
                      <div className="grid sm:grid-cols-2 gap-2.5">
                        {result.yogasAndDoshas.map((y) => (
                          <div key={y.name} className="p-3 rounded-xl bg-[#FFFDF7] border border-[#D4AF37]/20 text-xs">
                            <div className="flex items-center justify-between font-semibold">
                              <span className="text-[#3B2600]">{y.name}</span>
                              <span className={y.status === "Present" ? "text-[#15803D]" : "text-[#7C5C2B]"}>
                                {y.status}
                              </span>
                            </div>
                            <p className="text-[#5C3D0E] mt-1 leading-relaxed">{y.effect}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </section>

                {/* COMPLETE VIMSHOTTARI MAHADASHA -> ANTARDASHA -> PRATYANTARDASHA EXPLORER */}
                <section className="rounded-2xl border border-[#D4AF37]/30 bg-white/85 p-6 sm:p-8 space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#D4AF37]/20 pb-4">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#8B5E00]">
                        Complete 120-Year Vimshottari Cycle
                      </span>
                      <h2 className="font-[var(--font-heading)] text-2xl sm:text-3xl font-bold text-[#3B2600] mt-1">
                        Mahadasha, Antardasha & Pratyantardasha Timeline
                      </h2>
                    </div>
                    {currentMd && (
                      <div className="px-4 py-2.5 rounded-xl bg-[#FFF9E8] border border-[#D4AF37]/40 text-xs">
                        <span className="text-[#7C5C2B] block uppercase tracking-wider text-[10px] font-bold">
                          Active Running Period Today
                        </span>
                        <span className="font-bold text-[#3B2600] text-sm">
                          {currentMd.lord} MD → {currentAd?.lord || "—"} AD → {currentPd?.lord || "—"} PD
                        </span>
                        {currentPd && (
                          <span className="block font-mono text-[11px] text-[#8B5E00] mt-0.5 tabular-nums">
                            PD Window: {currentPd.startDate} to {currentPd.endDate}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* LEVEL 1: 9 MAHADASHA CARDS */}
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#7C5C2B]">
                      Step 1 · Select a Mahadasha (click to inspect its 9 Antardashas):
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-9 gap-2.5">
                      {result.dashas.map((d, idx) => {
                        const selected = idx === selectedMahadashaIdx;
                        return (
                          <button
                            key={`${d.lord}-${d.startDate}`}
                            type="button"
                            onClick={() => {
                              setSelectedMahadashaIdx(idx);
                              const activeAd = d.subPeriods?.findIndex((a) => a.isCurrent) ?? 0;
                              setSelectedAntardashaIdx(activeAd >= 0 ? activeAd : 0);
                            }}
                            className={`p-3 rounded-xl border text-left transition ${
                              selected
                                ? "bg-[#D4AF37]/20 border-[#B8860B] ring-1 ring-[#B8860B]"
                                : d.isCurrent
                                ? "bg-[#FFF9E8] border-[#D4AF37]"
                                : "bg-[#FFFDF7] border-[#D4AF37]/20 hover:bg-[#D4AF37]/10"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-bold text-xs text-[#3B2600]">{d.lord}</span>
                              {d.isCurrent && (
                                <span className="text-[10px] font-bold text-[#15803D]">NOW</span>
                              )}
                            </div>
                            <p className="text-[11px] font-mono text-[#7C5C2B] mt-1 tabular-nums">
                              {d.startYear}–{d.endYear}
                            </p>
                            <p className="text-[10px] text-[#8B5E00] mt-0.5">{d.durationYears} yrs</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* LEVEL 2 & LEVEL 3: ANTARDASHAS + PRATYANTARDASHAS */}
                  {inspectedMd && (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2">
                      {/* ANTARDASHAS */}
                      <div className="lg:col-span-7 rounded-xl border border-[#D4AF37]/25 bg-[#FFFDF7] p-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D4AF37]/20 pb-3">
                          <div>
                            <h3 className="font-bold text-base text-[#3B2600]">
                              {inspectedMd.lord} Mahadasha · Antardasha (Bhukti)
                            </h3>
                            <p className="text-xs text-[#7C5C2B] font-mono tabular-nums">
                              {inspectedMd.startDate} → {inspectedMd.endDate} ({inspectedMd.durationYears} years)
                            </p>
                          </div>
                          {inspectedMd.theme && (
                            <span className="text-[11px] text-[#8B5E00] font-medium max-w-xs text-right">
                              {inspectedMd.theme}
                            </span>
                          )}
                        </div>

                        <div className="divide-y divide-[#D4AF37]/15">
                          {inspectedMd.subPeriods.map((ad, adIdx) => {
                            const isAdSelected = adIdx === selectedAntardashaIdx;
                            return (
                              <button
                                key={`${ad.lord}-${ad.startDate}`}
                                type="button"
                                onClick={() => setSelectedAntardashaIdx(adIdx)}
                                className={`w-full py-2.5 px-3 text-left flex items-center justify-between gap-3 rounded-lg transition text-xs ${
                                  isAdSelected
                                    ? "bg-[#D4AF37]/20 font-semibold"
                                    : "hover:bg-[#D4AF37]/10"
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <ChevronRight
                                    size={14}
                                    className={`shrink-0 ${isAdSelected ? "text-[#8B5E00]" : "text-[#9A7B4F]"}`}
                                  />
                                  <span className="text-[#3B2600] truncate">
                                    {inspectedMd.lord} – {ad.lord}
                                  </span>
                                  {ad.isCurrent && (
                                    <span className="text-[10px] font-bold uppercase text-[#15803D]">
                                      Active
                                    </span>
                                  )}
                                </div>
                                <div className="text-right shrink-0 font-mono text-[11px] text-[#5C3D0E] tabular-nums">
                                  {ad.startDate} → {ad.endDate} ({ad.durationMonths}m)
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* PRATYANTARDASHAS */}
                      <div className="lg:col-span-5 rounded-xl border border-[#D4AF37]/25 bg-[#FFF9E8]/70 p-5 space-y-3">
                        <div className="border-b border-[#D4AF37]/20 pb-3">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#8B5E00]">
                            Step 3 · Pratyantardasha (Sub-Sub Periods)
                          </span>
                          <h3 className="font-bold text-base text-[#3B2600] mt-0.5">
                            {inspectedMd.lord} – {inspectedAd?.lord || "—"} Antardasha
                          </h3>
                          {inspectedAd && (
                            <p className="text-xs font-mono text-[#7C5C2B] tabular-nums">
                              {inspectedAd.startDate} → {inspectedAd.endDate}
                            </p>
                          )}
                        </div>

                        <div className="space-y-2">
                          {(inspectedAd?.subSubPeriods || []).map((pd) => (
                            <div
                              key={`${pd.lord}-${pd.startDate}`}
                              className={`p-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                                pd.isCurrent
                                  ? "bg-[#D4AF37]/25 border-[#B8860B] font-bold"
                                  : "bg-white/80 border-[#D4AF37]/20"
                              }`}
                            >
                              <span className="text-[#3B2600]">
                                {inspectedMd.lord}/{inspectedAd?.lord}/{pd.lord}
                                {pd.isCurrent ? " · Running" : ""}
                              </span>
                              <span className="font-mono text-[11px] text-[#5C3D0E] tabular-nums">
                                {pd.startDate} → {pd.endDate}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </section>

                {/* AS04 BETWEEN DASHA TIMELINE & YOGINI / SHADBALA */}
                <div className="hidden md:flex justify-center">
                  <DynamicAdSlot code="AS04" section="astro" astroModule="kundli" pagePath="/astrology" variant="astro" />
                </div>
                <div className="md:hidden flex justify-center">
                  <DynamicAdSlot code="AS-M02" section="astro" astroModule="kundli" pagePath="/astrology" variant="astro" />
                </div>

                {/* YOGINI DASHA + SHADBALA + SARVASHTAKAVARGA */}
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                  {/* YOGINI DASHA (36-YEAR CYCLE) */}
                  <div className="lg:col-span-7 rounded-2xl border border-[#D4AF37]/25 bg-white/80 p-6 space-y-4">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#8B5E00]">
                        36-Year Tantric / Classical Timing
                      </span>
                      <h2 className="font-[var(--font-heading)] text-xl font-bold text-[#3B2600]">
                        Yogini Dasha Timeline
                      </h2>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-3">
                      {(result.yoginiDashas || []).map((y) => (
                        <div
                          key={`${y.yogini}-${y.startDate}`}
                          className={`p-3.5 rounded-xl border text-xs ${
                            y.isCurrent
                              ? "bg-[#D4AF37]/20 border-[#B8860B]"
                              : "bg-[#FFFDF7] border-[#D4AF37]/20"
                          }`}
                        >
                          <div className="flex items-center justify-between font-bold text-[#3B2600]">
                            <span>
                              {y.yogini} ({y.planet})
                            </span>
                            {y.isCurrent && <span className="text-[#15803D]">Active Now</span>}
                          </div>
                          <p className="font-mono text-[11px] text-[#8B5E00] mt-1 tabular-nums">
                            {y.startDate} → {y.endDate} ({y.durationYears} yr)
                          </p>
                          <p className="text-[#5C3D0E] mt-1 leading-relaxed">{y.theme}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* SARVASHTAKAVARGA STRENGTH */}
                  <div className="lg:col-span-5 rounded-2xl border border-[#D4AF37]/25 bg-white/80 p-6 space-y-4">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#8B5E00]">
                        House Bindus (337 Total)
                      </span>
                      <h2 className="font-[var(--font-heading)] text-xl font-bold text-[#3B2600]">
                        Sarvashtakavarga Strength
                      </h2>
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {result.ashtakavarga.map((a) => (
                        <div
                          key={a.signIndex}
                          className={`p-2.5 rounded-xl border text-center ${
                            a.bindus >= 30
                              ? "bg-[#D4AF37]/15 border-[#B8860B]"
                              : "bg-[#FFFDF7] border-[#D4AF37]/20"
                          }`}
                        >
                          <span className="text-[11px] text-[#7C5C2B] block">{SIGN_SHORT[a.signIndex]}</span>
                          <span className="font-mono text-sm font-bold text-[#3B2600] tabular-nums">
                            {a.bindus}
                          </span>
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-[#5C3D0E] leading-relaxed">
                      Houses with 30+ Bindus yield strong auspicious results during planetary transits (Gochar).
                    </p>
                  </div>
                </section>

                {/* SHADBALA SIX-FOLD PLANETARY STRENGTH */}
                {result.shadbala && result.shadbala.length > 0 && (
                  <section className="rounded-2xl border border-[#D4AF37]/25 bg-white/80 p-6 space-y-4">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#8B5E00]">
                        Six-Fold Planetary Potency (Virupas & Rupas)
                      </span>
                      <h2 className="font-[var(--font-heading)] text-xl font-bold text-[#3B2600]">
                        Shadbala Strength Table
                      </h2>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-[#D4AF37]/25 text-left text-[#7C5C2B] uppercase">
                            <th className="py-2 pr-3">Planet</th>
                            <th className="py-2 px-2">Sthana</th>
                            <th className="py-2 px-2">Dig</th>
                            <th className="py-2 px-2">Kala</th>
                            <th className="py-2 px-2">Cheshta</th>
                            <th className="py-2 px-2">Naisargika</th>
                            <th className="py-2 px-2">Drig</th>
                            <th className="py-2 px-2">Total Virupas</th>
                            <th className="py-2 px-2">Rupas / Req</th>
                            <th className="py-2 pl-2 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#D4AF37]/15 tabular-nums">
                          {result.shadbala.map((s) => (
                            <tr key={s.planet} className="hover:bg-[#FFF9E8]/70">
                              <td className="py-2.5 pr-3 font-bold text-[#3B2600]">{s.planet}</td>
                              <td className="py-2.5 px-2 font-mono text-[#5C3D0E]">{s.sthana}</td>
                              <td className="py-2.5 px-2 font-mono text-[#5C3D0E]">{s.dig}</td>
                              <td className="py-2.5 px-2 font-mono text-[#5C3D0E]">{s.kala}</td>
                              <td className="py-2.5 px-2 font-mono text-[#5C3D0E]">{s.cheshta}</td>
                              <td className="py-2.5 px-2 font-mono text-[#5C3D0E]">{s.naisargika}</td>
                              <td className="py-2.5 px-2 font-mono text-[#5C3D0E]">{s.drig}</td>
                              <td className="py-2.5 px-2 font-mono font-bold text-[#8B5E00]">{s.totalVirupas}</td>
                              <td className="py-2.5 px-2 font-mono text-[#3B2600]">
                                {s.rupas} / {s.requiredRupas}
                              </td>
                              <td
                                className={`py-2.5 pl-2 text-right font-semibold ${
                                  s.status === "Strong"
                                    ? "text-[#15803D]"
                                    : s.status === "Balanced"
                                    ? "text-[#8B5E00]"
                                    : "text-[#B45309]"
                                }`}
                              >
                                {s.status}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}

                {/* 15 INTELLIGENCE REPORTS */}
                <section className="rounded-2xl border border-[#D4AF37]/30 bg-white/85 p-6 sm:p-8 space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#D4AF37]/20 pb-4">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#8B5E00]">
                        Complete 15-Report Vedic Suite
                      </span>
                      <h2 className="font-[var(--font-heading)] text-2xl sm:text-3xl font-bold text-[#3B2600] mt-1">
                        15 Intelligence Reports
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#D4AF37]/35 bg-[#FFF9E8] text-xs font-semibold text-[#3B2600] hover:bg-[#D4AF37]/15"
                    >
                      <Printer size={14} />
                      Print Report
                    </button>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-4 space-y-1.5 max-h-[520px] overflow-y-auto pr-1">
                      {result.reports.map((rep) => {
                        const locked = Boolean(result.lockedByQuota && rep.id > 1);
                        return (
                          <button
                            key={rep.id}
                            type="button"
                            onClick={() => setActiveReportId(rep.id)}
                            className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs transition flex items-center justify-between gap-2 ${
                              activeReportId === rep.id
                                ? "bg-[#D4AF37]/20 border-[#B8860B] text-[#3B2600] font-bold"
                                : "bg-[#FFFDF7] border-[#D4AF37]/20 text-[#5C3D0E] hover:bg-[#D4AF37]/10"
                            }`}
                          >
                            <span className="truncate">
                              {String(rep.id).padStart(2, "0")}. {rep.title}
                            </span>
                            {locked && <Lock size={12} className="text-[#8B5E00] shrink-0" />}
                          </button>
                        );
                      })}
                    </div>

                    <div className="lg:col-span-8">
                      {activeReport && isReportLocked ? (
                        <div className="rounded-xl border border-[#D4AF37]/35 bg-[#FFF9E8] p-10 text-center space-y-4">
                          <Lock size={32} className="mx-auto text-[#B8860B]" />
                          <h3 className="text-xl font-bold text-[#3B2600]">
                            Report {activeReport.id}: {activeReport.title}
                          </h3>
                          <p className="text-sm text-[#7C5C2B] max-w-md mx-auto">
                            Free charts include Report 01 (Lagna & Personality). Upgrade to Pro (₹199/mo or ₹1,999/yr) to unlock all 15 Intelligence Reports and AI Jyotish synthesis.
                          </p>
                          <button
                            type="button"
                            onClick={() => setUpgradeModalOpen(true)}
                            className="px-6 py-2.5 rounded-lg font-semibold text-xs text-white bg-gradient-to-r from-[#B8860B] to-[#D4AF37]"
                          >
                            Unlock All 15 Reports — ₹199/mo
                          </button>
                        </div>
                      ) : activeReport ? (
                        <div className="rounded-xl border border-[#D4AF37]/25 bg-[#FFFDF7] p-6 sm:p-8 space-y-5">
                          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D4AF37]/20 pb-4">
                            <div>
                              <span className="text-xs font-mono text-[#8B5E00] font-semibold">
                                {activeReport.sanskritLabel} · {activeReport.vargaRef}
                              </span>
                              <h3 className="font-[var(--font-heading)] text-2xl font-bold text-[#3B2600] mt-1">
                                {activeReport.title}
                              </h3>
                            </div>
                            <span className="font-mono text-sm font-bold text-[#15803D] tabular-nums">
                              Strength {activeReport.score}/100
                            </span>
                          </div>

                          <p className="text-sm sm:text-base text-[#3B2600] leading-relaxed">
                            {activeReport.summary}
                          </p>

                          <div className="space-y-2">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-[#8B5E00]">
                              Calculated Insights
                            </h4>
                            <ul className="space-y-2 text-sm text-[#5C3D0E]">
                              {activeReport.keyFindings.map((f, i) => (
                                <li key={i}>· {f}</li>
                              ))}
                            </ul>
                          </div>

                          <div className="p-4 rounded-lg bg-[#FFF9E8] border border-[#D4AF37]/30 text-sm text-[#3B2600]">
                            <strong>Actionable Guidance:</strong> {activeReport.guidance}
                          </div>

                          <div className="pt-2 space-y-3">
                            <button
                              type="button"
                              onClick={handleEnrichReportAI}
                              disabled={loadingAi}
                              className="px-4 py-2 rounded-lg bg-[#3B2600] text-[#FFF9E8] text-xs font-semibold hover:opacity-90"
                            >
                              {loadingAi ? "Generating Jyotish Deep Read..." : "Generate Personalized AI Jyotish Reading"}
                            </button>
                            {aiTextMap[activeReport.id] && (
                              <div className="p-4 rounded-xl bg-white border border-[#D4AF37]/25 text-sm text-[#3B2600] leading-relaxed">
                                {aiTextMap[activeReport.id]}
                              </div>
                            )}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </section>

                {/* AS07 REPORT & INTERPRETATION BANNER + AS05/AS06 COMPANION + AS-M03 */}
                <div className="hidden md:flex justify-center">
                  <DynamicAdSlot code="AS07" section="astro" astroModule="kundli" pagePath="/astrology" variant="astro" />
                </div>
                <div className="md:hidden flex justify-center">
                  <DynamicAdSlot code="AS-M03" section="astro" astroModule="kundli" pagePath="/astrology" variant="astro" />
                </div>
                <div className="hidden lg:grid lg:grid-cols-2 gap-6 items-start">
                  <div className="flex justify-center">
                    <DynamicAdSlot code="AS05" section="astro" astroModule="kundli" pagePath="/astrology" variant="astro" />
                  </div>
                  <div className="flex justify-center">
                    <DynamicAdSlot code="AS06" section="astro" astroModule="kundli" pagePath="/astrology" variant="astro" />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* =================================================================
            TAB 2: DAILY PANCHANG, MUHURAT & CHOGHADIYA
        ================================================================= */}
        {activeTab === "panchang" && (
          <div className="space-y-8">
            <section className="rounded-2xl border border-[#D4AF37]/25 bg-white/80 p-6 sm:p-8 space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="font-[var(--font-heading)] text-2xl font-bold text-[#3B2600]">
                    Drik Sidereal Panchang & Shubh Muhurat
                  </h2>
                  <p className="text-xs text-[#7C5C2B] mt-1">
                    Select any date and Indian city for Tithi, Nakshatra, Yoga, Karana, Rahu Kaal & 16-slot Choghadiya.
                  </p>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void fetchPanchang(panchangDate, panchangCityIdx);
                  }}
                  className="flex flex-wrap items-end gap-3"
                >
                  <div>
                    <label className="block text-[11px] text-[#7C5C2B] mb-1">Date</label>
                    <input
                      type="date"
                      value={panchangDate}
                      onChange={(e) => setPanchangDate(e.target.value)}
                      className="rounded-lg px-3 py-2 text-xs bg-[#FFFDF7] border border-[#D4AF37]/30 text-[#3B2600]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#7C5C2B] mb-1">Location</label>
                    <select
                      value={panchangCityIdx}
                      onChange={(e) => setPanchangCityIdx(Number(e.target.value))}
                      className="rounded-lg px-3 py-2 text-xs bg-[#FFFDF7] border border-[#D4AF37]/30 text-[#3B2600]"
                    >
                      {CITY_PRESETS.map((c, idx) => (
                        <option key={c.name} value={idx}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={loadingPanchang}
                    className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-gradient-to-r from-[#B8860B] to-[#D4AF37]"
                  >
                    {loadingPanchang ? "Loading..." : "Update Panchang"}
                  </button>
                </form>
              </div>
            </section>

            {panchang && (
              <>
                <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="rounded-2xl border p-5 bg-white/80 border-[#D4AF37]/35 space-y-1">
                    <span className="text-[11px] uppercase tracking-wider text-[#7C5C2B]">Tithi & Paksha</span>
                    <p className="text-lg font-bold text-[#8B5E00]">{panchang.tithi}</p>
                    <p className="text-xs text-[#5C3D0E]">{panchang.paksha} · {panchang.hinduMonth}</p>
                    <div className="w-full h-1.5 rounded-full bg-[#D4AF37]/20 mt-2 overflow-hidden">
                      <div className="h-full bg-[#B8860B]" style={{ width: `${panchang.tithiProgressPct}%` }} />
                    </div>
                  </div>
                  <div className="rounded-2xl border p-5 bg-white/80 border-[#D4AF37]/25 space-y-1">
                    <span className="text-[11px] uppercase tracking-wider text-[#7C5C2B]">Nakshatra · Yoga · Karana</span>
                    <p className="text-lg font-bold text-[#3B2600]">{panchang.nakshatra} (Pada {panchang.nakshatraPada})</p>
                    <p className="text-xs text-[#5C3D0E]">Yoga: {panchang.yoga} · Karana: {panchang.karana}</p>
                  </div>
                  <div className="rounded-2xl border p-5 bg-white/80 border-[#D4AF37]/25 space-y-1">
                    <span className="text-[11px] uppercase tracking-wider text-[#7C5C2B]">Vara & Samvat</span>
                    <p className="text-lg font-bold text-[#3B2600]">{panchang.vara}</p>
                    <p className="text-xs text-[#5C3D0E]">Lord: {panchang.varaLord}</p>
                    <p className="text-xs font-mono text-[#8B5E00]">Vikram {panchang.vikramSamvat} · Shaka {panchang.shakaSamvat}</p>
                  </div>
                  <div className="rounded-2xl border p-5 bg-white/80 border-[#D4AF37]/25 space-y-1">
                    <span className="text-[11px] uppercase tracking-wider text-[#7C5C2B]">Sun & Moon Almanac</span>
                    <p className="text-xs text-[#3B2600] flex items-center gap-1.5">
                      <Sun size={13} className="text-[#B8860B]" />
                      Sunrise {panchang.sunrise} · Sunset {panchang.sunset}
                    </p>
                    <p className="text-xs text-[#3B2600] flex items-center gap-1.5">
                      <Moon size={13} className="text-[#8B5E00]" />
                      Moonrise {panchang.moonrise} · Moonset {panchang.moonset}
                    </p>
                    <p className="text-[11px] text-[#7C5C2B]">Sun: {panchang.sunSign} · Moon: {panchang.moonSign}</p>
                  </div>
                </section>

                <div className="rounded-2xl border border-[#D4AF37]/30 bg-white/80 p-5 text-sm text-[#3B2600]">
                  <strong className="text-[#8B5E00]">Daily Almanac Note ({panchang.place}): </strong>
                  {panchang.dailyGuidance}
                </div>

                <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="rounded-2xl border border-[#D4AF37]/25 bg-white/80 p-6 space-y-3">
                    <h3 className="font-[var(--font-heading)] text-lg font-bold text-[#15803D]">
                      Shubh Muhurat (Auspicious Timings)
                    </h3>
                    <div className="space-y-2.5">
                      {panchang.auspiciousWindows.map((w) => (
                        <div key={w.name} className="p-3.5 rounded-xl bg-[#FFFDF7] border border-emerald-600/20 flex items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold text-[#3B2600]">{w.name}</p>
                            <p className="text-xs text-[#7C5C2B]">{w.note}</p>
                          </div>
                          <span className="font-mono text-xs font-bold text-[#15803D] whitespace-nowrap">{w.window}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-[#D4AF37]/25 bg-white/80 p-6 space-y-3">
                    <h3 className="font-[var(--font-heading)] text-lg font-bold text-[#B91C1C]">
                      Ashubh Kaal (Inauspicious Windows to Avoid)
                    </h3>
                    <div className="space-y-2.5">
                      {panchang.inauspiciousWindows.map((w) => (
                        <div key={w.name} className="p-3.5 rounded-xl bg-[#FFFDF7] border border-rose-600/20 flex items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold text-[#3B2600]">{w.name}</p>
                            <p className="text-xs text-[#7C5C2B]">{w.note}</p>
                          </div>
                          <span className="font-mono text-xs font-bold text-[#B91C1C] whitespace-nowrap">{w.window}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>

                <div className="hidden md:flex justify-center">
                  <DynamicAdSlot code="AS04" section="astro" astroModule="panchang" pagePath="/astro/panchang" variant="astro" />
                </div>
                <div className="md:hidden flex justify-center">
                  <DynamicAdSlot code="AS-M02" section="astro" astroModule="panchang" pagePath="/astro/panchang" variant="astro" />
                </div>

                <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {[
                    { title: "Daytime Choghadiya (Sunrise to Sunset)", slots: panchang.dayChoghadiya },
                    { title: "Nighttime Choghadiya (Sunset to Sunrise)", slots: panchang.nightChoghadiya },
                  ].map((block) => (
                    <div key={block.title} className="rounded-2xl border border-[#D4AF37]/25 bg-white/80 p-6 space-y-4">
                      <h3 className="font-[var(--font-heading)] text-lg font-bold text-[#8B5E00]">{block.title}</h3>
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-[#D4AF37]/20 text-left text-[#7C5C2B] uppercase">
                              <th className="py-2">Muhurat</th>
                              <th className="py-2">Window</th>
                              <th className="py-2">Planet</th>
                              <th className="py-2 text-right">Quality</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#D4AF37]/15">
                            {block.slots.map((s, idx) => (
                              <tr key={`${s.period}-${idx}`}>
                                <td className="py-2 font-semibold text-[#3B2600]">{s.period}</td>
                                <td className="py-2 font-mono text-[#5C3D0E] tabular-nums">{s.start} – {s.end}</td>
                                <td className="py-2 text-[#7C5C2B]">{s.rulingPlanet}</td>
                                <td
                                  className={`py-2 text-right font-semibold ${
                                    s.nature === "Auspicious"
                                      ? "text-[#15803D]"
                                      : s.nature === "Neutral"
                                      ? "text-[#8B5E00]"
                                      : "text-[#B91C1C]"
                                  }`}
                                >
                                  {s.nature}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </section>
              </>
            )}
          </div>
        )}

        {/* =================================================================
            TAB 3: KUNDALI MATCHING (36-POINT ASHTAKOOTA GUNA MILAN)
        ================================================================= */}
        {activeTab === "matching" && (
          <div className="space-y-8">
            <form
              onSubmit={handleComputeMatch}
              className="rounded-2xl border border-[#D4AF37]/25 bg-white/80 p-6 sm:p-8 space-y-6"
            >
              <div>
                <h2 className="font-[var(--font-heading)] text-2xl font-bold text-[#3B2600]">
                  Ashtakoota Kundali Matching (36 Guna Milan) & Manglik Audit
                </h2>
                <p className="text-xs text-[#7C5C2B] mt-1">
                  Enter birth details of both partners to compute all 8 Koots (Varna through Nadi), Bhakoot & Manglik Dosha balance.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="p-5 rounded-xl bg-[#FFFDF7] border border-[#D4AF37]/25 space-y-3">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-[#8B5E00]">Partner 1 · Groom (Var)</h3>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-[#7C5C2B] mb-1">Full Name</label>
                      <input
                        type="text"
                        required
                        value={boyName}
                        onChange={(e) => setBoyName(e.target.value)}
                        className="w-full rounded-lg px-3 py-2 text-xs bg-white border border-[#D4AF37]/30 text-[#3B2600]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#7C5C2B] mb-1">Birth City</label>
                      <select
                        value={boyCityIdx}
                        onChange={(e) => setBoyCityIdx(Number(e.target.value))}
                        className="w-full rounded-lg px-3 py-2 text-xs bg-white border border-[#D4AF37]/30 text-[#3B2600]"
                      >
                        {CITY_PRESETS.map((c, i) => (
                          <option key={c.name} value={i}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#7C5C2B] mb-1">Birth Date</label>
                      <input
                        type="date"
                        required
                        value={boyDate}
                        onChange={(e) => setBoyDate(e.target.value)}
                        className="w-full rounded-lg px-3 py-2 text-xs bg-white border border-[#D4AF37]/30 text-[#3B2600]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#7C5C2B] mb-1">Birth Time</label>
                      <input
                        type="time"
                        required
                        value={boyTime}
                        onChange={(e) => setBoyTime(e.target.value)}
                        className="w-full rounded-lg px-3 py-2 text-xs bg-white border border-[#D4AF37]/30 text-[#3B2600]"
                      />
                    </div>
                  </div>
                </div>

                <div className="p-5 rounded-xl bg-[#FFFDF7] border border-[#D4AF37]/25 space-y-3">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-[#8B5E00]">Partner 2 · Bride (Vadhu)</h3>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-[#7C5C2B] mb-1">Full Name</label>
                      <input
                        type="text"
                        required
                        value={girlName}
                        onChange={(e) => setGirlName(e.target.value)}
                        className="w-full rounded-lg px-3 py-2 text-xs bg-white border border-[#D4AF37]/30 text-[#3B2600]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#7C5C2B] mb-1">Birth City</label>
                      <select
                        value={girlCityIdx}
                        onChange={(e) => setGirlCityIdx(Number(e.target.value))}
                        className="w-full rounded-lg px-3 py-2 text-xs bg-white border border-[#D4AF37]/30 text-[#3B2600]"
                      >
                        {CITY_PRESETS.map((c, i) => (
                          <option key={c.name} value={i}>{c.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#7C5C2B] mb-1">Birth Date</label>
                      <input
                        type="date"
                        required
                        value={girlDate}
                        onChange={(e) => setGirlDate(e.target.value)}
                        className="w-full rounded-lg px-3 py-2 text-xs bg-white border border-[#D4AF37]/30 text-[#3B2600]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#7C5C2B] mb-1">Birth Time</label>
                      <input
                        type="time"
                        required
                        value={girlTime}
                        onChange={(e) => setGirlTime(e.target.value)}
                        className="w-full rounded-lg px-3 py-2 text-xs bg-white border border-[#D4AF37]/30 text-[#3B2600]"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={loadingMatch}
                  className="px-6 py-3 rounded-lg font-semibold text-sm text-white bg-gradient-to-r from-[#B8860B] to-[#D4AF37]"
                >
                  {loadingMatch ? "Computing Ashtakoota..." : "Match Kundali (36 Gunas)"}
                </button>
              </div>
            </form>

            {matchResult && (
              <div className="space-y-6">
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-4 rounded-2xl border border-[#D4AF37]/35 bg-white/85 p-6 flex flex-col justify-between space-y-4">
                    <div>
                      <span className="text-xs uppercase tracking-wider text-[#7C5C2B]">Guna Milan Score</span>
                      <p className="text-4xl font-bold font-mono text-[#8B5E00] mt-1 tabular-nums">
                        {matchResult.totalScore} / {matchResult.maxScore}
                      </p>
                      <p className="text-sm font-semibold text-[#15803D] mt-1">{matchResult.compatibilityTier}</p>
                    </div>
                    <p className="text-xs text-[#5C3D0E] leading-relaxed">{matchResult.recommendation}</p>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-[#D4AF37]/35 bg-[#FFF9E8] text-xs font-semibold text-[#3B2600]"
                    >
                      <Printer size={14} /> Print Match Report
                    </button>
                  </div>

                  <div className="lg:col-span-8 rounded-2xl border border-[#D4AF37]/25 bg-white/85 p-6 space-y-4">
                    <div className="grid sm:grid-cols-2 gap-4 text-xs">
                      <div className="p-4 rounded-xl bg-[#FFFDF7] border border-[#D4AF37]/20 space-y-1">
                        <span className="text-[#7C5C2B]">Var · {matchResult.boyProfile.fullName}</span>
                        <p className="font-bold text-[#3B2600] text-sm">
                          {matchResult.boyProfile.moonSign} · {matchResult.boyProfile.nakshatra} (P{matchResult.boyProfile.pada})
                        </p>
                        <p className="text-[#5C3D0E]">
                          Lagna: {matchResult.boyProfile.ascendant} · Manglik: {matchResult.boyProfile.manglik ? "Yes" : "No"}
                        </p>
                      </div>
                      <div className="p-4 rounded-xl bg-[#FFFDF7] border border-[#D4AF37]/20 space-y-1">
                        <span className="text-[#7C5C2B]">Vadhu · {matchResult.girlProfile.fullName}</span>
                        <p className="font-bold text-[#3B2600] text-sm">
                          {matchResult.girlProfile.moonSign} · {matchResult.girlProfile.nakshatra} (P{matchResult.girlProfile.pada})
                        </p>
                        <p className="text-[#5C3D0E]">
                          Lagna: {matchResult.girlProfile.ascendant} · Manglik: {matchResult.girlProfile.manglik ? "Yes" : "No"}
                        </p>
                      </div>
                    </div>

                    <div
                      className={`p-4 rounded-xl border text-xs ${
                        matchResult.manglikAnalysis.doshaCompatible
                          ? "bg-emerald-50 border-emerald-200 text-[#15803D]"
                          : "bg-amber-50 border-amber-200 text-[#92400E]"
                      }`}
                    >
                      <strong>Manglik & Dosha Audit:</strong> {matchResult.manglikAnalysis.note}{" "}
                      · Nadi Dosha: {matchResult.nadiDoshaPresent ? "Present" : "Clear"}{" "}
                      · Bhakoot Dosha: {matchResult.bhakootDoshaPresent ? "Present" : "Clear"}
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-[#D4AF37]/20 text-left text-[#7C5C2B] uppercase">
                            <th className="py-2">Koot</th>
                            <th className="py-2">Var</th>
                            <th className="py-2">Vadhu</th>
                            <th className="py-2">Verdict</th>
                            <th className="py-2 text-right">Points</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#D4AF37]/15">
                          {matchResult.koots.map((k) => (
                            <tr key={k.koot}>
                              <td className="py-2.5 font-semibold text-[#3B2600]">{k.koot}</td>
                              <td className="py-2.5 text-[#5C3D0E]">{k.boyTrait}</td>
                              <td className="py-2.5 text-[#5C3D0E]">{k.girlTrait}</td>
                              <td className="py-2.5 text-[#7C5C2B]">{k.verdict}</td>
                              <td className="py-2.5 text-right font-mono font-bold text-[#8B5E00] tabular-nums">
                                {k.obtainedPoints} / {k.maxPoints}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </section>
              </div>
            )}
          </div>
        )}

        {/* =================================================================
            TAB 4: HOROSCOPE / RASHIFAL WITH PNG ZODIAC ICONS
        ================================================================= */}
        {activeTab === "horoscope" && (
          <div className="space-y-8">
            <section className="rounded-2xl border border-[#D4AF37]/25 bg-white/80 p-6 sm:p-8 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-[var(--font-heading)] text-2xl font-bold text-[#3B2600]">
                    Vedic Moon-Sign Rashifal & Zodiac Predictions
                  </h2>
                  <p className="text-xs text-[#7C5C2B] mt-1">
                    Select any Rashi icon below or open its dedicated Zodiac profile page.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-[#FFF9E8] border border-[#D4AF37]/30">
                    {(["daily", "weekly", "monthly"] as const).map((period) => (
                      <button
                        key={period}
                        type="button"
                        onClick={() => {
                          setHoroscopePeriod(period);
                          void fetchHoroscopes(period);
                        }}
                        className={`px-4 py-2 rounded-lg text-xs font-semibold capitalize transition ${
                          horoscopePeriod === period
                            ? "bg-[#B8860B] text-white"
                            : "text-[#5C3D0E] hover:text-[#3B2600]"
                        }`}
                      >
                        {period}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate("/astro/zodiac")}
                    className="px-3.5 py-2 rounded-xl border border-[#D4AF37]/30 bg-white text-xs font-semibold text-[#8B5E00] hover:bg-[#D4AF37]/10"
                  >
                    Zodiac Directory →
                  </button>
                </div>
              </div>

              {/* 12 RASHIS PNG ICON GRID */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {horoscopes.map((h) => {
                  const selected = h.signIndex === selectedSignIdx;
                  return (
                    <button
                      key={h.signIndex}
                      type="button"
                      onClick={() => setSelectedSignIdx(h.signIndex)}
                      className={`p-3 rounded-2xl border text-left transition flex items-center gap-3 ${
                        selected
                          ? "bg-[#D4AF37]/20 border-[#B8860B] shadow-sm"
                          : "bg-white/70 border-[#D4AF37]/20 hover:bg-[#D4AF37]/10"
                      }`}
                    >
                      <img
                        src={h.image}
                        alt={h.signName}
                        className="w-12 h-12 rounded-xl object-cover border border-[#D4AF37]/30 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#3B2600] truncate">{h.signName}</p>
                        <p className="text-[11px] text-[#8B5E00] truncate">{h.sanskritName}</p>
                        <p className="text-[10px] text-[#7C5C2B] font-mono">{h.overallScore}% Harmony</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {loadingHoroscope && (
              <div className="p-8 text-center text-sm text-[#7C5C2B]">Computing Gochar planetary transits...</div>
            )}

            {selectedHoroscope && !loadingHoroscope && (
              <section className="rounded-2xl border border-[#D4AF37]/35 bg-white/85 p-6 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#D4AF37]/20 pb-5">
                  <div className="flex items-center gap-4">
                    <img
                      src={selectedHoroscope.image}
                      alt={selectedHoroscope.signName}
                      className="w-20 h-20 rounded-2xl object-cover border border-[#D4AF37]/35 shadow-sm shrink-0"
                    />
                    <div>
                      <span className="text-xs font-mono uppercase tracking-wider text-[#8B5E00]">
                        {selectedHoroscope.periodLabel} · {selectedHoroscope.dateRange}
                      </span>
                      <h3 className="font-[var(--font-heading)] text-2xl sm:text-3xl font-bold text-[#3B2600] mt-1">
                        {selectedHoroscope.signName} ({selectedHoroscope.sanskritName} · {selectedHoroscope.rashiHindi})
                      </h3>
                      <p className="text-xs text-[#7C5C2B] mt-1">
                        Ruling Lord: {selectedHoroscope.lord} · Element: {selectedHoroscope.element} · Modality: {selectedHoroscope.modality}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <span className="text-xs text-[#7C5C2B] block">Harmony Index</span>
                      <span className="text-3xl font-bold font-mono text-[#15803D] tabular-nums">
                        {selectedHoroscope.overallScore}/100
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(`/astro/zodiac/${selectedHoroscope.slug}`)}
                      className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#B8860B] to-[#D4AF37] text-white text-xs font-semibold hover:opacity-95 whitespace-nowrap"
                    >
                      Open {selectedHoroscope.signName} Page →
                    </button>
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-[#FFF9E8] border border-[#D4AF37]/30 text-xs sm:text-sm text-[#8B5E00]">
                  <strong>Live Transit Note:</strong> {selectedHoroscope.transitHighlight}
                </div>

                <p className="text-sm sm:text-base text-[#3B2600] leading-relaxed">
                  {selectedHoroscope.overview}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  <div className="p-5 rounded-xl bg-[#FFFDF7] border border-[#D4AF37]/20 space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#8B5E00]">Career & Finance</h4>
                    <p className="text-xs sm:text-sm text-[#5C3D0E] leading-relaxed">{selectedHoroscope.careerFinance}</p>
                  </div>
                  <div className="p-5 rounded-xl bg-[#FFFDF7] border border-[#D4AF37]/20 space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#8B5E00]">Love & Family</h4>
                    <p className="text-xs sm:text-sm text-[#5C3D0E] leading-relaxed">{selectedHoroscope.loveRelationships}</p>
                  </div>
                  <div className="p-5 rounded-xl bg-[#FFFDF7] border border-[#D4AF37]/20 space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#8B5E00]">Health & Vitality</h4>
                    <p className="text-xs sm:text-sm text-[#5C3D0E] leading-relaxed">{selectedHoroscope.healthVitality}</p>
                  </div>
                </div>

                {selectedHoroscope.planetInfluences && selectedHoroscope.planetInfluences.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#8B5E00]">
                      Planetary Transit Influences
                    </h4>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {selectedHoroscope.planetInfluences.map((pi, i) => (
                        <div key={i} className="p-3.5 rounded-xl bg-[#FFF9E8]/70 border border-[#D4AF37]/20 text-xs space-y-1">
                          <div className="flex items-center justify-between font-bold text-[#3B2600]">
                            <span>{pi.name} · {pi.title}</span>
                            <span className="text-[#8B5E00]">{pi.strength}</span>
                          </div>
                          <p className="text-[#5C3D0E] leading-relaxed">{pi.message}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 pt-2">
                  <div className="p-3.5 rounded-xl bg-[#FFFDF7] border border-[#D4AF37]/20">
                    <span className="text-[11px] text-[#7C5C2B] block">Lucky Colour</span>
                    <span className="text-xs font-bold text-[#3B2600]">{selectedHoroscope.luckyColor}</span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#FFFDF7] border border-[#D4AF37]/20">
                    <span className="text-[11px] text-[#7C5C2B] block">Lucky Number</span>
                    <span className="text-xs font-bold font-mono text-[#8B5E00]">{selectedHoroscope.luckyNumber}</span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#FFFDF7] border border-[#D4AF37]/20">
                    <span className="text-[11px] text-[#7C5C2B] block">Gemstone</span>
                    <span className="text-xs font-bold text-[#3B2600]">{selectedHoroscope.luckyGemstone}</span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#FFFDF7] border border-[#D4AF37]/20">
                    <span className="text-[11px] text-[#7C5C2B] block">Metal</span>
                    <span className="text-xs font-bold text-[#3B2600]">{selectedHoroscope.luckyMetal}</span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#FFFDF7] border border-[#D4AF37]/20">
                    <span className="text-[11px] text-[#7C5C2B] block">Direction</span>
                    <span className="text-xs font-bold text-[#3B2600]">{selectedHoroscope.luckyDirection}</span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#FFFDF7] border border-[#D4AF37]/20">
                    <span className="text-[11px] text-[#7C5C2B] block">Aksharas (Names)</span>
                    <span className="text-xs font-bold text-[#3B2600]">
                      {(selectedHoroscope.nameInitials || []).slice(0, 5).join(", ")}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#FFFDF7] border border-[#D4AF37]/20">
                    <span className="text-[11px] text-[#7C5C2B] block">Vedic Mantra</span>
                    <span className="text-xs font-semibold text-[#8B5E00]">{selectedHoroscope.mantra}</span>
                  </div>
                </div>
              </section>
            )}
          </div>
        )}

        {/* AS08 BOTTOM / AS-M04 MOBILE LOWER */}
        <div className="hidden md:flex justify-center pt-2">
          <DynamicAdSlot code="AS08" section="astro" astroModule={activeTab} pagePath="/astrology" variant="astro" />
        </div>
        <div className="md:hidden flex justify-center pt-2">
          <DynamicAdSlot code="AS-M04" section="astro" astroModule={activeTab} pagePath="/astrology" variant="astro" />
        </div>
      </main>
    </div>
  );
}

// ============================================================================
// DEDICATED /astro/zodiac INDEX PAGE (#FFF9E8 / #3B2600 / #D4AF37 + PNG ICONS)
// ============================================================================
export function ZodiacIndexPage() {
  const { navigate } = useApp();
  const [zodiacs, setZodiacs] = useState<ZodiacProfileRecord[]>([]);
  const [horoscopes, setHoroscopes] = useState<HoroscopeForecast[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/astrology/zodiacs")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json) return;
        setZodiacs(json.zodiacs || []);
        setHoroscopes(json.horoscopes || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // --- SEO METADATA FOR ZODIAC INDEX PAGE ---
  useEffect(() => {
    const baseUrl = "https://nationpathindia.com";
    applySeoMetadata(
      {
        title: "Zodiac Signs (12 Vedic Rashis) — NationPath Astro",
        description: "Explore complete Vedic traits, Sanskrit Rashi names, ruling Grahas, Akshara syllables, lucky gemstones, and live Gochar Rashifal for all 12 signs.",
        canonicalPath: "/astro/zodiac",
        ogType: "website",
        siteName: "NationPath Astro",
        themeColor: "#D4AF37",
        jsonLd: {
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: "12 Vedic Zodiac Signs",
          url: `${baseUrl}/astro/zodiac`,
          description: "Complete directory of all 12 Vedic zodiac signs (Rashis) with traits, ruling planets, and daily horoscopes.",
          inLanguage: "en-IN",
        },
        lang: "en",
      },
      undefined,
      false
    );
  }, []);

  return (
    <main className="min-h-screen bg-[#FFF9E8] px-4 py-10 text-[#3B2600]">
      <div className="mx-auto max-w-5xl space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => navigate("/astrology")}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8B5E00] hover:underline"
            >
              <ArrowLeft size={14} /> Back to Kundli & Jyotish Suite
            </button>
            <h1 className="font-[var(--font-heading)] text-3xl sm:text-4xl font-bold">
              Zodiac Signs (12 Vedic Rashis)
            </h1>
            <p className="text-sm text-[#5C3D0E] max-w-2xl">
              Explore complete Vedic traits, Sanskrit Rashi names, ruling Grahas, Akshara syllables, lucky gemstones, and live Gochar Rashifal for all 12 signs.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate("/astro/panchang")}
              className="px-3.5 py-2 rounded-xl border border-[#D4AF37]/30 bg-white/80 text-xs font-semibold hover:bg-[#D4AF37]/10"
            >
              Daily Panchang
            </button>
            <button
              type="button"
              onClick={() => navigate("/astro/matching")}
              className="px-3.5 py-2 rounded-xl border border-[#D4AF37]/30 bg-white/80 text-xs font-semibold hover:bg-[#D4AF37]/10"
            >
              Kundali Matching
            </button>
          </div>
        </div>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
            {ZODIAC_SLUGS.map((s) => (
              <div
                key={s}
                className="h-32 rounded-2xl border border-[#D4AF37]/20 bg-white/70 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
            {(zodiacs.length ? zodiacs : ZODIAC_SLUGS.map((s, i) => ({
              slug: s,
              signIndex: i,
              signName: s,
              sanskritName: "",
              rashiHindi: "",
              image: `/zodiac/${s}.webp`,
              dates: "",
              element: "",
              modality: "",
              rulingPlanet: "",
              description: "",
              personality: "",
              strengths: [],
              weaknesses: [],
              luckyColor: "",
              luckyNumber: "",
              luckyDay: "",
              gemstone: "",
              metal: "",
              mantra: "",
              nameInitials: [],
            }))).map((z) => {
              const daily = horoscopes.find((h) => h.slug === z.slug);
              return (
                <button
                  key={z.slug}
                  type="button"
                  onClick={() => navigate(`/astro/zodiac/${z.slug}`)}
                  className="rounded-2xl border border-[#D4AF37]/20 bg-white/70 p-4 text-left capitalize hover:bg-[#D4AF37]/10 transition flex items-start gap-4"
                >
                  <img
                    src={z.image || `/zodiac/${z.slug}.webp`}
                    alt={z.signName}
                    className="w-16 h-16 rounded-xl object-cover border border-[#D4AF37]/30 shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-lg font-bold text-[#3B2600]">{z.signName}</h2>
                      <ArrowRight size={14} className="text-[#8B5E00] shrink-0" />
                    </div>
                    <p className="text-xs font-semibold text-[#8B5E00]">
                      {z.sanskritName} {z.rashiHindi ? `· ${z.rashiHindi}` : ""}
                    </p>
                    <p className="text-[11px] text-[#7C5C2B]">
                      {z.element} · {z.rulingPlanet} · {z.dates}
                    </p>
                    {daily && (
                      <p className="text-[11px] text-[#5C3D0E] line-clamp-2 pt-0.5 normal-case">
                        {daily.transitHighlight}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <div className="hidden md:flex justify-center pt-2">
          <DynamicAdSlot code="AS08" section="astro" astroModule="zodiac" pagePath="/astro/zodiac" variant="astro" />
        </div>
        <div className="md:hidden flex justify-center pt-2">
          <DynamicAdSlot code="AS-M04" section="astro" astroModule="zodiac" pagePath="/astro/zodiac" variant="astro" />
        </div>
      </div>
    </main>
  );
}

// ============================================================================
// DEDICATED /astro/zodiac/:sign & /astro/horoscope/:sign DETAIL PAGE
// ============================================================================
export function ZodiacSignDetailPage({ sign }: { sign: string }) {
  const { navigate } = useApp();
  const [zodiac, setZodiac] = useState<ZodiacProfileRecord | null>(null);
  const [daily, setDaily] = useState<HoroscopeForecast | null>(null);
  const [weekly, setWeekly] = useState<HoroscopeForecast | null>(null);
  const [monthly, setMonthly] = useState<HoroscopeForecast | null>(null);
  const [allZodiacs, setAllZodiacs] = useState<ZodiacProfileRecord[]>([]);
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly">("daily");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/astrology/zodiacs/${encodeURIComponent(sign.toLowerCase())}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json) return;
        setZodiac(json.zodiac || null);
        setDaily(json.daily || null);
        setWeekly(json.weekly || null);
        setMonthly(json.monthly || null);
        setAllZodiacs(json.allZodiacs || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sign]);

  // --- SEO METADATA FOR ZODIAC SIGN DETAIL PAGE ---
  useEffect(() => {
    const baseUrl = "https://nationpathindia.com";
    if (!zodiac) {
      applySeoMetadata(
        {
          title: "Zodiac Sign Not Found — NationPath Astro",
          description: "The requested Vedic zodiac sign could not be found. Browse all 12 zodiac signs.",
          canonicalPath: `/astro/zodiac/${encodeURIComponent(sign)}`,
          noIndex: true,
          ogType: "website",
          siteName: "NationPath Astro",
          themeColor: "#D4AF37",
          lang: "en",
        },
        undefined,
        false
      );
      return;
    }
    const personality = zodiac.personality || zodiac.description || "";
    applySeoMetadata(
      {
        title: `${zodiac.signName} (${zodiac.sanskritName}) — Daily Rashifal & Vedic Traits`,
        description: `${personality} Explore ${zodiac.signName} traits, ruling planet ${zodiac.rulingPlanet}, gemstone ${zodiac.gemstone}, lucky day ${zodiac.luckyDay}, and daily horoscope.`,
        canonicalPath: `/astro/zodiac/${zodiac.slug}`,
        ogType: "website",
        ogImage: zodiac.image,
        siteName: "NationPath Astro",
        themeColor: "#D4AF37",
        jsonLd: [
          {
            "@context": "https://schema.org",
            "@type": "WebPage",
            name: `${zodiac.signName} — Vedic Zodiac Profile`,
            url: `${baseUrl}/astro/zodiac/${zodiac.slug}`,
            description: personality,
            inLanguage: "en-IN",
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: baseUrl },
              { "@type": "ListItem", position: 2, name: "Astrology", item: `${baseUrl}/astro/zodiac` },
              { "@type": "ListItem", position: 3, name: zodiac.signName, item: `${baseUrl}/astro/zodiac/${zodiac.slug}` },
            ],
          },
        ],
        lang: "en",
      },
      undefined,
      false
    );
  }, [zodiac, sign]);

  const activeForecast = period === "weekly" ? weekly : period === "monthly" ? monthly : daily;

  if (loading) {
    return (
      <main className="min-h-screen bg-[#FFF9E8] px-4 py-10 text-[#3B2600]">
        <div className="mx-auto max-w-5xl space-y-6">
          <div className="h-40 rounded-2xl border border-[#D4AF37]/20 bg-white/70 animate-pulse" />
          <div className="h-64 rounded-2xl border border-[#D4AF37]/20 bg-white/70 animate-pulse" />
        </div>
      </main>
    );
  }

  if (!zodiac) {
    return (
      <main className="min-h-screen bg-[#FFF9E8] px-4 py-16 text-[#3B2600]">
        <div className="mx-auto max-w-xl text-center space-y-4">
          <h1 className="text-2xl font-bold">Zodiac sign not found</h1>
          <button
            type="button"
            onClick={() => navigate("/astro/zodiac")}
            className="px-5 py-2.5 rounded-xl bg-[#B8860B] text-white text-sm font-semibold"
          >
            Browse All 12 Zodiac Signs
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#FFF9E8] px-4 py-10 text-[#3B2600]">
        <div className="mx-auto max-w-5xl space-y-8">
          <Breadcrumbs
            items={[
              { label: "Home", href: "/" },
              { label: "Astrology", href: "/astro/zodiac" },
              { label: zodiac.signName },
            ]}
            className="text-[#8B5E00]"
          />
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-semibold text-[#8B5E00]">
          <button
            type="button"
            onClick={() => navigate("/astro/zodiac")}
            className="inline-flex items-center gap-1.5 hover:underline"
          >
            <ArrowLeft size={14} /> All 12 Zodiac Signs
          </button>
          <button
            type="button"
            onClick={() => navigate("/astrology")}
            className="hover:underline"
          >
            Open Full Kundli & Dasha Engine →
          </button>
        </div>

        {/* HERO SIGN CARD */}
        <section className="rounded-2xl border border-[#D4AF37]/30 bg-white/80 p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center gap-6">
          <img
            src={zodiac.image}
            alt={zodiac.signName}
            className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl object-cover border border-[#D4AF37]/40 shadow-sm shrink-0"
          />
          <div className="space-y-2 flex-1">
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#8B5E00]">
              {zodiac.dates} · {zodiac.element} Sign · {zodiac.modality}
            </span>
            <h1 className="font-[var(--font-heading)] text-3xl sm:text-4xl font-bold text-[#3B2600]">
              {zodiac.signName} ({zodiac.sanskritName} · {zodiac.rashiHindi})
            </h1>
            <p className="text-sm text-[#5C3D0E] leading-relaxed">{zodiac.personality || zodiac.description}</p>
            <div className="flex flex-wrap gap-4 pt-1 text-xs text-[#7C5C2B]">
              <span><strong>Ruling Planet:</strong> {zodiac.rulingPlanet}</span>
              <span><strong>Gemstone:</strong> {zodiac.gemstone}</span>
              <span><strong>Lucky Day:</strong> {zodiac.luckyDay}</span>
              <span><strong>Mantra:</strong> {zodiac.mantra}</span>
            </div>
          </div>
        </section>

        {/* TRAITS & NAME AKSHARAS */}
        <section className="grid md:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-[#D4AF37]/20 bg-white/70 p-5 space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#8B5E00]">Core Strengths</h2>
            <p className="text-sm text-[#3B2600]">{zodiac.strengths.join(" · ")}</p>
          </div>
          <div className="rounded-2xl border border-[#D4AF37]/20 bg-white/70 p-5 space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#8B5E00]">Growth Areas</h2>
            <p className="text-sm text-[#3B2600]">{zodiac.weaknesses.join(" · ")}</p>
          </div>
          <div className="rounded-2xl border border-[#D4AF37]/20 bg-white/70 p-5 space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#8B5E00]">Vedic Name Syllables</h2>
            <p className="text-sm font-semibold text-[#3B2600]">{zodiac.nameInitials.join(" · ")}</p>
          </div>
        </section>

        {/* HOROSCOPE FORECAST TABS */}
        {activeForecast && (
          <section className="rounded-2xl border border-[#D4AF37]/30 bg-white/80 p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#D4AF37]/20 pb-4">
              <div>
                <h2 className="font-[var(--font-heading)] text-2xl font-bold text-[#3B2600]">
                  {zodiac.signName} Rashifal Forecast
                </h2>
                <p className="text-xs text-[#7C5C2B]">{activeForecast.periodLabel} · {activeForecast.transitHighlight}</p>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-xl bg-[#FFF9E8] border border-[#D4AF37]/30">
                {(["daily", "weekly", "monthly"] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPeriod(p)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold capitalize transition ${
                      period === p
                        ? "bg-[#B8860B] text-white"
                        : "text-[#5C3D0E] hover:bg-[#D4AF37]/10"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-sm sm:text-base text-[#3B2600] leading-relaxed">{activeForecast.overview}</p>

            <div className="grid md:grid-cols-3 gap-4">
              <div className="rounded-xl border border-[#D4AF37]/20 bg-[#FFFDF7] p-4 space-y-1.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#8B5E00]">Career & Finance</h3>
                <p className="text-xs sm:text-sm text-[#5C3D0E] leading-relaxed">{activeForecast.careerFinance}</p>
              </div>
              <div className="rounded-xl border border-[#D4AF37]/20 bg-[#FFFDF7] p-4 space-y-1.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#8B5E00]">Love & Family</h3>
                <p className="text-xs sm:text-sm text-[#5C3D0E] leading-relaxed">{activeForecast.loveRelationships}</p>
              </div>
              <div className="rounded-xl border border-[#D4AF37]/20 bg-[#FFFDF7] p-4 space-y-1.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#8B5E00]">Health & Vitality</h3>
                <p className="text-xs sm:text-sm text-[#5C3D0E] leading-relaxed">{activeForecast.healthVitality}</p>
              </div>
            </div>

            {activeForecast.planetInfluences && activeForecast.planetInfluences.length > 0 && (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {activeForecast.planetInfluences.map((pi, i) => (
                  <div key={i} className="rounded-xl border border-[#D4AF37]/20 bg-[#FFF9E8]/70 p-3.5 text-xs space-y-1">
                    <div className="flex justify-between font-bold text-[#3B2600]">
                      <span>{pi.name} · {pi.title}</span>
                      <span className="text-[#8B5E00]">{pi.strength}</span>
                    </div>
                    <p className="text-[#5C3D0E]">{pi.message}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* SWITCH TO ANOTHER SIGN */}
        {allZodiacs.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#8B5E00]">Switch Zodiac Sign</h2>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
              {allZodiacs.map((z) => (
                <button
                  key={z.slug}
                  type="button"
                  onClick={() => navigate(`/astro/zodiac/${z.slug}`)}
                  className={`rounded-2xl border p-2.5 text-center transition flex flex-col items-center gap-1 ${
                    z.slug === zodiac.slug
                      ? "border-[#B8860B] bg-[#D4AF37]/20 font-bold"
                      : "border-[#D4AF37]/20 bg-white/70 hover:bg-[#D4AF37]/10"
                  }`}
                >
                  <img
                    src={z.image}
                    alt={z.signName}
                    className="w-10 h-10 rounded-lg object-cover border border-[#D4AF37]/30"
                  />
                  <span className="text-xs">{z.signName}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        <div className="hidden md:flex justify-center pt-2">
          <DynamicAdSlot code="AS07" section="astro" astroModule="zodiac_detail" pagePath={`/astro/zodiac/${sign}`} variant="astro" />
        </div>
        <div className="md:hidden flex justify-center pt-2">
          <DynamicAdSlot code="AS-M03" section="astro" astroModule="zodiac_detail" pagePath={`/astro/zodiac/${sign}`} variant="astro" />
        </div>
      </div>
    </main>
  );
}
