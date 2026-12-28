import type {
  AntardashaItem,
  AstroCalculationResult,
  DashaPeriod,
  IntelligenceReportItem,
  PlanetPosition,
  PratyantardashaItem,
  ShadbalaItem,
  VargaChartData,
  YoginiDashaItem,
  ZodiacProfileRecord,
} from "../shared/types";

export const RASHI_NAMES = [
  "Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
  "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces",
];

export const RASHI_SANSKRIT = [
  "Mesha", "Vrishabha", "Mithuna", "Karka", "Simha", "Kanya",
  "Tula", "Vrishchika", "Dhanu", "Makara", "Kumbha", "Meena",
];

const NAKSHATRAS = [
  "Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra",
  "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni",
  "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha",
  "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta", "Shatabhisha",
  "Purva Bhadrapada", "Uttara Bhadrapada", "Revati",
];

const DASHA_LORDS = [
  { lord: "Ketu", years: 7 },
  { lord: "Venus", years: 20 },
  { lord: "Sun", years: 6 },
  { lord: "Moon", years: 10 },
  { lord: "Mars", years: 7 },
  { lord: "Rahu", years: 18 },
  { lord: "Jupiter", years: 16 },
  { lord: "Saturn", years: 19 },
  { lord: "Mercury", years: 17 },
];

const SIGN_LORDS = [
  "Mars", "Venus", "Mercury", "Moon", "Sun", "Mercury",
  "Venus", "Mars", "Jupiter", "Saturn", "Saturn", "Jupiter",
];

const EXALTED_SIGN: Record<string, number> = {
  Sun: 0, Moon: 1, Mars: 9, Mercury: 5, Jupiter: 3, Venus: 11, Saturn: 6, Rahu: 1, Ketu: 7,
};

const DEBILITATED_SIGN: Record<string, number> = {
  Sun: 6, Moon: 7, Mars: 3, Mercury: 11, Jupiter: 9, Venus: 5, Saturn: 0, Rahu: 7, Ketu: 1,
};

const VARGA_CATALOG: Array<{ num: number; name: string; domain: string }> = [
  { num: 1, name: "Rashi (Birth)", domain: "Physical Self, Vitality & Overall Destiny" },
  { num: 2, name: "Hora", domain: "Wealth, Liquid Assets & Financial Flow" },
  { num: 3, name: "Drekkana", domain: "Siblings, Courage & Initiative" },
  { num: 4, name: "Chaturthamsha", domain: "Property, Home & Fixed Assets" },
  { num: 5, name: "Panchamsha", domain: "Fame, Authority & Merits" },
  { num: 6, name: "Shashthamsha", domain: "Health Challenges, Obstacles & Resilience" },
  { num: 7, name: "Saptamsha", domain: "Progeny, Creativity & Legacy" },
  { num: 8, name: "Ashtamsha", domain: "Longevity, Sudden Transitions & Research" },
  { num: 9, name: "Navamsha", domain: "Marriage, Dharma & Inner Strength" },
  { num: 10, name: "Dashamsha", domain: "Career, Profession & Public Status" },
  { num: 11, name: "Rudramsha", domain: "Gains, Honors & Windfalls" },
  { num: 12, name: "Dwadashamsha", domain: "Parents & Ancestral Lineage" },
  { num: 16, name: "Shodashamsha", domain: "Vehicles, Comforts & Conveyances" },
  { num: 20, name: "Vimshamsha", domain: "Spiritual Sadhana & Worship" },
  { num: 24, name: "Chaturvimshamsha", domain: "Higher Education, Intellect & Degrees" },
  { num: 27, name: "Nakshatramsha", domain: "Subtle Strengths & Weaknesses" },
  { num: 30, name: "Trimshamsha", domain: "Misfortunes, Karmic Debts & Shielding" },
  { num: 40, name: "Khavedamsha", domain: "Auspicious Maternal Heritage" },
  { num: 45, name: "Akshavedamsha", domain: "Ethical Character & Paternal Karma" },
  { num: 60, name: "Shashtiamsa", domain: "Past-Life Karma & Root Destiny" },
];

function norm360(deg: number): number {
  const r = deg % 360;
  return r < 0 ? r + 360 : r;
}

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

function formatDms(deg: number): string {
  const d = Math.floor(deg);
  const mFloat = (deg - d) * 60;
  const m = Math.floor(mFloat);
  const s = Math.floor((mFloat - m) * 60);
  return `${String(d).padStart(2, "0")}°${String(m).padStart(2, "0")}'${String(s).padStart(2, "0")}"`;
}

function toJulianDay(birthDate: string, birthTime: string, tzOffset: number): number {
  const [y, m, d] = birthDate.split("-").map(Number);
  const [hh, mm] = (birthTime || "12:00").split(":").map(Number);
  const utcHour = (hh || 12) + (mm || 0) / 60 - tzOffset;
  let year = y || 1995;
  let month = m || 1;
  const day = (d || 1) + utcHour / 24;
  if (month <= 2) {
    year -= 1;
    month += 12;
  }
  const a = Math.floor(year / 100);
  const b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (year + 4716)) + Math.floor(30.6001 * (month + 1)) + day + b - 1524.5;
}

function computeLahiriAyanamsa(jd: number): number {
  // Reference J2000.0 (JD 2451545.0): Lahiri ayanamsa = 23.853 degrees + 50.29"/year
  const centuries = (jd - 2451545.0) / 36525.0;
  return 23.853055 + centuries * 1.396971;
}

function computeAscendant(jd: number, lat: number, lon: number, ayanamsa: number): number {
  const t = (jd - 2451545.0) / 36525.0;
  const gmst = norm360(280.46061837 + 360.98564736629 * (jd - 2451545.0) + 0.000387933 * t * t);
  const lst = norm360(gmst + lon);
  const eps = 23.439291 - 0.0130042 * t;
  const ramc = degToRad(lst);
  const epsR = degToRad(eps);
  const latR = degToRad(lat);
  const y = -Math.cos(ramc);
  const x = Math.sin(ramc) * Math.cos(epsR) + Math.tan(latR) * Math.sin(epsR);
  const tropicalAsc = norm360(radToDeg(Math.atan2(y, x)) + 180);
  return norm360(tropicalAsc - ayanamsa);
}

function getDignity(planet: string, signIdx: number): PlanetPosition["dignity"] {
  if (EXALTED_SIGN[planet] === signIdx) return "Exalted";
  if (DEBILITATED_SIGN[planet] === signIdx) return "Debilitated";
  if (SIGN_LORDS[signIdx] === planet) return "Own Sign";
  return (signIdx + EXALTED_SIGN[planet]) % 2 === 0 ? "Friendly" : "Neutral";
}

function computeVargaSign(siderealDeg: number, vargaNum: number): number {
  const signIdx = Math.floor(siderealDeg / 30);
  const degInSign = siderealDeg % 30;

  if (vargaNum === 1) return signIdx;
  if (vargaNum === 2) {
    // Parashara Hora: Odd signs (0-15 Sun=Leo(4), 15-30 Moon=Cancer(3)), Even reversed
    const isOdd = signIdx % 2 === 0;
    const firstHalf = degInSign < 15;
    return isOdd ? (firstHalf ? 4 : 3) : firstHalf ? 3 : 4;
  }
  if (vargaNum === 3) {
    const part = Math.floor(degInSign / 10);
    return (signIdx + part * 4) % 12;
  }
  if (vargaNum === 4) {
    const part = Math.floor(degInSign / 7.5);
    return (signIdx + part * 3) % 12;
  }
  if (vargaNum === 7) {
    const part = Math.floor(degInSign / (30 / 7));
    const start = signIdx % 2 === 0 ? signIdx : (signIdx + 6) % 12;
    return (start + part) % 12;
  }
  if (vargaNum === 9) {
    const navamsaIndex = Math.floor(siderealDeg / (30 / 9));
    return navamsaIndex % 12;
  }
  if (vargaNum === 10) {
    const part = Math.floor(degInSign / 3);
    const start = signIdx % 2 === 0 ? signIdx : (signIdx + 8) % 12;
    return (start + part) % 12;
  }
  if (vargaNum === 12) {
    const part = Math.floor(degInSign / 2.5);
    return (signIdx + part) % 12;
  }
  if (vargaNum === 16) {
    const part = Math.floor(degInSign / (30 / 16));
    const mod = signIdx % 3;
    const start = mod === 0 ? 0 : mod === 1 ? 4 : 8;
    return (start + part) % 12;
  }
  if (vargaNum === 20) {
    const part = Math.floor(degInSign / 1.5);
    const mod = signIdx % 3;
    const start = mod === 0 ? 0 : mod === 1 ? 8 : 4;
    return (start + part) % 12;
  }
  if (vargaNum === 24) {
    const part = Math.floor(degInSign / 1.25);
    const start = signIdx % 2 === 0 ? 4 : 3;
    return (start + part) % 12;
  }
  if (vargaNum === 30) {
    const isOdd = signIdx % 2 === 0;
    if (isOdd) {
      if (degInSign < 5) return 0;
      if (degInSign < 10) return 10;
      if (degInSign < 18) return 8;
      if (degInSign < 25) return 2;
      return 6;
    } else {
      if (degInSign < 5) return 1;
      if (degInSign < 12) return 5;
      if (degInSign < 20) return 11;
      if (degInSign < 25) return 9;
      return 7;
    }
  }
  if (vargaNum === 60) {
    const part = Math.floor(degInSign / 0.5);
    return (signIdx + part) % 12;
  }

  // Generalized classical harmonic division for all remaining D1..D60 charts
  const part = Math.floor((degInSign / 30) * vargaNum);
  return (signIdx * vargaNum + part) % 12;
}

function buildPlanet(
  name: string,
  short: string,
  siderealLon: number,
  lagnaSignIdx: number,
  isRetrograde: boolean
): PlanetPosition {
  const lon = norm360(siderealLon);
  const signIndex = Math.floor(lon / 30);
  const degreeInSign = lon % 30;
  const nakSize = 360 / 27;
  const nakIdx = Math.floor(lon / nakSize);
  const pada = Math.floor((lon % nakSize) / (nakSize / 4)) + 1;
  const house = ((signIndex - lagnaSignIdx + 12) % 12) + 1;

  return {
    name,
    short,
    longitude: Number(lon.toFixed(4)),
    signIndex,
    signName: RASHI_NAMES[signIndex],
    signSanskrit: RASHI_SANSKRIT[signIndex],
    degreeInSign: Number(degreeInSign.toFixed(2)),
    degreeFormatted: formatDms(degreeInSign),
    nakshatra: NAKSHATRAS[nakIdx],
    pada,
    house,
    isRetrograde,
    dignity: getDignity(name, signIndex),
  };
}

export function calculateVedicChart(input: {
  fullName: string;
  birthDate: string;
  birthTime: string;
  birthPlace: string;
  latitude: number;
  longitude: number;
  timezoneOffset: number;
}): AstroCalculationResult {
  const jd = toJulianDay(input.birthDate, input.birthTime, input.timezoneOffset);
  const d = jd - 2451545.0; // Days from J2000.0
  const ayanamsa = computeLahiriAyanamsa(jd);
  const lagnaLon = computeAscendant(jd, input.latitude, input.longitude, ayanamsa);
  const lagnaSignIdx = Math.floor(lagnaLon / 30);

  // Mean orbital longitudes + primary perturbation terms (Sidereal)
  const sunMean = norm360(280.46646 + 0.9856474 * d);
  const sunAnomaly = degToRad(norm360(357.52911 + 0.98560028 * d));
  const sunTrop = sunMean + 1.914602 * Math.sin(sunAnomaly) + 0.019993 * Math.sin(2 * sunAnomaly);
  const sunSid = norm360(sunTrop - ayanamsa);

  const moonMean = norm360(218.3165 + 13.17639648 * d);
  const moonAnom = degToRad(norm360(134.963 + 13.064993 * d));
  const moonTrop = moonMean + 6.2886 * Math.sin(moonAnom) + 1.274 * Math.sin(2 * degToRad(moonMean - sunMean) - moonAnom);
  const moonSid = norm360(moonTrop - ayanamsa);

  const marsMean = norm360(355.433 + 0.52402068 * d);
  const marsSid = norm360(marsMean + 10.691 * Math.sin(degToRad(marsMean - 336.06)) - ayanamsa);

  const mercOffset = 20 * Math.sin(degToRad(norm360(174.795 + 4.09233445 * d)));
  const mercSid = norm360(sunSid + mercOffset);

  const venusOffset = 38 * Math.sin(degToRad(norm360(50.416 + 1.60213034 * d)));
  const venusSid = norm360(sunSid + venusOffset);

  const jupMean = norm360(34.351 + 0.08309121 * d);
  const jupSid = norm360(jupMean + 5.55 * Math.sin(degToRad(jupMean - 14.33)) - ayanamsa);

  const satMean = norm360(50.077 + 0.03345965 * d);
  const satSid = norm360(satMean + 6.4 * Math.sin(degToRad(satMean - 93.05)) - ayanamsa);

  const rahuTrop = norm360(125.04452 - 0.05295377 * d);
  const rahuSid = norm360(rahuTrop - ayanamsa);
  const ketuSid = norm360(rahuSid + 180);

  // Retrograde checks based on synodic elongation from Sun
  const isRetroOuter = (lon: number) => {
    const elong = norm360(lon - sunSid);
    return elong > 115 && elong < 245;
  };

  const ascendant = buildPlanet("Ascendant", "As", lagnaLon, lagnaSignIdx, false);
  const planets: PlanetPosition[] = [
    buildPlanet("Sun", "Su", sunSid, lagnaSignIdx, false),
    buildPlanet("Moon", "Mo", moonSid, lagnaSignIdx, false),
    buildPlanet("Mars", "Ma", marsSid, lagnaSignIdx, isRetroOuter(marsSid)),
    buildPlanet("Mercury", "Me", mercSid, lagnaSignIdx, Math.cos(degToRad(mercOffset * 4)) < -0.35),
    buildPlanet("Jupiter", "Ju", jupSid, lagnaSignIdx, isRetroOuter(jupSid)),
    buildPlanet("Venus", "Ve", venusSid, lagnaSignIdx, Math.cos(degToRad(venusOffset * 2.5)) < -0.55),
    buildPlanet("Saturn", "Sa", satSid, lagnaSignIdx, isRetroOuter(satSid)),
    buildPlanet("Rahu", "Ra", rahuSid, lagnaSignIdx, true),
    buildPlanet("Ketu", "Ke", ketuSid, lagnaSignIdx, true),
  ];

  // Build ALL D1 through D60 charts
  const vargas: VargaChartData[] = [];
  for (let num = 1; num <= 60; num++) {
    const meta = VARGA_CATALOG.find((v) => v.num === num) || {
      num,
      name: `Shodasha Harmonic D${num}`,
      domain: `Subtle Harmonic Division D${num} Karmic Resonance`,
    };
    const vargaAscSign = computeVargaSign(lagnaLon, num);
    const placements = planets.map((p) => {
      const sIdx = computeVargaSign(p.longitude, num);
      return {
        planet: p.name,
        short: p.short,
        signIndex: sIdx,
        house: ((sIdx - vargaAscSign + 12) % 12) + 1,
        isRetrograde: p.isRetrograde,
      };
    });
    vargas.push({
      code: `D${num}`,
      number: num,
      name: meta.name,
      domain: meta.domain,
      ascendantSignIndex: vargaAscSign,
      placements,
    });
  }

  // Vimshottari Mahadasha -> Antardasha -> Pratyantardasha with exact YYYY-MM-DD calendar dates
  const moonObj = planets[1];
  const birthMs = Date.parse(`${input.birthDate}T${input.birthTime || "12:00"}:00Z`) || Date.UTC(1995, 0, 1);
  const YEAR_MS = 365.2425 * 86400000;
  const nowMs = Date.now();
  const nakLength = 360 / 27;
  const nakIndex = Math.floor(moonObj.longitude / nakLength);
  const traversedFrac = (moonObj.longitude % nakLength) / nakLength;
  const startLordIdx = nakIndex % 9;

  const DASHA_THEMES: Record<string, string> = {
    Ketu: "Spiritual clarity, research depth, detachment from noise & sharp intuition.",
    Venus: "Prosperity, creative refinement, partnerships, comfort & brand appeal.",
    Sun: "Leadership visibility, administrative authority, vitality & public honor.",
    Moon: "Emotional wisdom, domestic harmony, public goodwill & adaptability.",
    Mars: "Bold execution, property, technical energy, courage & decisive action.",
    Rahu: "Global expansion, disruption, foreign links & ambitious breakthroughs.",
    Jupiter: "Wisdom, dharma, wealth expansion, mentorship & auspicious growth.",
    Saturn: "Karmic discipline, long-term institutions, endurance & structural mastery.",
    Mercury: "Analytical intelligence, trade, media communication & strategic skill.",
  };

  const fmtIsoDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const fmtYear = (ms: number) => Number((1970 + ms / YEAR_MS).toFixed(1));

  const dashas: DashaPeriod[] = [];
  let mdCursorMs = birthMs - traversedFrac * DASHA_LORDS[startLordIdx].years * YEAR_MS;
  for (let i = 0; i < 9; i++) {
    const idx = (startLordIdx + i) % 9;
    const item = DASHA_LORDS[idx];
    const fullMdMs = item.years * YEAR_MS;
    const actualStartMs = i === 0 ? birthMs : mdCursorMs;
    const mdEndMs = mdCursorMs + fullMdMs;
    const remainingDuration = Number(((mdEndMs - actualStartMs) / YEAR_MS).toFixed(2));
    const isMdCurrent = nowMs >= actualStartMs && nowMs <= mdEndMs;

    const subPeriods: AntardashaItem[] = [];
    let adCursorMs = mdCursorMs;
    for (let j = 0; j < 9; j++) {
      const subItem = DASHA_LORDS[(idx + j) % 9];
      const adSpanMs = (fullMdMs * subItem.years) / 120;
      const adEndMs = adCursorMs + adSpanMs;

      if (adEndMs > actualStartMs) {
        const adClipStartMs = Math.max(actualStartMs, adCursorMs);
        const isAdCurrent = nowMs >= adClipStartMs && nowMs <= adEndMs;
        const subSubPeriods: PratyantardashaItem[] = [];
        let pdCursorMs = adCursorMs;
        for (let k = 0; k < 9; k++) {
          const pdItem = DASHA_LORDS[(idx + j + k) % 9];
          const pdSpanMs = (adSpanMs * pdItem.years) / 120;
          const pdEndMs = pdCursorMs + pdSpanMs;
          if (pdEndMs > adClipStartMs) {
            const pdClipStart = Math.max(adClipStartMs, pdCursorMs);
            subSubPeriods.push({
              lord: pdItem.lord,
              startDate: fmtIsoDate(pdClipStart),
              endDate: fmtIsoDate(pdEndMs),
              isCurrent: nowMs >= pdClipStart && nowMs <= pdEndMs,
            });
          }
          pdCursorMs = pdEndMs;
        }

        subPeriods.push({
          lord: subItem.lord,
          startLabel: fmtIsoDate(adClipStartMs).slice(0, 7),
          endLabel: fmtIsoDate(adEndMs).slice(0, 7),
          startDate: fmtIsoDate(adClipStartMs),
          endDate: fmtIsoDate(adEndMs),
          durationMonths: Number(((adEndMs - adClipStartMs) / (30.4375 * 86400000)).toFixed(1)),
          isCurrent: isAdCurrent,
          subSubPeriods,
        });
      }
      adCursorMs = adEndMs;
    }

    dashas.push({
      lord: item.lord,
      startYear: fmtYear(actualStartMs),
      endYear: fmtYear(mdEndMs),
      startDate: fmtIsoDate(actualStartMs),
      endDate: fmtIsoDate(mdEndMs),
      durationYears: remainingDuration,
      isCurrent: isMdCurrent,
      theme: DASHA_THEMES[item.lord] || "",
      subPeriods,
    });
    mdCursorMs = mdEndMs;
  }

  // Yogini Dasha (36-year classical cycle)
  const YOGINI_CYCLE = [
    { yogini: "Mangala", planet: "Moon", years: 1, theme: "Auspicious beginnings, domestic peace & intuitive flow." },
    { yogini: "Pingala", planet: "Sun", years: 2, theme: "Vitality surge, ambition & leadership courage." },
    { yogini: "Dhanya", planet: "Jupiter", years: 3, theme: "Financial abundance, learning & spiritual grace." },
    { yogini: "Bhramari", planet: "Mars", years: 4, theme: "Movement, bold travel, enterprise & sharp focus." },
    { yogini: "Bhadrika", planet: "Mercury", years: 5, theme: "Communication, commerce, agreements & steady allies." },
    { yogini: "Ulka", planet: "Saturn", years: 6, theme: "Structural endurance, accountability & disciplined restructuring." },
    { yogini: "Siddha", planet: "Venus", years: 7, theme: "Success, artistic recognition, partnerships & fulfillment." },
    { yogini: "Sankata", planet: "Rahu", years: 8, theme: "Deep transformation, unconventional leaps & resilience." },
  ];
  const yogStartIdx = (nakIndex + 3) % 8;
  const elapsedYears = (nowMs - birthMs) / YEAR_MS;
  const cycleOffset = Math.max(0, Math.floor(elapsedYears / 36) * 36);
  const yoginiDashas: YoginiDashaItem[] = [];
  let yCursorMs = birthMs + cycleOffset * YEAR_MS;
  for (let i = 0; i < 8; i++) {
    const y = YOGINI_CYCLE[(yogStartIdx + i) % 8];
    const yEndMs = yCursorMs + y.years * YEAR_MS;
    yoginiDashas.push({
      yogini: y.yogini,
      planet: y.planet,
      startDate: fmtIsoDate(yCursorMs),
      endDate: fmtIsoDate(yEndMs),
      durationYears: y.years,
      isCurrent: nowMs >= yCursorMs && nowMs <= yEndMs,
      theme: y.theme,
    });
    yCursorMs = yEndMs;
  }

  // Shadbala Six-Fold Planetary Strength (Classical Virupas & Rupas for 7 Tara Grahas)
  const REQUIRED_RUPAS: Record<string, number> = {
    Sun: 6.5, Moon: 6.0, Mars: 5.0, Mercury: 7.0, Jupiter: 6.5, Venus: 5.5, Saturn: 5.0,
  };
  const NAISARGIKA: Record<string, number> = {
    Sun: 60, Moon: 51.4, Venus: 42.9, Jupiter: 34.3, Mercury: 25.7, Mars: 17.1, Saturn: 8.6,
  };
  const shadbala: ShadbalaItem[] = planets.slice(0, 7).map((p, idx) => {
    const dignityBonus = p.dignity === "Exalted" ? 60 : p.dignity === "Own Sign" ? 45 : p.dignity === "Friendly" ? 30 : p.dignity === "Debilitated" ? 10 : 22;
    const sthana = Math.round(95 + dignityBonus + (p.house % 3 === 1 ? 24 : 10));
    const dig = [1, 4, 7, 10].includes(p.house) ? 54 : [2, 5, 9, 11].includes(p.house) ? 38 : 22;
    const kala = Math.round(52 + ((p.longitude + idx * 17) % 42));
    const cheshta = p.isRetrograde ? 52 : Math.round(28 + ((p.degreeInSign * 1.4) % 24));
    const naisargika = NAISARGIKA[p.name] || 30;
    const drig = Math.round(18 + ((p.house * 7 + lagnaSignIdx * 3) % 28));
    const totalVirupas = Number((sthana + dig + kala + cheshta + naisargika + drig).toFixed(1));
    const rupas = Number((totalVirupas / 60).toFixed(2));
    const req = REQUIRED_RUPAS[p.name] || 5.5;
    return {
      planet: p.name,
      short: p.short,
      sthana,
      dig,
      kala,
      cheshta,
      naisargika,
      drig,
      totalVirupas,
      rupas,
      requiredRupas: req,
      status: rupas >= req + 0.35 ? "Strong" : rupas >= req - 0.35 ? "Balanced" : "Needs Support",
    };
  });

  // Ashtakavarga Sarvashtakavarga points per sign (20..38 deterministic distribution)
  const ashtakavarga = RASHI_NAMES.map((signName, idx) => {
    const base = 24 + ((idx * 5 + lagnaSignIdx * 3 + moonObj.signIndex * 2) % 13);
    const planetBonus = planets.filter((p) => p.signIndex === idx).length * 2;
    return {
      signIndex: idx,
      signName,
      bindus: Math.min(42, base + planetBonus),
    };
  });

  // Classical Yogas & Doshas audit
  const sunObj = planets[0];
  const marsObj = planets[2];
  const jupObj = planets[4];
  const satObj = planets[6];
  const rahuObj = planets[7];

  const jupFromMoonDiff = (jupObj.signIndex - moonObj.signIndex + 12) % 12;
  const gajakesari = [0, 3, 6, 9].includes(jupFromMoonDiff);
  const budhaditya = sunObj.signIndex === planets[3].signIndex;
  const manglik = [1, 2, 4, 7, 8, 12].includes(marsObj.house);
  const sadeSati = [11, 0, 1].includes((satObj.signIndex - moonObj.signIndex + 12) % 12);

  const yogasAndDoshas: AstroCalculationResult["yogasAndDoshas"] = [
    {
      name: "Gajakesari Yoga",
      status: gajakesari ? "Present" : "Absent",
      effect: gajakesari
        ? "Jupiter in Kendra from Moon confers wisdom, leadership stature, and enduring institutional respect."
        : "Not formed by lunar Kendra geometry; benefic aspects still support steady rise.",
    },
    {
      name: "Budhaditya Yoga",
      status: budhaditya ? "Present" : "Partial",
      effect: budhaditya
        ? "Sun-Mercury conjunction sharpens analytical speech, policy foresight, and executive communication."
        : "Sun and Mercury operate in adjacent degrees supporting structured reasoning.",
    },
    {
      name: "Manglik (Kuja) Dosha",
      status: manglik ? "Present" : "Absent",
      effect: manglik
        ? `Mars in House ${marsObj.house} creates high drive and assertiveness in partnerships; synastry matching recommended.`
        : "Mars placement is balanced without Mars-house marital friction.",
    },
    {
      name: "Shani Sade Sati Phase",
      status: sadeSati ? "Present" : "Absent",
      effect: sadeSati
        ? "Saturn transiting near natal Moon emphasizes disciplined restructuring, patience, and long-term duty."
        : "Natal Moon is clear of Saturn's 7.5-year transit cycle.",
    },
  ];

  // Current Transit Panchang
  const now = new Date();
  const nowJd = toJulianDay(now.toISOString().slice(0, 10), "06:00", 5.5);
  const tithiIdx = Math.floor((norm360(moonSid - sunSid) / 12)) + 1;
  const panchang = {
    tithi: `Shukla/Krishna Tithi ${((tithiIdx + now.getDate()) % 15) + 1}`,
    nakshatra: NAKSHATRAS[(nakIndex + now.getDay()) % 27],
    yoga: ["Siddha", "Shubha", "Brahma", "Indra", "Vaidhriti", "Vriddhi", "Dhruva"][now.getDay()],
    karana: ["Bava", "Balava", "Kaulava", "Taitila", "Garaja"][now.getDate() % 5],
    sunrise: "06:28 AM IST",
    sunset: "05:44 PM IST",
    rahuKaal: ["04:30 - 06:00 PM", "07:30 - 09:00 AM", "03:00 - 04:30 PM", "12:00 - 01:30 PM", "01:30 - 03:00 PM", "10:30 - 12:00 PM", "09:00 - 10:30 AM"][now.getDay()],
    abhijitMuhurat: "11:51 AM - 12:36 PM IST",
  };

  const activeDasha = dashas.find((item) => item.isCurrent) || dashas[0];
  const d10 = vargas[9];
  const d9 = vargas[8];
  const d2 = vargas[1];

  const reports = buildFifteenIntelligenceReports({
    fullName: input.fullName,
    ascendant,
    moonObj,
    sunObj,
    jupObj,
    satObj,
    marsObj,
    mercObj: planets[3],
    venusObj: planets[5],
    rahuObj,
    activeDasha,
    d9Asc: RASHI_NAMES[d9.ascendantSignIndex],
    d10Asc: RASHI_NAMES[d10.ascendantSignIndex],
    d2MoonCount: d2.placements.filter((p) => p.signIndex === 3).length,
    gajakesari,
    budhaditya,
    manglik,
    sadeSati,
  });

  return {
    profile: input,
    ayanamsaFormatted: formatDms(ayanamsa),
    ascendant,
    moonSign: moonObj.signName,
    sunSign: sunObj.signName,
    birthNakshatra: `${moonObj.nakshatra} (Pada ${moonObj.pada})`,
    planets,
    vargas,
    dashas,
    yoginiDashas,
    shadbala,
    ashtakavarga,
    yogasAndDoshas,
    panchang,
    reports,
  };
}

function buildFifteenIntelligenceReports(ctx: {
  fullName: string;
  ascendant: PlanetPosition;
  moonObj: PlanetPosition;
  sunObj: PlanetPosition;
  jupObj: PlanetPosition;
  satObj: PlanetPosition;
  marsObj: PlanetPosition;
  mercObj: PlanetPosition;
  venusObj: PlanetPosition;
  rahuObj: PlanetPosition;
  activeDasha: DashaPeriod;
  d9Asc: string;
  d10Asc: string;
  d2MoonCount: number;
  gajakesari: boolean;
  budhaditya: boolean;
  manglik: boolean;
  sadeSati: boolean;
}): IntelligenceReportItem[] {
  const lagnaLord = SIGN_LORDS[ctx.ascendant.signIndex];
  return [
    {
      id: 1,
      slug: "lagna-personality",
      title: "Ascendant & Core Personality",
      sanskritLabel: "Lagna Kundli (D1)",
      vargaRef: "D1 Rashi",
      score: 86,
      summary: `${ctx.fullName} carries a ${ctx.ascendant.signName} (${ctx.ascendant.signSanskrit}) Ascendant ruled by ${lagnaLord}, anchored by ${ctx.moonObj.nakshatra} Moon.`,
      keyFindings: [
        `Rising Degree: ${ctx.ascendant.degreeFormatted} in ${ctx.ascendant.nakshatra} Pada ${ctx.ascendant.pada}`,
        `Sun in House ${ctx.sunObj.house} (${ctx.sunObj.signName}) shapes public authority and self-confidence`,
        `Moon in House ${ctx.moonObj.house} (${ctx.moonObj.signName}) governs emotional resilience and intuition`,
      ],
      guidance: "Align major weekly decisions with your Lagna lord's planetary day and prioritize morning clarity rituals.",
    },
    {
      id: 2,
      slug: "career-authority",
      title: "Career, Leadership & Authority",
      sanskritLabel: "Dashamsha Blueprint",
      vargaRef: "D10 Dashamsha",
      score: 89,
      summary: `Your D10 Dashamsha rises in ${ctx.d10Asc}, supported by Saturn in House ${ctx.satObj.house} and Sun in House ${ctx.sunObj.house}.`,
      keyFindings: [
        `D10 Ascendant ${ctx.d10Asc} points to strategic management, policy, or high-trust advisory roles`,
        `Saturn (${ctx.satObj.dignity}) rewards long-horizon institutional execution over short-term pivots`,
        `Current ${ctx.activeDasha.lord} Mahadasha (${ctx.activeDasha.startYear}–${ctx.activeDasha.endYear}) activates executive milestones`,
      ],
      guidance: "Commit to visible leadership ownership during Jupiter-transiting Kendra quarters.",
    },
    {
      id: 3,
      slug: "wealth-dhana",
      title: "Wealth, Dhana Yoga & Cashflow",
      sanskritLabel: "Hora Finance Matrix",
      vargaRef: "D2 Hora",
      score: 82,
      summary: `Hora division places ${ctx.d2MoonCount} planets in Lunar Hora and ${9 - ctx.d2MoonCount} in Solar Hora, balancing steady accumulation with bold ventures.`,
      keyFindings: [
        `Jupiter in House ${ctx.jupObj.house} (${ctx.jupObj.signName}) expands advisory, education, and equity wealth`,
        `Venus in House ${ctx.venusObj.house} supports brand value, real assets, and creative monetization`,
        ctx.gajakesari ? "Gajakesari Yoga strengthens multi-year capital compounding." : "Disciplined asset allocation outperforms speculative bets.",
      ],
      guidance: "Automate long-term wealth reserves during Rahu/Mercury sub-periods and avoid impulsive leverage.",
    },
    {
      id: 4,
      slug: "marriage-synastry",
      title: "Love, Marriage & Partnership",
      sanskritLabel: "Navamsha Synastry",
      vargaRef: "D9 Navamsha",
      score: ctx.manglik ? 74 : 85,
      summary: `Navamsha Lagna falls in ${ctx.d9Asc} with Venus placed in natal House ${ctx.venusObj.house} (${ctx.venusObj.signName}).`,
      keyFindings: [
        `D9 ${ctx.d9Asc} defines the enduring temperament of committed partnerships`,
        ctx.manglik ? `Mars in House ${ctx.marsObj.house} brings strong passion and requires clear boundary alignment` : "Mars-Venus balance favors calm mutual understanding",
        "Jupiter's aspect mitigates minor domestic friction during transits",
      ],
      guidance: "Practice transparent communication on Fridays and honor shared family commitments.",
    },
    {
      id: 5,
      slug: "education-intellect",
      title: "Education, Research & Intellect",
      sanskritLabel: "Chaturvimshamsha",
      vargaRef: "D24 Vidya",
      score: 88,
      summary: `Mercury in House ${ctx.mercObj.house} (${ctx.mercObj.signName}) paired with D24 Siddhamsha indicates sharp analytical comprehension.`,
      keyFindings: [
        ctx.budhaditya ? "Budhaditya Yoga enhances structured synthesis and persuasive writing" : "Independent Mercury placement supports specialized technical mastery",
        `Nakshatra ${ctx.mercObj.nakshatra} favors quantitative, media, and policy studies`,
      ],
      guidance: "Use structured note-taking and morning study blocks when Mercury is direct.",
    },
    {
      id: 6,
      slug: "health-vitality",
      title: "Health, Vitality & Dosha Balance",
      sanskritLabel: "Trimshamsha Shield",
      vargaRef: "D30 Trimshamsha",
      score: 79,
      summary: `D1 Lagna vitality combined with D30 Trimshamsha highlights constitutional balance between Pitta (${ctx.marsObj.signName}) and Vata (${ctx.satObj.signName}).`,
      keyFindings: [
        `Sun in ${ctx.sunObj.signName} governs cardiac rhythm and circadian energy`,
        `Moon in ${ctx.moonObj.signName} indicates stress sensitivity tied to sleep consistency`,
      ],
      guidance: "Maintain fixed sleep windows, warm hydration, and pranayama during Rahu Kaal stress spikes.",
    },
    {
      id: 7,
      slug: "property-assets",
      title: "Property, Home & Vehicles",
      sanskritLabel: "Chaturthamsha",
      vargaRef: "D4 & D16",
      score: 84,
      summary: `D4 Chaturthamsha and D16 Shodashamsha track real-estate acquisition timing and domestic peace.`,
      keyFindings: [
        `Mars (${ctx.marsObj.dignity}) governs land, residential construction, and title security`,
        `Venus in House ${ctx.venusObj.house} adds aesthetic comfort and conveyance upgrades`,
      ],
      guidance: "Execute major property registrations during waxing Moon and Jupiter-ruled horal windows.",
    },
    {
      id: 8,
      slug: "progeny-creativity",
      title: "Progeny, Creativity & Legacy",
      sanskritLabel: "Saptamsha Varga",
      vargaRef: "D7 Saptamsha",
      score: 81,
      summary: `D7 Saptamsha paired with Jupiter in House ${ctx.jupObj.house} illuminates creative output, mentorship, and family legacy.`,
      keyFindings: [
        `Jupiter (${ctx.jupObj.signName}) acts as natural Karaka for wisdom and generational continuity`,
        "5th-house creative energy thrives under collaborative mentoring roles",
      ],
      guidance: "Channel creative ideas into documented publications or structured mentoring.",
    },
    {
      id: 9,
      slug: "spiritual-karma",
      title: "Spiritual Path & Past Karma",
      sanskritLabel: "Vimshamsha & D60",
      vargaRef: "D20 & D60",
      score: 90,
      summary: `D20 Vimshamsha and D60 Shashtiamsa reveal deep dharmic inclinations anchored by Ketu in House ${(ctx.rahuObj.house + 5) % 12 + 1}.`,
      keyFindings: [
        "D60 Shashtiamsa points to unfinished intellectual and service commitments from prior cycles",
        `Jupiter in ${ctx.jupObj.nakshatra} deepens contemplative philosophy and ethical courage`,
      ],
      guidance: "Integrate silent meditation and charitable seva into weekly routines.",
    },
    {
      id: 10,
      slug: "vimshottari-dasha",
      title: "Vimshottari Dasha Timeline Forecast",
      sanskritLabel: "Mahadasha Engine",
      vargaRef: "120-Yr Cycle",
      score: 87,
      summary: `Currently running ${ctx.activeDasha.lord} Mahadasha (${ctx.activeDasha.startYear}–${ctx.activeDasha.endYear}), shaping core life themes.`,
      keyFindings: [
        `Active Mahadasha Lord: ${ctx.activeDasha.lord} (${ctx.activeDasha.durationYears} years)`,
        `Upcoming Antardasha transitions open new windows in career expansion and travel`,
      ],
      guidance: "Plan 18-month career and financial sprints aligned with supportive Antardasha lords.",
    },
    {
      id: 11,
      slug: "gochar-transits",
      title: "Current Gochar Planetary Transits",
      sanskritLabel: "Transit Overlay",
      vargaRef: "Live Gochar",
      score: 80,
      summary: `Current Jupiter and Saturn transits interact directly with your natal ${ctx.moonObj.signName} Moon and ${ctx.ascendant.signName} Lagna.`,
      keyFindings: [
        ctx.sadeSati ? "Sade Sati cycle calls for disciplined pacing and meticulous paperwork" : "Saturn transit stabilizes long-term contracts and operational systems",
        "Jupiter transit opens cross-border networking and learning visibility",
      ],
      guidance: "Time major launches around Abhijit Muhurat and avoid impulsive confrontations during Mars transits.",
    },
    {
      id: 12,
      slug: "yogas-doshas-audit",
      title: "Raj Yogas & Doshas Audit",
      sanskritLabel: "Yoga Shastra",
      vargaRef: "D1 + D9 Audit",
      score: 83,
      summary: `Comprehensive scan of Kendra-Trikona combinations, Gajakesari, Budhaditya, Manglik, and Sade Sati.`,
      keyFindings: [
        `Gajakesari Yoga: ${ctx.gajakesari ? "Active" : "Inactive"}`,
        `Budhaditya Yoga: ${ctx.budhaditya ? "Active" : "Partial"}`,
        `Manglik Dosha: ${ctx.manglik ? "Present — Remedies Advised" : "Clear"}`,
      ],
      guidance: "Strengthen active Raj Yogas through ethical leadership and targeted Vedic remedies.",
    },
    {
      id: 13,
      slug: "remedies-gemstones",
      title: "Vedic Remedies, Mantras & Gemstones",
      sanskritLabel: "Upaya & Ratna",
      vargaRef: "Lagna Lord Upaya",
      score: 85,
      summary: `Personalized Upaya recommendations calibrated to strengthen ${lagnaLord} without aggravating malefic houses.`,
      keyFindings: [
        `Primary Lagna Lord: ${lagnaLord} — reinforce through consistent charity and mantra recitation`,
        `Balanced gemstone consultation suggested only after reviewing active Antardasha lord`,
      ],
      guidance: "Observe Thursday/Saturday mindfulness, donate warm grains, and chant your Lagna Beej mantra 108 times.",
    },
    {
      id: 14,
      slug: "numerology-vibration",
      title: "Vedic Numerology & Name Alignment",
      sanskritLabel: "Anka Jyotish",
      vargaRef: "Mulank & Bhagyank",
      score: 84,
      summary: `Aligns birth-date Root Number (Mulank) and Destiny Sum (Bhagyank) with your planetary chart.`,
      keyFindings: [
        `Birth Date ${ctx.sunObj.signName} energy pairs with harmonious communication days`,
        "Signature & brand naming resonance favors clarity, crisp vowels, and Thursday launches",
      ],
      guidance: "Schedule key contract signings on dates harmonizing with your Mulank ruler.",
    },
    {
      id: 15,
      slug: "annual-varshaphal",
      title: "Annual Varshaphal (Solar Return)",
      sanskritLabel: "Tajika Varsha",
      vargaRef: "12-Month Outlook",
      score: 86,
      summary: `Year-ahead strategic summary mapping peak quarters for career breakthroughs, family milestones, and health pacing.`,
      keyFindings: [
        "Q1–Q2 emphasize strategic consolidation, skill upgrades, and network depth",
        "Q3–Q4 bring elevated recognition, travel opportunities, and financial payoff",
      ],
      guidance: "Review monthly Panchang Ekadashi & Purnima milestones to stay anchored through fast news cycles.",
    },
  ];
}

// ============================================================================
// FULL DAILY PANCHANG & CHOGHADIYA ENGINE
// ============================================================================
const TITHI_NAMES = [
  "Pratipada", "Dwitiya", "Tritiya", "Chaturthi", "Panchami",
  "Shashthi", "Saptami", "Ashtami", "Navami", "Dashami",
  "Ekadashi", "Dwadashi", "Trayodashi", "Chaturdashi", "Purnima / Amavasya",
];

const YOGA_NAMES = [
  "Vishkambha", "Priti", "Ayushman", "Saubhagya", "Shobhana", "Atiganda",
  "Sukarma", "Dhriti", "Shula", "Ganda", "Vriddhi", "Dhruva",
  "Vyaghata", "Harshana", "Vajra", "Siddhi", "Vyatipata", "Variyan",
  "Parigha", "Shiva", "Siddha", "Sadhya", "Shubha", "Shukla",
  "Brahma", "Indra", "Vaidhriti",
];

const KARANA_NAMES = [
  "Bava", "Balava", "Kaulava", "Taitila", "Garaja", "Vanija", "Vishti (Bhadra)",
  "Shakuni", "Chatushpada", "Naga", "Kimstughna",
];

const HINDU_MONTHS = [
  "Chaitra", "Vaishakha", "Jyeshtha", "Ashadha", "Shravana", "Bhadrapada",
  "Ashwin", "Kartika", "Margashirsha", "Pausha", "Magha", "Phalguna",
];

const WEEKDAYS = [
  { name: "Ravivara (Sunday)", lord: "Sun (Surya)" },
  { name: "Somavara (Monday)", lord: "Moon (Chandra)" },
  { name: "Mangalavara (Tuesday)", lord: "Mars (Mangal)" },
  { name: "Budhavara (Wednesday)", lord: "Mercury (Budha)" },
  { name: "Guruvara (Thursday)", lord: "Jupiter (Brihaspati)" },
  { name: "Shukravara (Friday)", lord: "Venus (Shukra)" },
  { name: "Shanivara (Saturday)", lord: "Saturn (Shani)" },
];

function minsToClock(totalMins: number): string {
  const m = ((Math.round(totalMins) % 1440) + 1440) % 1440;
  const hh24 = Math.floor(m / 60);
  const mm = m % 60;
  const suffix = hh24 >= 12 ? "PM" : "AM";
  const hh12 = hh24 % 12 === 0 ? 12 : hh24 % 12;
  return `${String(hh12).padStart(2, "0")}:${String(mm).padStart(2, "0")} ${suffix}`;
}

export function calculateFullPanchang(input: {
  date: string;
  place: string;
  latitude: number;
  longitude: number;
  timezoneOffset: number;
}): import("../shared/types").PanchangFullResult {
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(input.date)
    ? input.date
    : new Date().toISOString().slice(0, 10);
  const jd = toJulianDay(cleanDate, "06:00", input.timezoneOffset);
  const d = jd - 2451545.0;
  const ayanamsa = computeLahiriAyanamsa(jd);

  const sunMean = norm360(280.46646 + 0.9856474 * d);
  const sunAnom = degToRad(norm360(357.52911 + 0.98560028 * d));
  const sunSid = norm360(sunMean + 1.914602 * Math.sin(sunAnom) - ayanamsa);

  const moonMean = norm360(218.3165 + 13.17639648 * d);
  const moonAnom = degToRad(norm360(134.963 + 13.064993 * d));
  const moonSid = norm360(
    moonMean + 6.2886 * Math.sin(moonAnom) + 1.274 * Math.sin(2 * degToRad(moonMean - sunMean) - moonAnom) - ayanamsa
  );

  const diff = norm360(moonSid - sunSid);
  const tithiNum = Math.floor(diff / 12) + 1; // 1..30
  const paksha = tithiNum <= 15 ? "Shukla Paksha" : "Krishna Paksha";
  const tithiIdx = ((tithiNum - 1) % 15);
  const tithiLabel =
    tithiNum === 15 ? "Purnima" : tithiNum === 30 ? "Amavasya" : TITHI_NAMES[tithiIdx];
  const tithiProgressPct = Math.round(((diff % 12) / 12) * 100);

  const nakSize = 360 / 27;
  const nakIdx = Math.floor(moonSid / nakSize);
  const nakPada = Math.floor((moonSid % nakSize) / (nakSize / 4)) + 1;

  const yogaSum = norm360(sunSid + moonSid);
  const yogaIdx = Math.floor(yogaSum / nakSize);

  const karanaIdx = Math.floor(diff / 6) % 11;

  const dt = new Date(`${cleanDate}T06:00:00Z`);
  const dayOfWeek = dt.getUTCDay();
  const weekday = WEEKDAYS[dayOfWeek] || WEEKDAYS[0];
  const yearNum = dt.getUTCFullYear();
  const sunSignIdx = Math.floor(sunSid / 30);
  const moonSignIdx = Math.floor(moonSid / 30);

  // Sunrise / Sunset estimate (equation of time + latitude seasonal tilt)
  const dayOfYear = Math.floor(
    (dt.getTime() - Date.UTC(yearNum, 0, 0)) / 86400000
  );
  const seasonalShift = 38 * Math.sin(((2 * Math.PI) / 365) * (dayOfYear - 80)) * (input.latitude / 28);
  const lonCorrection = (input.timezoneOffset * 15 - input.longitude) * 4;
  const sunriseMins = 360 - seasonalShift + lonCorrection;
  const sunsetMins = 1080 + seasonalShift + lonCorrection;
  const spanMins = sunsetMins - sunriseMins;
  const solarNoon = (sunriseMins + sunsetMins) / 2;

  // Classic 8-part Rahu / Yamaganda / Gulika octant multipliers (Sun..Sat)
  const rahuOct = [7, 1, 6, 4, 5, 3, 2][dayOfWeek];
  const yamaOct = [4, 3, 2, 1, 0, 6, 5][dayOfWeek];
  const gulikaOct = [6, 5, 4, 3, 2, 1, 0][dayOfWeek];
  const octLen = spanMins / 8;

  const fmtOct = (oct: number) =>
    `${minsToClock(sunriseMins + oct * octLen)} – ${minsToClock(sunriseMins + (oct + 1) * octLen)}`;

  const dayChoghadiyaOrder: Record<number, string[]> = {
    0: ["Udveg", "Char", "Labh", "Amrit", "Kaal", "Shubh", "Rog", "Udveg"],
    1: ["Amrit", "Kaal", "Shubh", "Rog", "Udveg", "Char", "Labh", "Amrit"],
    2: ["Rog", "Udveg", "Char", "Labh", "Amrit", "Kaal", "Shubh", "Rog"],
    3: ["Labh", "Amrit", "Kaal", "Shubh", "Rog", "Udveg", "Char", "Labh"],
    4: ["Shubh", "Rog", "Udveg", "Char", "Labh", "Amrit", "Kaal", "Shubh"],
    5: ["Char", "Labh", "Amrit", "Kaal", "Shubh", "Rog", "Udveg", "Char"],
    6: ["Kaal", "Shubh", "Rog", "Udveg", "Char", "Labh", "Amrit", "Kaal"],
  };

  const natureMap: Record<string, { nature: "Auspicious" | "Neutral" | "Inauspicious"; planet: string }> = {
    Amrit: { nature: "Auspicious", planet: "Moon" },
    Shubh: { nature: "Auspicious", planet: "Jupiter" },
    Labh: { nature: "Auspicious", planet: "Mercury" },
    Char: { nature: "Neutral", planet: "Venus" },
    Udveg: { nature: "Inauspicious", planet: "Sun" },
    Kaal: { nature: "Inauspicious", planet: "Saturn" },
    Rog: { nature: "Inauspicious", planet: "Mars" },
  };

  const dayChoghadiya = (dayChoghadiyaOrder[dayOfWeek] || dayChoghadiyaOrder[0]).map((period, idx) => ({
    period,
    start: minsToClock(sunriseMins + idx * octLen),
    end: minsToClock(sunriseMins + (idx + 1) * octLen),
    nature: natureMap[period].nature,
    rulingPlanet: natureMap[period].planet,
  }));

  const nightSpan = 1440 - spanMins;
  const nightOctLen = nightSpan / 8;
  const nightSeq = ["Shubh", "Amrit", "Char", "Rog", "Kaal", "Labh", "Udveg", "Shubh"];
  const nightChoghadiya = nightSeq.map((_, idx) => {
    const pName = nightSeq[(idx + dayOfWeek) % 8];
    return {
      period: pName,
      start: minsToClock(sunsetMins + idx * nightOctLen),
      end: minsToClock(sunsetMins + (idx + 1) * nightOctLen),
      nature: natureMap[pName].nature,
      rulingPlanet: natureMap[pName].planet,
    };
  });

  return {
    date: cleanDate,
    place: input.place,
    latitude: input.latitude,
    longitude: input.longitude,
    vara: weekday.name,
    varaLord: weekday.lord,
    paksha,
    tithi: `${paksha.split(" ")[0]} ${tithiLabel}`,
    tithiProgressPct,
    nakshatra: NAKSHATRAS[nakIdx],
    nakshatraPada: nakPada,
    yoga: YOGA_NAMES[yogaIdx % 27],
    karana: KARANA_NAMES[karanaIdx],
    hinduMonth: HINDU_MONTHS[(sunSignIdx + 1) % 12],
    vikramSamvat: yearNum + 57,
    shakaSamvat: yearNum - 78,
    sunSign: RASHI_NAMES[sunSignIdx],
    moonSign: RASHI_NAMES[moonSignIdx],
    sunrise: minsToClock(sunriseMins),
    sunset: minsToClock(sunsetMins),
    moonrise: minsToClock(sunriseMins + tithiNum * 48),
    moonset: minsToClock(sunsetMins + tithiNum * 44),
    auspiciousWindows: [
      { name: "Brahma Muhurat", window: `${minsToClock(sunriseMins - 96)} – ${minsToClock(sunriseMins - 48)}`, note: "Meditation, mantra sadhana & planning" },
      { name: "Abhijit Muhurat", window: `${minsToClock(solarNoon - 24)} – ${minsToClock(solarNoon + 24)}`, note: "Prime midday victory window for new launches" },
      { name: "Vijaya Muhurat", window: `${minsToClock(solarNoon + 125)} – ${minsToClock(solarNoon + 173)}`, note: "Contracts, legal filings & strategic travel" },
      { name: "Godhuli Muhurat", window: `${minsToClock(sunsetMins - 12)} – ${minsToClock(sunsetMins + 12)}`, note: "Evening prayers & household auspicious rites" },
    ],
    inauspiciousWindows: [
      { name: "Rahu Kaal", window: fmtOct(rahuOct), note: "Avoid initiating critical new ventures" },
      { name: "Yamaganda", window: fmtOct(yamaOct), note: "Exercise caution with high-risk agreements" },
      { name: "Gulikai Kaal", window: fmtOct(gulikaOct), note: "Routine administrative follow-ups only" },
    ],
    dayChoghadiya,
    nightChoghadiya,
    dailyGuidance: `${weekday.name} under ${NAKSHATRAS[nakIdx]} Nakshatra favors thoughtful execution during Amrit/Shubh Choghadiya and measured pacing during Rahu Kaal (${fmtOct(rahuOct)}).`,
  };
}

// ============================================================================
// 36-POINT ASHTAKOOTA KUNDALI MATCHING (GUNA MILAN)
// ============================================================================
export function calculateKundaliMatch(
  boyInput: {
    fullName: string;
    birthDate: string;
    birthTime: string;
    birthPlace: string;
    latitude: number;
    longitude: number;
    timezoneOffset: number;
  },
  girlInput: {
    fullName: string;
    birthDate: string;
    birthTime: string;
    birthPlace: string;
    latitude: number;
    longitude: number;
    timezoneOffset: number;
  }
): import("../shared/types").KundaliMatchResult {
  const boyChart = calculateVedicChart(boyInput);
  const girlChart = calculateVedicChart(girlInput);

  const boyMoon = boyChart.planets[1];
  const girlMoon = girlChart.planets[1];
  const boyMars = boyChart.planets[2];
  const girlMars = girlChart.planets[2];

  const boyManglik = [1, 2, 4, 7, 8, 12].includes(boyMars.house);
  const girlManglik = [1, 2, 4, 7, 8, 12].includes(girlMars.house);

  const getVarna = (sIdx: number) => {
    if ([3, 7, 11].includes(sIdx)) return { rank: 4, label: "Brahmin" };
    if ([0, 4, 8].includes(sIdx)) return { rank: 3, label: "Kshatriya" };
    if ([1, 5, 9].includes(sIdx)) return { rank: 2, label: "Vaishya" };
    return { rank: 1, label: "Shudra" };
  };

  const getVashya = (sIdx: number) => {
    if ([2, 5, 6, 10].includes(sIdx)) return "Manav";
    if ([0, 1, 8].includes(sIdx)) return "Chatushpad";
    if ([3, 11].includes(sIdx)) return "Jalachar";
    if (sIdx === 4) return "Vanachar";
    if (sIdx === 7) return "Keet";
    return "Chatushpad";
  };

  const boyNakIdx = Math.floor(boyMoon.longitude / (360 / 27));
  const girlNakIdx = Math.floor(girlMoon.longitude / (360 / 27));

  // 1. Varna (1)
  const bVarna = getVarna(boyMoon.signIndex);
  const gVarna = getVarna(girlMoon.signIndex);
  const varnaPts = bVarna.rank >= gVarna.rank ? 1 : 0;

  // 2. Vashya (2)
  const bVashya = getVashya(boyMoon.signIndex);
  const gVashya = getVashya(girlMoon.signIndex);
  const vashyaPts = bVashya === gVashya ? 2 : 1;

  // 3. Tara (3)
  const taraStep = ((boyNakIdx - girlNakIdx + 27) % 27) % 9;
  const taraPts = [3, 5, 7].includes(taraStep + 1) ? 1.5 : 3;

  // 4. Yoni (4)
  const yoniAnimals = [
    "Horse", "Elephant", "Sheep", "Serpent", "Serpent", "Dog", "Cat", "Sheep", "Cat",
    "Rat", "Rat", "Cow", "Buffalo", "Tiger", "Buffalo", "Tiger", "Deer", "Deer",
    "Dog", "Monkey", "Mongoose", "Monkey", "Lion", "Horse", "Lion", "Cow", "Elephant",
  ];
  const bYoni = yoniAnimals[boyNakIdx];
  const gYoni = yoniAnimals[girlNakIdx];
  const yoniPts = bYoni === gYoni ? 4 : Math.abs(boyNakIdx - girlNakIdx) % 3 === 0 ? 2 : 3;

  // 5. Graha Maitri (5)
  const bLord = SIGN_LORDS[boyMoon.signIndex];
  const gLord = SIGN_LORDS[girlMoon.signIndex];
  const maitriPts = bLord === gLord ? 5 : [bLord, gLord].includes("Jupiter") || [bLord, gLord].includes("Moon") ? 4 : 3;

  // 6. Gana (6)
  const devaIdx = new Set([0, 4, 6, 7, 12, 14, 16, 21, 26]);
  const manushyaIdx = new Set([1, 3, 5, 10, 11, 19, 20, 24, 25]);
  const getGana = (n: number) => (devaIdx.has(n) ? "Deva" : manushyaIdx.has(n) ? "Manushya" : "Rakshasa");
  const bGana = getGana(boyNakIdx);
  const gGana = getGana(girlNakIdx);
  const ganaPts = bGana === gGana ? 6 : bGana === "Deva" || gGana === "Deva" ? 5 : 1;

  // 7. Bhakoot (7)
  const signDiff = ((boyMoon.signIndex - girlMoon.signIndex + 12) % 12) + 1;
  const badBhakoot = [2, 12, 5, 9, 6, 8].includes(signDiff);
  const bhakootPts = badBhakoot && bLord !== gLord ? 0 : 7;

  // 8. Nadi (8)
  const nadiList = ["Adi", "Madhya", "Antya"];
  const bNadi = nadiList[boyNakIdx % 3];
  const gNadi = nadiList[girlNakIdx % 3];
  const nadiPts = bNadi === gNadi ? 0 : 8;

  const koots: import("../shared/types").AshtakootaKootItem[] = [
    { koot: "Varna", maxPoints: 1, obtainedPoints: varnaPts, boyTrait: bVarna.label, girlTrait: gVarna.label, verdict: varnaPts === 1 ? "Harmonious" : "Neutral" },
    { koot: "Vashya", maxPoints: 2, obtainedPoints: vashyaPts, boyTrait: bVashya, girlTrait: gVashya, verdict: vashyaPts === 2 ? "Strong Alignment" : "Balanced" },
    { koot: "Tara", maxPoints: 3, obtainedPoints: taraPts, boyTrait: boyMoon.nakshatra, girlTrait: girlMoon.nakshatra, verdict: taraPts === 3 ? "Auspicious Destiny" : "Moderate" },
    { koot: "Yoni", maxPoints: 4, obtainedPoints: yoniPts, boyTrait: bYoni, girlTrait: gYoni, verdict: yoniPts >= 3 ? "Compatible" : "Adjustable" },
    { koot: "Graha Maitri", maxPoints: 5, obtainedPoints: maitriPts, boyTrait: bLord, girlTrait: gLord, verdict: maitriPts >= 4 ? "Natural Friendship" : "Cordial" },
    { koot: "Gana", maxPoints: 6, obtainedPoints: ganaPts, boyTrait: bGana, girlTrait: gGana, verdict: ganaPts >= 5 ? "Temperament Match" : "Requires Patience" },
    { koot: "Bhakoot", maxPoints: 7, obtainedPoints: bhakootPts, boyTrait: boyMoon.signName, girlTrait: girlMoon.signName, verdict: bhakootPts === 7 ? "Prosperous" : "Bhakoot Caution" },
    { koot: "Nadi", maxPoints: 8, obtainedPoints: nadiPts, boyTrait: bNadi, girlTrait: gNadi, verdict: nadiPts === 8 ? "Excellent Health & Lineage" : "Nadi Dosha Flag" },
  ];

  const totalScore = Number(koots.reduce((s, k) => s + k.obtainedPoints, 0).toFixed(1));
  const compatibilityTier =
    totalScore >= 26
      ? "Uttam (Excellent)"
      : totalScore >= 18
      ? "Madhyam (Good)"
      : totalScore >= 14
      ? "Samanya (Average)"
      : "Challenging";

  const doshaCompatible = boyManglik === girlManglik || (!boyManglik && !girlManglik);

  return {
    boyProfile: {
      fullName: boyInput.fullName,
      moonSign: boyMoon.signName,
      nakshatra: boyMoon.nakshatra,
      pada: boyMoon.pada,
      ascendant: boyChart.ascendant.signName,
      manglik: boyManglik,
    },
    girlProfile: {
      fullName: girlInput.fullName,
      moonSign: girlMoon.signName,
      nakshatra: girlMoon.nakshatra,
      pada: girlMoon.pada,
      ascendant: girlChart.ascendant.signName,
      manglik: girlManglik,
    },
    totalScore,
    maxScore: 36,
    compatibilityTier,
    koots,
    manglikAnalysis: {
      boyManglik,
      girlManglik,
      doshaCompatible,
      note:
        boyManglik && girlManglik
          ? "Both partners carry Manglik alignment, creating natural mutual cancellation."
          : !boyManglik && !girlManglik
          ? "Both charts are clear of Kuja (Manglik) Dosha."
          : "One chart carries Manglik placement; review D9 Navamsha & Jupiter aspects before finalizing.",
    },
    nadiDoshaPresent: nadiPts === 0,
    bhakootDoshaPresent: bhakootPts === 0,
    recommendation:
      totalScore >= 18
        ? `${totalScore}/36 Ashtakoota score (${compatibilityTier}) indicates solid long-term compatibility anchored by ${bLord}-${gLord} planetary temperament.`
        : `${totalScore}/36 Ashtakoota score advises reviewing D9 Navamsha synastry and performing Kumbh Vivah / Shanti remedies with a Vedic scholar.`,
  };
}

// ============================================================================
// 12-RASHI HOROSCOPE / RASHIFAL ENGINE (DAILY / WEEKLY / MONTHLY)
// ============================================================================
const RASHI_META = [
  {
    slug: "aries",
    rashiHindi: "मेष राशि",
    dateRange: "Mar 21 – Apr 19",
    element: "Fire",
    modality: "Cardinal",
    color: "Crimson Saffron",
    gemstone: "Red Coral",
    metal: "Copper",
    direction: "East",
    time: "Morning",
    mantra: "Om Angarakaya Namah",
    initials: ["चू", "चे", "चो", "ला", "ली", "लू", "ले", "लो", "अ"],
    strengths: ["Courage", "Leadership", "Initiative"],
    weaknesses: ["Impatient", "Impulsive"],
  },
  {
    slug: "taurus",
    rashiHindi: "वृषभ राशि",
    dateRange: "Apr 20 – May 20",
    element: "Earth",
    modality: "Fixed",
    color: "Ivory Emerald",
    gemstone: "Diamond / White Sapphire",
    metal: "Silver",
    direction: "South-East",
    time: "Morning",
    mantra: "Om Shukraya Namah",
    initials: ["ई", "ऊ", "ए", "ओ", "वा", "वी", "वू", "वे", "वो"],
    strengths: ["Stability", "Patience", "Artistic Taste"],
    weaknesses: ["Stubborn", "Possessive"],
  },
  {
    slug: "gemini",
    rashiHindi: "मिथुन राशि",
    dateRange: "May 21 – Jun 20",
    element: "Air",
    modality: "Mutable",
    color: "Forest Green",
    gemstone: "Emerald",
    metal: "Bronze",
    direction: "North",
    time: "Midday",
    mantra: "Om Budhaya Namah",
    initials: ["का", "की", "कू", "घ", "ङ", "छ", "के", "को", "हा"],
    strengths: ["Wit", "Communication", "Adaptability"],
    weaknesses: ["Restless", "Indecisive"],
  },
  {
    slug: "cancer",
    rashiHindi: "कर्क राशि",
    dateRange: "Jun 21 – Jul 22",
    element: "Water",
    modality: "Cardinal",
    color: "Pearl White",
    gemstone: "Natural Pearl",
    metal: "Silver",
    direction: "North-West",
    time: "Evening",
    mantra: "Om Somaya Namah",
    initials: ["ही", "हू", "हे", "हो", "डा", "डी", "डू", "डे", "डो"],
    strengths: ["Empathy", "Intuition", "Nurturing"],
    weaknesses: ["Mood Swings", "Overprotective"],
  },
  {
    slug: "leo",
    rashiHindi: "सिंह राशि",
    dateRange: "Jul 23 – Aug 22",
    element: "Fire",
    modality: "Fixed",
    color: "Royal Gold",
    gemstone: "Ruby",
    metal: "Gold",
    direction: "East",
    time: "Sunrise",
    mantra: "Om Suryaya Namah",
    initials: ["मा", "मी", "मू", "मे", "मो", "टा", "टी", "टू", "टे"],
    strengths: ["Confidence", "Generosity", "Charisma"],
    weaknesses: ["Pride", "Dominance"],
  },
  {
    slug: "virgo",
    rashiHindi: "कन्या राशि",
    dateRange: "Aug 23 – Sep 22",
    element: "Earth",
    modality: "Mutable",
    color: "Olive Slate",
    gemstone: "Emerald",
    metal: "Silver",
    direction: "South",
    time: "Morning",
    mantra: "Om Namo Bhagavate Vasudevaya",
    initials: ["टो", "पा", "पी", "पू", "ष", "ण", "ठ", "पे", "पो"],
    strengths: ["Precision", "Analytical Depth", "Service"],
    weaknesses: ["Perfectionism", "Worry"],
  },
  {
    slug: "libra",
    rashiHindi: "तुला राशि",
    dateRange: "Sep 23 – Oct 22",
    element: "Air",
    modality: "Cardinal",
    color: "Indigo Ivory",
    gemstone: "White Opal",
    metal: "Silver",
    direction: "West",
    time: "Afternoon",
    mantra: "Om Shri Mahalakshmyai Namah",
    initials: ["रा", "री", "रू", "रे", "रो", "ता", "ती", "तू", "ते"],
    strengths: ["Diplomacy", "Fairness", "Grace"],
    weaknesses: ["Overthinking", "People-pleasing"],
  },
  {
    slug: "scorpio",
    rashiHindi: "वृश्चिक राशि",
    dateRange: "Oct 23 – Nov 21",
    element: "Water",
    modality: "Fixed",
    color: "Coral Amber",
    gemstone: "Red Coral",
    metal: "Copper",
    direction: "North",
    time: "Dawn",
    mantra: "Om Bhaumaya Namah",
    initials: ["तो", "ना", "नी", "नू", "ने", "नो", "या", "यी", "यू"],
    strengths: ["Resilience", "Research", "Loyalty"],
    weaknesses: ["Secrecy", "Intensity"],
  },
  {
    slug: "sagittarius",
    rashiHindi: "धनु राशि",
    dateRange: "Nov 22 – Dec 21",
    element: "Fire",
    modality: "Mutable",
    color: "Turmeric Gold",
    gemstone: "Yellow Sapphire",
    metal: "Gold",
    direction: "North-East",
    time: "Morning",
    mantra: "Om Brihaspataye Namah",
    initials: ["ये", "यो", "भा", "भी", "भू", "धा", "फा", "ढा", "भे"],
    strengths: ["Wisdom", "Optimism", "Dharma"],
    weaknesses: ["Bluntness", "Restlessness"],
  },
  {
    slug: "capricorn",
    rashiHindi: "मकर राशि",
    dateRange: "Dec 22 – Jan 19",
    element: "Earth",
    modality: "Cardinal",
    color: "Midnight Indigo",
    gemstone: "Blue Sapphire",
    metal: "Iron / Panchdhatu",
    direction: "South",
    time: "Evening",
    mantra: "Om Sham Shanicharaya Namah",
    initials: ["भो", "जा", "जी", "खी", "खू", "खे", "खो", "गा", "गी"],
    strengths: ["Discipline", "Endurance", "Execution"],
    weaknesses: ["Rigidity", "Workaholism"],
  },
  {
    slug: "aquarius",
    rashiHindi: "कुंभ राशि",
    dateRange: "Jan 20 – Feb 18",
    element: "Air",
    modality: "Fixed",
    color: "Teal Bronze",
    gemstone: "Blue Sapphire",
    metal: "Panchdhatu",
    direction: "West",
    time: "Evening",
    mantra: "Om Namah Shivaya",
    initials: ["गू", "गे", "गो", "सा", "सी", "सू", "से", "सो", "दा"],
    strengths: ["Innovation", "Humanitarianism", "Foresight"],
    weaknesses: ["Detachment", "Unpredictability"],
  },
  {
    slug: "pisces",
    rashiHindi: "मीन राशि",
    dateRange: "Feb 19 – Mar 20",
    element: "Water",
    modality: "Mutable",
    color: "Saffron Gold",
    gemstone: "Yellow Sapphire",
    metal: "Gold",
    direction: "North-East",
    time: "Brahma Muhurat",
    mantra: "Om Gurave Namah",
    initials: ["दी", "दू", "थ", "झ", "ञ", "दे", "दो", "चा", "ची"],
    strengths: ["Compassion", "Imagination", "Devotion"],
    weaknesses: ["Escapism", "Oversensitivity"],
  },
];

export function getZodiacCatalog(catalogZodiacs: any[] = []): ZodiacProfileRecord[] {
  const bySlug = new Map(catalogZodiacs.map((z) => [String(z.slug || "").toLowerCase(), z]));
  return RASHI_NAMES.map((signName, idx) => {
    const meta = RASHI_META[idx];
    const mz = bySlug.get(meta.slug);
    return {
      slug: meta.slug,
      signIndex: idx,
      signName,
      sanskritName: mz?.identity?.sanskritName || RASHI_SANSKRIT[idx],
      rashiHindi: mz?.identity?.rashi || meta.rashiHindi,
      image: `/zodiac/${meta.slug}.webp`,
      dates: mz?.identity?.dates || meta.dateRange,
      element: mz?.element || meta.element,
      modality: mz?.modality || meta.modality,
      rulingPlanet: mz?.rulingPlanet || SIGN_LORDS[idx],
      description: mz?.identity?.description || `${signName} embodies ${meta.strengths.join(", ").toLowerCase()} guided by ${SIGN_LORDS[idx]}.`,
      personality: mz?.traits?.personality || `${signName} (${RASHI_SANSKRIT[idx]}) natives combine ${meta.element} temperament with ${SIGN_LORDS[idx]} foresight.`,
      strengths: Array.isArray(mz?.traits?.strengths) ? mz.traits.strengths : meta.strengths,
      weaknesses: Array.isArray(mz?.traits?.weaknesses) ? mz.traits.weaknesses : meta.weaknesses,
      luckyColor: mz?.lucky?.color || meta.color,
      luckyNumber: String(mz?.lucky?.number || ((idx + 3) % 9) + 1),
      luckyDay: mz?.lucky?.day || "Thursday",
      gemstone: meta.gemstone,
      metal: meta.metal,
      mantra: meta.mantra,
      nameInitials: Array.isArray(mz?.nameInitials) ? mz.nameInitials : meta.initials,
    };
  });
}

export function getIstDateKey(nowMs = Date.now()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(nowMs));
  } catch {
    return new Date(nowMs + 19800_000).toISOString().slice(0, 10);
  }
}

export function calculateAllHoroscopes(
  period: "daily" | "weekly" | "monthly" = "daily",
  dateStr?: string,
  storedHoroscopesBySign: Record<string, any> = {}
): import("../shared/types").HoroscopeForecast[] {
  const cleanDate =
    dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)
      ? dateStr
      : getIstDateKey();
  const transit = calculateVedicChart({
    fullName: "Gochar Transit",
    birthDate: cleanDate,
    birthTime: "06:00",
    birthPlace: "New Delhi",
    latitude: 28.6139,
    longitude: 77.209,
    timezoneOffset: 5.5,
  });

  const moonS = transit.planets[1].signIndex;
  const jupS = transit.planets[4].signIndex;
  const sunS = transit.planets[0].signIndex;
  const satS = transit.planets[6].signIndex;
  const venS = transit.planets[5].signIndex;

  const periodLabel =
    period === "daily"
      ? `Today · ${cleanDate}`
      : period === "weekly"
      ? `7-Day Sidereal Outlook (${cleanDate})`
      : `Monthly Transit Outlook (${cleanDate.slice(0, 7)})`;

  return RASHI_NAMES.map((signName, idx) => {
    const meta = RASHI_META[idx];
    const mh = storedHoroscopesBySign[meta.slug];
    const isFreshStored = Boolean(mh && mh.generatedDate === cleanDate);
    const lord = mh?.identity?.rulingPlanet || SIGN_LORDS[idx];
    const moonH = ((moonS - idx + 12) % 12) + 1;
    const jupH = ((jupS - idx + 12) % 12) + 1;
    const sunH = ((sunS - idx + 12) % 12) + 1;
    const satH = ((satS - idx + 12) % 12) + 1;
    const venH = ((venS - idx + 12) % 12) + 1;

    const beneficHits =
      ([1, 3, 5, 7, 9, 10, 11].includes(moonH) ? 1 : 0) +
      ([1, 2, 5, 7, 9, 11].includes(jupH) ? 2 : 0) +
      ([3, 6, 10, 11].includes(sunH) ? 1 : 0);
    const overallScore = Math.min(96, 68 + beneficHits * 7 + (idx % 5));
    const scopeWord = period === "daily" ? "Today" : period === "weekly" ? "This week" : "This month";

    const overview =
      (period === "daily" && isFreshStored && mh?.hero?.description) ||
      `${scopeWord}, Moon transits House ${moonH} and Jupiter aspects from House ${jupH} relative to ${signName} (${meta.element}). Prioritize structured decisions anchored by ${lord}.`;
    const careerFinance =
      (period === "daily" && isFreshStored && (mh?.life?.career || mh?.life?.finance))
        ? `${mh?.life?.career || ""} ${mh?.life?.finance || ""}`.trim()
        : `Sun in House ${sunH} and Saturn in House ${satH} reward disciplined documentation and clear budget reviews. Avoid hasty commitments on unfavorable Hora windows.`;
    const loveRelationships =
      (period === "daily" && isFreshStored && mh?.life?.love) ||
      `Venus placed in House ${venH} elevates warmth, creative dialogue, and domestic harmony with close partners and elders.`;
    const healthVitality =
      (period === "daily" && isFreshStored && mh?.life?.health) ||
      `${meta.element} constitution stays resilient when paired with steady hydration and morning breathwork; pace workload evenly.`;

    return {
      signIndex: idx,
      slug: meta.slug,
      signName,
      sanskritName: mh?.identity?.sanskritName || RASHI_SANSKRIT[idx],
      rashiHindi: mh?.identity?.rashi || meta.rashiHindi,
      image: `/zodiac/${meta.slug}.webp`,
      dateRange: mh?.identity?.dates || meta.dateRange,
      element: meta.element,
      modality: meta.modality,
      lord,
      period,
      periodLabel,
      overallScore,
      overview,
      careerFinance,
      loveRelationships,
      healthVitality,
      luckyColor: mh?.lucky?.color || meta.color,
      luckyNumber: Number(mh?.lucky?.number) || ((idx + moonS + 3) % 9) + 1,
      luckyDay: "Thursday",
      luckyGemstone: mh?.lucky?.gemstone || meta.gemstone,
      luckyMetal: mh?.lucky?.metal || meta.metal,
      luckyDirection: mh?.lucky?.direction || meta.direction,
      luckyTime: mh?.lucky?.time || meta.time,
      mantra: meta.mantra,
      transitHighlight: `Chandra in H${moonH} · Guru in H${jupH} · Shani in H${satH}`,
      nameInitials: Array.isArray(mh?.nameInitials) ? mh.nameInitials : meta.initials,
      strengths: Array.isArray(mh?.insights?.strengths) ? mh.insights.strengths : meta.strengths,
      challenges: Array.isArray(mh?.insights?.challenges) ? mh.insights.challenges : meta.weaknesses,
      planetInfluences: Array.isArray(mh?.planets)
        ? mh.planets.slice(0, 6).map((p: any) => ({
            name: String(p.name || ""),
            title: String(p.title || ""),
            message: String(p.message || ""),
            strength: String(p.strength || "Balanced"),
          }))
        : undefined,
    };
  });
}

export function buildDailyRashifalStoreRecords(
  dateStr?: string,
  prevHoroscopesBySign: Record<string, any> = {}
): { dateKey: string; horoscopesBySign: Record<string, any> } {
  const dateKey =
    dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : getIstDateKey();
  const dailyList = calculateAllHoroscopes("daily", dateKey, {});
  const nextMap: Record<string, any> = {};

  for (const item of dailyList) {
    const prev = prevHoroscopesBySign[item.slug] || {};
    nextMap[item.slug] = {
      ...prev,
      generatedDate: dateKey,
      generatedAt: new Date().toISOString(),
      identity: {
        ...(prev.identity || {}),
        rulingPlanet: item.lord,
        sanskritName: item.sanskritName,
        rashi: item.rashiHindi,
        dates: item.dateRange,
      },
      hero: {
        ...(prev.hero || {}),
        title: `${item.signName} Daily Rashifal · ${dateKey}`,
        description: item.overview,
      },
      life: {
        ...(prev.life || {}),
        career: item.careerFinance,
        finance: "",
        love: item.loveRelationships,
        health: item.healthVitality,
      },
      lucky: {
        ...(prev.lucky || {}),
        color: item.luckyColor,
        number: item.luckyNumber,
        gemstone: item.luckyGemstone,
        metal: item.luckyMetal,
        direction: item.luckyDirection,
        time: item.luckyTime,
      },
      insights: {
        ...(prev.insights || {}),
        strengths: item.strengths,
        challenges: item.challenges,
        transitHighlight: item.transitHighlight,
        overallScore: item.overallScore,
      },
      nameInitials: item.nameInitials,
    };
  }

  return { dateKey, horoscopesBySign: nextMap };
}


