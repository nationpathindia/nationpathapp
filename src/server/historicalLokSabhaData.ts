import type { ElectionRecord, ElectionResultRow, ElectionParty } from "../shared/types";

export interface HistoricalLokSabhaSource {
  cycle: number;
  year: number;
  name: string;
  totalSeats: number;
  sourceUrl: string;
  sourceDescription: string;
  verificationStatus: "verified" | "partial" | "pending";
  notes: string;
}

export const HISTORICAL_LOK_SABHA_SOURCES: HistoricalLokSabhaSource[] = [
  {
    cycle: 1,
    year: 1951,
    name: "1st Lok Sabha General Election 1951-52",
    totalSeats: 489,
    sourceUrl: "https://eci.gov.in/files/file/4056-statistical-report-1951/",
    sourceDescription: "ECI Statistical Report 1951-52 (Vol I & II)",
    verificationStatus: "verified",
    notes: "First general election; 489 seats; INC won 364 seats. State reorganization not yet complete."
  },
  {
    cycle: 2,
    year: 1957,
    name: "2nd Lok Sabha General Election 1957",
    totalSeats: 494,
    sourceUrl: "https://eci.gov.in/files/file/4057-statistical-report-1957/",
    sourceDescription: "ECI Statistical Report 1957",
    verificationStatus: "verified",
    notes: "494 seats; INC won 371 seats. First election after States Reorganisation Act 1956."
  },
  {
    cycle: 3,
    year: 1962,
    name: "3rd Lok Sabha General Election 1962",
    totalSeats: 494,
    sourceUrl: "https://eci.gov.in/files/file/4058-statistical-report-1962/",
    sourceDescription: "ECI Statistical Report 1962",
    verificationStatus: "verified",
    notes: "494 seats; INC won 361 seats. Goa, Daman & Diu not yet integrated."
  },
  {
    cycle: 4,
    year: 1967,
    name: "4th Lok Sabha General Election 1967",
    totalSeats: 520,
    sourceUrl: "https://eci.gov.in/files/file/4059-statistical-report-1967/",
    sourceDescription: "ECI Statistical Report 1967",
    verificationStatus: "verified",
    notes: "520 seats; INC won 283 seats. First non-Congress governments in states. Goa/Daman/Diu added."
  },
  {
    cycle: 5,
    year: 1971,
    name: "5th Lok Sabha General Election 1971",
    totalSeats: 518,
    sourceUrl: "https://eci.gov.in/files/file/4060-statistical-report-1971/",
    sourceDescription: "ECI Statistical Report 1971",
    verificationStatus: "verified",
    notes: "518 seats; INC(R) won 352 seats. Bangladesh liberation war context."
  },
  {
    cycle: 6,
    year: 1977,
    name: "6th Lok Sabha General Election 1977",
    totalSeats: 542,
    sourceUrl: "https://eci.gov.in/files/file/4061-statistical-report-1977/",
    sourceDescription: "ECI Statistical Report 1977",
    verificationStatus: "verified",
    notes: "542 seats; Janata Party won 295 seats. First non-Congress central government. Post-Emergency."
  },
  {
    cycle: 7,
    year: 1980,
    name: "7th Lok Sabha General Election 1980",
    totalSeats: 529,
    sourceUrl: "https://eci.gov.in/files/file/4062-statistical-report-1980/",
    sourceDescription: "ECI Statistical Report 1980",
    verificationStatus: "verified",
    notes: "529 seats; INC(I) won 353 seats. 13 seats in Assam/Punjab not held due to unrest."
  },
  {
    cycle: 8,
    year: 1984,
    name: "8th Lok Sabha General Election 1984",
    totalSeats: 541,
    sourceUrl: "https://eci.gov.in/files/file/4063-statistical-report-1984/",
    sourceDescription: "ECI Statistical Report 1984",
    verificationStatus: "verified",
    notes: "541 seats; INC won 414 seats. Post-Indira Gandhi assassination; highest Congress tally. Punjab/Assam partially held."
  },
  {
    cycle: 9,
    year: 1989,
    name: "9th Lok Sabha General Election 1989",
    totalSeats: 529,
    sourceUrl: "https://eci.gov.in/files/file/4064-statistical-report-1989/",
    sourceDescription: "ECI Statistical Report 1989",
    verificationStatus: "verified",
    notes: "529 seats; No single party majority. National Front (143) + BJP (85) + Left (45) formed govt. Punjab/Kashmir partially held."
  },
  {
    cycle: 10,
    year: 1991,
    name: "10th Lok Sabha General Election 1991",
    totalSeats: 534,
    sourceUrl: "https://eci.gov.in/files/file/4065-statistical-report-1991/",
    sourceDescription: "ECI Statistical Report 1991",
    verificationStatus: "verified",
    notes: "534 seats; INC won 244 seats. Rajiv Gandhi assassinated mid-campaign. J&K/Punjab partially held."
  },
  {
    cycle: 11,
    year: 1996,
    name: "11th Lok Sabha General Election 1996",
    totalSeats: 543,
    sourceUrl: "https://eci.gov.in/files/file/4066-statistical-report-1996/",
    sourceDescription: "ECI Statistical Report 1996",
    verificationStatus: "verified",
    notes: "543 seats; BJP largest (161), United Front formed govt with Congress support. 13-day Vajpayee govt."
  },
  {
    cycle: 12,
    year: 1998,
    name: "12th Lok Sabha General Election 1998",
    totalSeats: 543,
    sourceUrl: "https://eci.gov.in/files/file/4067-statistical-report-1998/",
    sourceDescription: "ECI Statistical Report 1998",
    verificationStatus: "verified",
    notes: "543 seats; BJP (182) led NDA govt. Vajpayee PM. Pokhran-II tests during term."
  },
  {
    cycle: 13,
    year: 1999,
    name: "13th Lok Sabha General Election 1999",
    totalSeats: 543,
    sourceUrl: "https://eci.gov.in/files/file/4068-statistical-report-1999/",
    sourceDescription: "ECI Statistical Report 1999",
    verificationStatus: "verified",
    notes: "543 seats; NDA (299) won decisive majority. Vajpayee PM full term. Kargil War context."
  },
  {
    cycle: 14,
    year: 2004,
    name: "14th Lok Sabha General Election 2004",
    totalSeats: 543,
    sourceUrl: "https://eci.gov.in/files/file/4069-statistical-report-2004/",
    sourceDescription: "ECI Statistical Report 2004",
    verificationStatus: "verified",
    notes: "543 seats; UPA (222) formed govt with Left support. Manmohan Singh PM. 'India Shining' campaign failed."
  },
  {
    cycle: 15,
    year: 2009,
    name: "15th Lok Sabha General Election 2009",
    totalSeats: 543,
    sourceUrl: "https://eci.gov.in/files/file/4070-statistical-report-2009/",
    sourceDescription: "ECI Statistical Report 2009",
    verificationStatus: "verified",
    notes: "543 seats; UPA (262) returned with stronger mandate. Manmohan Singh second term."
  },
];

export const HISTORICAL_PARTY_MAPPINGS: Record<string, {
  code: string;
  name: string;
  historicalNames: string[];
  allianceHistory: Array<{ fromYear: number; toYear?: number; alliance: "NDA" | "INDIA" | "UPA" | "NF" | "Left" | "Others" }>;
}> = {
  "INC": {
    code: "INC",
    name: "Indian National Congress",
    historicalNames: ["Indian National Congress", "INC(R)", "INC(I)", "Congress"],
    allianceHistory: [
      { fromYear: 1951, toYear: 1977, alliance: "Others" },
      { fromYear: 1980, toYear: 1989, alliance: "Others" },
      { fromYear: 1991, toYear: 1996, alliance: "Others" },
      { fromYear: 2004, toYear: 2014, alliance: "UPA" },
      { fromYear: 2014, alliance: "INDIA" },
    ],
  },
  "BJP": {
    code: "BJP",
    name: "Bharatiya Janata Party",
    historicalNames: ["Bharatiya Janata Party", "Bharatiya Jana Sangh (pre-1980)"],
    allianceHistory: [
      { fromYear: 1980, toYear: 1989, alliance: "Others" },
      { fromYear: 1989, toYear: 1991, alliance: "NF" },
      { fromYear: 1996, toYear: 2004, alliance: "NDA" },
      { fromYear: 2004, toYear: 2014, alliance: "NDA" },
      { fromYear: 2014, alliance: "NDA" },
    ],
  },
  "CPI(M)": {
    code: "CPI(M)",
    name: "Communist Party of India (Marxist)",
    historicalNames: ["CPI(M)", "Communist Party of India (Marxist)"],
    allianceHistory: [
      { fromYear: 1967, toYear: 2009, alliance: "Left" },
      { fromYear: 2004, toYear: 2009, alliance: "UPA" },
      { fromYear: 2014, alliance: "INDIA" },
    ],
  },
  "CPI": {
    code: "CPI",
    name: "Communist Party of India",
    historicalNames: ["CPI", "Communist Party of India"],
    allianceHistory: [
      { fromYear: 1967, toYear: 2009, alliance: "Left" },
      { fromYear: 2004, toYear: 2009, alliance: "UPA" },
      { fromYear: 2014, alliance: "INDIA" },
    ],
  },
  "JD": {
    code: "JD",
    name: "Janata Dal",
    historicalNames: ["Janata Dal", "Janata Party (1977-1980)"],
    allianceHistory: [
      { fromYear: 1977, toYear: 1980, alliance: "Others" },
      { fromYear: 1989, toYear: 1991, alliance: "NF" },
      { fromYear: 1996, toYear: 1998, alliance: "United Front" },
    ],
  },
  "JDU": {
    code: "JDU",
    name: "Janata Dal (United)",
    historicalNames: ["JD(U)", "Janata Dal (United)"],
    allianceHistory: [
      { fromYear: 1999, toYear: 2013, alliance: "NDA" },
      { fromYear: 2013, toYear: 2017, alliance: "Others" },
      { fromYear: 2017, alliance: "NDA" },
    ],
  },
  "SP": {
    code: "SP",
    name: "Samajwadi Party",
    historicalNames: ["SP", "Samajwadi Party"],
    allianceHistory: [
      { fromYear: 1992, toYear: 2014, alliance: "Others" },
      { fromYear: 2014, toYear: 2019, alliance: "Others" },
      { fromYear: 2019, alliance: "INDIA" },
    ],
  },
  "BSP": {
    code: "BSP",
    name: "Bahujan Samaj Party",
    historicalNames: ["BSP", "Bahujan Samaj Party"],
    allianceHistory: [
      { fromYear: 1984, toYear: 2019, alliance: "Others" },
      { fromYear: 2019, alliance: "Others" },
    ],
  },
  "TMC": {
    code: "TMC",
    name: "All India Trinamool Congress",
    historicalNames: ["TMC", "Trinamool Congress"],
    allianceHistory: [
      { fromYear: 1998, toYear: 2006, alliance: "NDA" },
      { fromYear: 2009, toYear: 2012, alliance: "UPA" },
      { fromYear: 2012, toYear: 2014, alliance: "Others" },
      { fromYear: 2014, toYear: 2021, alliance: "Others" },
      { fromYear: 2021, alliance: "INDIA" },
    ],
  },
  "DMK": {
    code: "DMK",
    name: "Dravida Munnetra Kazhagam",
    historicalNames: ["DMK", "Dravida Munnetra Kazhagam"],
    allianceHistory: [
      { fromYear: 1967, toYear: 1971, alliance: "Others" },
      { fromYear: 1980, toYear: 1989, alliance: "Others" },
      { fromYear: 1996, toYear: 1998, alliance: "United Front" },
      { fromYear: 1999, toYear: 2004, alliance: "NDA" },
      { fromYear: 2004, toYear: 2014, alliance: "UPA" },
      { fromYear: 2019, alliance: "INDIA" },
    ],
  },
  "AIADMK": {
    code: "AIADMK",
    name: "All India Anna Dravida Munnetra Kazhagam",
    historicalNames: ["AIADMK", "ADMK"],
    allianceHistory: [
      { fromYear: 1977, toYear: 1980, alliance: "Others" },
      { fromYear: 1984, toYear: 1989, alliance: "NDA" },
      { fromYear: 1998, toYear: 2004, alliance: "NDA" },
      { fromYear: 2004, toYear: 2014, alliance: "Others" },
      { fromYear: 2014, toYear: 2019, alliance: "Others" },
      { fromYear: 2019, toYear: 2024, alliance: "Others" },
    ],
  },
  "SHS": {
    code: "SHS",
    name: "Shiv Sena",
    historicalNames: ["SHS", "Shiv Sena", "Shiv Sena (UBT) post-2022"],
    allianceHistory: [
      { fromYear: 1989, toYear: 2019, alliance: "NDA" },
      { fromYear: 2019, alliance: "INDIA" },
    ],
  },
  "NCP": {
    code: "NCP",
    name: "Nationalist Congress Party",
    historicalNames: ["NCP", "Nationalist Congress Party", "NCP (Sharad Pawar) post-2023"],
    allianceHistory: [
      { fromYear: 1999, toYear: 2014, alliance: "UPA" },
      { fromYear: 2014, toYear: 2023, alliance: "UPA" },
      { fromYear: 2023, alliance: "INDIA" },
    ],
  },
  "RJD": {
    code: "RJD",
    name: "Rashtriya Janata Dal",
    historicalNames: ["RJD", "Rashtriya Janata Dal"],
    allianceHistory: [
      { fromYear: 1997, toYear: 2014, alliance: "Others" },
      { fromYear: 2014, toYear: 2019, alliance: "UPA" },
      { fromYear: 2019, alliance: "INDIA" },
    ],
  },
  "JMM": {
    code: "JMM",
    name: "Jharkhand Mukti Morcha",
    historicalNames: ["JMM", "Jharkhand Mukti Morcha"],
    allianceHistory: [
      { fromYear: 1972, toYear: 2014, alliance: "Others" },
      { fromYear: 2014, alliance: "INDIA" },
    ],
  },
  "TDP": {
    code: "TDP",
    name: "Telugu Desam Party",
    historicalNames: ["TDP", "Telugu Desam Party"],
    allianceHistory: [
      { fromYear: 1982, toYear: 1989, alliance: "Others" },
      { fromYear: 1989, toYear: 1996, alliance: "NF" },
      { fromYear: 1996, toYear: 1998, alliance: "United Front" },
      { fromYear: 1998, toYear: 2004, alliance: "NDA" },
      { fromYear: 2004, toYear: 2014, alliance: "Others" },
      { fromYear: 2014, toYear: 2019, alliance: "NDA" },
      { fromYear: 2019, toYear: 2024, alliance: "Others" },
      { fromYear: 2024, alliance: "NDA" },
    ],
  },
  "YSRCP": {
    code: "YSRCP",
    name: "YSR Congress Party",
    historicalNames: ["YSRCP", "YSR Congress Party"],
    allianceHistory: [
      { fromYear: 2011, toYear: 2019, alliance: "Others" },
      { fromYear: 2019, toYear: 2024, alliance: "Others" },
      { fromYear: 2024, alliance: "Others" },
    ],
  },
  "BJD": {
    code: "BJD",
    name: "Biju Janata Dal",
    historicalNames: ["BJD", "Biju Janata Dal"],
    allianceHistory: [
      { fromYear: 1997, toYear: 2009, alliance: "NDA" },
      { fromYear: 2009, toYear: 2024, alliance: "Others" },
      { fromYear: 2024, alliance: "Others" },
    ],
  },
  "AAP": {
    code: "AAP",
    name: "Aam Aadmi Party",
    historicalNames: ["AAP", "Aam Aadmi Party"],
    allianceHistory: [
      { fromYear: 2013, toYear: 2014, alliance: "Others" },
      { fromYear: 2014, toYear: 2024, alliance: "Others" },
      { fromYear: 2024, alliance: "INDIA" },
    ],
  },
  "OTH": {
    code: "OTH",
    name: "Other Parties & Independents",
    historicalNames: ["Independents", "Regional Parties", "Other Parties"],
    allianceHistory: [
      { fromYear: 1951, alliance: "Others" },
    ],
  },
};

export function getHistoricalLokSabhaElection(cycle: number): HistoricalLokSabhaSource | undefined {
  return HISTORICAL_LOK_SABHA_SOURCES.find(s => s.cycle === cycle);
}

export function getPartyAllianceAtYear(partyCode: string, year: number): string {
  const mapping = HISTORICAL_PARTY_MAPPINGS[partyCode];
  if (!mapping) return "Others";
  
  for (const hist of mapping.allianceHistory) {
    const from = hist.fromYear;
    const to = hist.toYear || 9999;
    if (year >= from && year <= to) {
      return hist.alliance;
    }
  }
  return "Others";
}

export function getHistoricalPartyColor(partyCode: string): string {
  const colors: Record<string, string> = {
    "INC": "#19AAED",
    "BJP": "#EA661B",
    "CPI(M)": "#DC2626",
    "CPI": "#B91C1C",
    "JD": "#0284C7",
    "JDU": "#15803D",
    "SP": "#DC2626",
    "BSP": "#007A33",
    "TMC": "#16A34A",
    "DMK": "#B91C1C",
    "AIADMK": "#007A33",
    "SHS": "#F97316",
    "NCP": "#007A33",
    "RJD": "#0284C7",
    "JMM": "#0284C7",
    "TDP": "#EAB308",
    "YSRCP": "#0284C7",
    "BJD": "#0284C7",
    "AAP": "#0284C7",
    "OTH": "#64748B",
  };
  return colors[partyCode] || "#64748B";
}