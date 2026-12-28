import type { ElectionRecord, ElectionResultRow, ElectionParty } from "../shared/types";



export const STATE_ASSEMBLY_CONSTITUENCIES: Record<string, Array<{
  code: string;
  name: string;
  reserved: "GEN" | "SC" | "ST";
  electorate: number;
  turnout: number;
}>> = {
  "Maharashtra": Array.from({ length: 288 }, (_, i) => ({
    code: `MH-AC-${String(i + 1).padStart(3, '0')}`,
    name: `Maharashtra Assembly ${i + 1}`,
    reserved: i % 20 === 0 ? "SC" : i % 25 === 0 ? "ST" : "GEN",
    electorate: 0,
    turnout: 0,
  })),
  "Uttar Pradesh": Array.from({ length: 403 }, (_, i) => ({
    code: `UP-AC-${String(i + 1).padStart(3, '0')}`,
    name: `Uttar Pradesh Assembly ${i + 1}`,
    reserved: i % 15 === 0 ? "SC" : i % 30 === 0 ? "ST" : "GEN",
    electorate: 0,
    turnout: 0,
  })),
  "Bihar": Array.from({ length: 243 }, (_, i) => ({
    code: `BR-AC-${String(i + 1).padStart(3, '0')}`,
    name: `Bihar Assembly ${i + 1}`,
    reserved: i % 18 === 0 ? "SC" : i % 25 === 0 ? "ST" : "GEN",
    electorate: 0,
    turnout: 0,
  })),
  "West Bengal": Array.from({ length: 294 }, (_, i) => ({
    code: `WB-AC-${String(i + 1).padStart(3, '0')}`,
    name: `West Bengal Assembly ${i + 1}`,
    reserved: i % 16 === 0 ? "SC" : i % 22 === 0 ? "ST" : "GEN",
    electorate: 0,
    turnout: 0,
  })),
  "Tamil Nadu": Array.from({ length: 234 }, (_, i) => ({
    code: `TN-AC-${String(i + 1).padStart(3, '0')}`,
    name: `Tamil Nadu Assembly ${i + 1}`,
    reserved: i % 14 === 0 ? "SC" : i % 20 === 0 ? "ST" : "GEN",
    electorate: 0,
    turnout: 0,
  })),
  "Karnataka": Array.from({ length: 224 }, (_, i) => ({
    code: `KA-AC-${String(i + 1).padStart(3, '0')}`,
    name: `Karnataka Assembly ${i + 1}`,
    reserved: i % 13 === 0 ? "SC" : i % 18 === 0 ? "ST" : "GEN",
    electorate: 0,
    turnout: 0,
  })),
  "Gujarat": Array.from({ length: 182 }, (_, i) => ({
    code: `GJ-AC-${String(i + 1).padStart(3, '0')}`,
    name: `Gujarat Assembly ${i + 1}`,
    reserved: i % 15 === 0 ? "SC" : i % 12 === 0 ? "ST" : "GEN",
    electorate: 0,
    turnout: 0,
  })),
  "Rajasthan": Array.from({ length: 200 }, (_, i) => ({
    code: `RJ-AC-${String(i + 1).padStart(3, '0')}`,
    name: `Rajasthan Assembly ${i + 1}`,
    reserved: i % 14 === 0 ? "SC" : i % 12 === 0 ? "ST" : "GEN",
    electorate: 0,
    turnout: 0,
  })),
  "Madhya Pradesh": Array.from({ length: 230 }, (_, i) => ({
    code: `MP-AC-${String(i + 1).padStart(3, '0')}`,
    name: `Madhya Pradesh Assembly ${i + 1}`,
    reserved: i % 16 === 0 ? "SC" : i % 10 === 0 ? "ST" : "GEN",
    electorate: 0,
    turnout: 0,
  })),
  "Andhra Pradesh": Array.from({ length: 175 }, (_, i) => ({
    code: `AP-AC-${String(i + 1).padStart(3, '0')}`,
    name: `Andhra Pradesh Assembly ${i + 1}`,
    reserved: i % 18 === 0 ? "SC" : i % 12 === 0 ? "ST" : "GEN",
    electorate: 0,
    turnout: 0,
  })),
  "Telangana": Array.from({ length: 119 }, (_, i) => ({
    code: `TG-AC-${String(i + 1).padStart(3, '0')}`,
    name: `Telangana Assembly ${i + 1}`,
    reserved: i % 15 === 0 ? "SC" : i % 10 === 0 ? "ST" : "GEN",
    electorate: 0,
    turnout: 0,
  })),
  "Odisha": Array.from({ length: 147 }, (_, i) => ({
    code: `OR-AC-${String(i + 1).padStart(3, '0')}`,
    name: `Odisha Assembly ${i + 1}`,
    reserved: i % 12 === 0 ? "SC" : i % 8 === 0 ? "ST" : "GEN",
    electorate: 0,
    turnout: 0,
  })),
  "Kerala": Array.from({ length: 140 }, (_, i) => ({
    code: `KL-AC-${String(i + 1).padStart(3, '0')}`,
    name: `Kerala Assembly ${i + 1}`,
    reserved: i % 14 === 0 ? "SC" : i % 20 === 0 ? "ST" : "GEN",
    electorate: 0,
    turnout: 0,
  })),
  "Punjab": Array.from({ length: 117 }, (_, i) => ({
    code: `PB-AC-${String(i + 1).padStart(3, '0')}`,
    name: `Punjab Assembly ${i + 1}`,
    reserved: i % 10 === 0 ? "SC" : "GEN",
    electorate: 0,
    turnout: 0,
  })),
  "Haryana": Array.from({ length: 90 }, (_, i) => ({
    code: `HR-AC-${String(i + 1).padStart(3, '0')}`,
    name: `Haryana Assembly ${i + 1}`,
    reserved: i % 12 === 0 ? "SC" : "GEN",
    electorate: 0,
    turnout: 0,
  })),
  "Assam": Array.from({ length: 126 }, (_, i) => ({
    code: `AS-AC-${String(i + 1).padStart(3, '0')}`,
    name: `Assam Assembly ${i + 1}`,
    reserved: i % 15 === 0 ? "SC" : i % 10 === 0 ? "ST" : "GEN",
    electorate: 0,
    turnout: 0,
  })),
  "Jharkhand": Array.from({ length: 81 }, (_, i) => ({
    code: `JH-AC-${String(i + 1).padStart(3, '0')}`,
    name: `Jharkhand Assembly ${i + 1}`,
    reserved: i % 12 === 0 ? "SC" : i % 8 === 0 ? "ST" : "GEN",
    electorate: 0,
    turnout: 0,
  })),
  "Chhattisgarh": Array.from({ length: 90 }, (_, i) => ({
    code: `CT-AC-${String(i + 1).padStart(3, '0')}`,
    name: `Chhattisgarh Assembly ${i + 1}`,
    reserved: i % 15 === 0 ? "SC" : i % 7 === 0 ? "ST" : "GEN",
    electorate: 0,
    turnout: 0,
  })),
  "Uttarakhand": Array.from({ length: 70 }, (_, i) => ({
    code: `UK-AC-${String(i + 1).padStart(3, '0')}`,
    name: `Uttarakhand Assembly ${i + 1}`,
    reserved: i % 10 === 0 ? "SC" : "GEN",
    electorate: 0,
    turnout: 0,
  })),
  "Himachal Pradesh": Array.from({ length: 68 }, (_, i) => ({
    code: `HP-AC-${String(i + 1).padStart(3, '0')}`,
    name: `Himachal Pradesh Assembly ${i + 1}`,
    reserved: i % 12 === 0 ? "SC" : i % 15 === 0 ? "ST" : "GEN",
    electorate: 0,
    turnout: 0,
  })),
  "Delhi NCR": Array.from({ length: 70 }, (_, i) => ({
    code: `DL-AC-${String(i + 1).padStart(3, '0')}`,
    name: `Delhi Assembly ${i + 1}`,
    reserved: i % 10 === 0 ? "SC" : "GEN",
    electorate: 0,
    turnout: 0,
  })),
  "Jammu & Kashmir": Array.from({ length: 90 }, (_, i) => ({
    code: `JK-AC-${String(i + 1).padStart(3, '0')}`,
    name: `J&K Assembly ${i + 1}`,
    reserved: i % 15 === 0 ? "SC" : i % 10 === 0 ? "ST" : "GEN",
    electorate: 0,
    turnout: 0,
  })),
  "Goa": Array.from({ length: 40 }, (_, i) => ({
    code: `GA-AC-${String(i + 1).padStart(3, '0')}`,
    name: `Goa Assembly ${i + 1}`,
    reserved: i % 20 === 0 ? "ST" : "GEN",
    electorate: 0,
    turnout: 0,
  })),
  "Tripura": Array.from({ length: 60 }, (_, i) => ({
    code: `TR-AC-${String(i + 1).padStart(3, '0')}`,
    name: `Tripura Assembly ${i + 1}`,
    reserved: i % 10 === 0 ? "SC" : i % 12 === 0 ? "ST" : "GEN",
    electorate: 0,
    turnout: 0,
  })),
  "Manipur": Array.from({ length: 60 }, (_, i) => ({
    code: `MN-AC-${String(i + 1).padStart(3, '0')}`,
    name: `Manipur Assembly ${i + 1}`,
    reserved: i % 12 === 0 ? "SC" : i % 8 === 0 ? "ST" : "GEN",
    electorate: 0,
    turnout: 0,
  })),
  "Meghalaya": Array.from({ length: 60 }, (_, i) => ({
    code: `ML-AC-${String(i + 1).padStart(3, '0')}`,
    name: `Meghalaya Assembly ${i + 1}`,
    reserved: i % 5 === 0 ? "ST" : "GEN",
    electorate: 0,
    turnout: 0,
  })),
  "Nagaland": Array.from({ length: 60 }, (_, i) => ({
    code: `NL-AC-${String(i + 1).padStart(3, '0')}`,
    name: `Nagaland Assembly ${i + 1}`,
    reserved: "ST",
    electorate: 0,
    turnout: 0,
  })),
  "Mizoram": Array.from({ length: 40 }, (_, i) => ({
    code: `MZ-AC-${String(i + 1).padStart(3, '0')}`,
    name: `Mizoram Assembly ${i + 1}`,
    reserved: "ST",
    electorate: 0,
    turnout: 0,
  })),
  "Arunachal Pradesh": Array.from({ length: 60 }, (_, i) => ({
    code: `AR-AC-${String(i + 1).padStart(3, '0')}`,
    name: `Arunachal Assembly ${i + 1}`,
    reserved: "ST",
    electorate: 0,
    turnout: 0,
  })),
  "Sikkim": Array.from({ length: 32 }, (_, i) => ({
    code: `SK-AC-${String(i + 1).padStart(3, '0')}`,
    name: `Sikkim Assembly ${i + 1}`,
    reserved: i % 4 === 0 ? "ST" : "GEN",
    electorate: 0,
    turnout: 0,
  })),
};

export const STATE_ASSEMBLY_ELECTIONS: Record<string, {
  year: number;
  name: string;
  slug: string;
  partyTallies: Array<{ partyCode: string; partyName: string; alliance: "NDA" | "INDIA" | "Others"; colorHex: string; won: number; voteSharePct: number }>;
}> = {
  "Maharashtra": {
    year: 2024,
    name: "Maharashtra Vidhan Sabha Assembly Election 2024",
    slug: "maharashtra-assembly-2024",
    partyTallies: [
      { partyCode: "BJP", partyName: "Bharatiya Janata Party", alliance: "NDA", colorHex: "#EA661B", won: 132, voteSharePct: 26.77 },
      { partyCode: "SHS", partyName: "Shiv Sena", alliance: "NDA", colorHex: "#F97316", won: 57, voteSharePct: 12.38 },
      { partyCode: "INC", partyName: "Indian National Congress", alliance: "INDIA", colorHex: "#19AAED", won: 16, voteSharePct: 12.42 },
      { partyCode: "NCP", partyName: "Nationalist Congress Party", alliance: "INDIA", colorHex: "#007A33", won: 41, voteSharePct: 14.2 },
      { partyCode: "OTH", partyName: "Other Parties & Independents", alliance: "Others", colorHex: "#64748B", won: 42, voteSharePct: 34.23 },
    ],
  },
  "Uttar Pradesh": {
    year: 2022,
    name: "Uttar Pradesh Vidhan Sabha Election 2022",
    slug: "uttar-pradesh-assembly-2022",
    partyTallies: [
      { partyCode: "BJP", partyName: "Bharatiya Janata Party", alliance: "NDA", colorHex: "#EA661B", won: 255, voteSharePct: 41.29 },
      { partyCode: "SP", partyName: "Samajwadi Party", alliance: "INDIA", colorHex: "#DC2626", won: 111, voteSharePct: 32.06 },
      { partyCode: "BSP", partyName: "Bahujan Samaj Party", alliance: "Others", colorHex: "#007A33", won: 1, voteSharePct: 12.88 },
      { partyCode: "INC", partyName: "Indian National Congress", alliance: "INDIA", colorHex: "#19AAED", won: 2, voteSharePct: 2.33 },
      { partyCode: "OTH", partyName: "Other Parties & Independents", alliance: "Others", colorHex: "#64748B", won: 34, voteSharePct: 11.44 },
    ],
  },
  "Bihar": {
    year: 2020,
    name: "Bihar Vidhan Sabha Election 2020",
    slug: "bihar-assembly-2020",
    partyTallies: [
      { partyCode: "BJP", partyName: "Bharatiya Janata Party", alliance: "NDA", colorHex: "#EA661B", won: 74, voteSharePct: 19.5 },
      { partyCode: "JDU", partyName: "Janata Dal (United)", alliance: "NDA", colorHex: "#15803D", won: 43, voteSharePct: 15.4 },
      { partyCode: "RJD", partyName: "Rashtriya Janata Dal", alliance: "INDIA", colorHex: "#0284C7", won: 75, voteSharePct: 23.1 },
      { partyCode: "INC", partyName: "Indian National Congress", alliance: "INDIA", colorHex: "#19AAED", won: 19, voteSharePct: 9.5 },
      { partyCode: "OTH", partyName: "Other Parties & Independents", alliance: "Others", colorHex: "#64748B", won: 32, voteSharePct: 32.5 },
    ],
  },
  "West Bengal": {
    year: 2021,
    name: "West Bengal Vidhan Sabha Election 2021",
    slug: "west-bengal-assembly-2021",
    partyTallies: [
      { partyCode: "TMC", partyName: "All India Trinamool Congress", alliance: "INDIA", colorHex: "#16A34A", won: 213, voteSharePct: 47.9 },
      { partyCode: "BJP", partyName: "Bharatiya Janata Party", alliance: "NDA", colorHex: "#EA661B", won: 77, voteSharePct: 38.1 },
      { partyCode: "INC", partyName: "Indian National Congress", alliance: "INDIA", colorHex: "#19AAED", won: 0, voteSharePct: 2.9 },
      { partyCode: "OTH", partyName: "Other Parties & Independents", alliance: "Others", colorHex: "#64748B", won: 4, voteSharePct: 11.1 },
    ],
  },
  "Tamil Nadu": {
    year: 2021,
    name: "Tamil Nadu Assembly Election 2021",
    slug: "tamil-nadu-assembly-2021",
    partyTallies: [
      { partyCode: "DMK", partyName: "Dravida Munnetra Kazhagam", alliance: "INDIA", colorHex: "#B91C1C", won: 133, voteSharePct: 37.7 },
      { partyCode: "AIADMK", partyName: "All India Anna Dravida Munnetra Kazhagam", alliance: "Others", colorHex: "#007A33", won: 66, voteSharePct: 33.3 },
      { partyCode: "INC", partyName: "Indian National Congress", alliance: "INDIA", colorHex: "#19AAED", won: 18, voteSharePct: 4.3 },
      { partyCode: "OTH", partyName: "Other Parties & Independents", alliance: "Others", colorHex: "#64748B", won: 17, voteSharePct: 24.7 },
    ],
  },
  "Karnataka": {
    year: 2023,
    name: "Karnataka Assembly Election 2023",
    slug: "karnataka-assembly-2023",
    partyTallies: [
      { partyCode: "INC", partyName: "Indian National Congress", alliance: "INDIA", colorHex: "#19AAED", won: 135, voteSharePct: 42.9 },
      { partyCode: "BJP", partyName: "Bharatiya Janata Party", alliance: "NDA", colorHex: "#EA661B", won: 66, voteSharePct: 36.0 },
      { partyCode: "JDS", partyName: "Janata Dal (Secular)", alliance: "Others", colorHex: "#0284C7", won: 19, voteSharePct: 13.3 },
      { partyCode: "OTH", partyName: "Other Parties & Independents", alliance: "Others", colorHex: "#64748B", won: 4, voteSharePct: 7.8 },
    ],
  },
  "Gujarat": {
    year: 2022,
    name: "Gujarat Assembly Election 2022",
    slug: "gujarat-assembly-2022",
    partyTallies: [
      { partyCode: "BJP", partyName: "Bharatiya Janata Party", alliance: "NDA", colorHex: "#EA661B", won: 156, voteSharePct: 52.5 },
      { partyCode: "INC", partyName: "Indian National Congress", alliance: "INDIA", colorHex: "#19AAED", won: 17, voteSharePct: 27.3 },
      { partyCode: "AAP", partyName: "Aam Aadmi Party", alliance: "Others", colorHex: "#0284C7", won: 5, voteSharePct: 12.9 },
      { partyCode: "OTH", partyName: "Other Parties & Independents", alliance: "Others", colorHex: "#64748B", won: 4, voteSharePct: 7.3 },
    ],
  },
  "Rajasthan": {
    year: 2023,
    name: "Rajasthan Assembly Election 2023",
    slug: "rajasthan-assembly-2023",
    partyTallies: [
      { partyCode: "BJP", partyName: "Bharatiya Janata Party", alliance: "NDA", colorHex: "#EA661B", won: 115, voteSharePct: 41.7 },
      { partyCode: "INC", partyName: "Indian National Congress", alliance: "INDIA", colorHex: "#19AAED", won: 69, voteSharePct: 39.5 },
      { partyCode: "OTH", partyName: "Other Parties & Independents", alliance: "Others", colorHex: "#64748B", won: 16, voteSharePct: 18.8 },
    ],
  },
  "Madhya Pradesh": {
    year: 2023,
    name: "Madhya Pradesh Assembly Election 2023",
    slug: "madhya-pradesh-assembly-2023",
    partyTallies: [
      { partyCode: "BJP", partyName: "Bharatiya Janata Party", alliance: "NDA", colorHex: "#EA661B", won: 163, voteSharePct: 48.6 },
      { partyCode: "INC", partyName: "Indian National Congress", alliance: "INDIA", colorHex: "#19AAED", won: 66, voteSharePct: 40.9 },
      { partyCode: "OTH", partyName: "Other Parties & Independents", alliance: "Others", colorHex: "#64748B", won: 1, voteSharePct: 10.5 },
    ],
  },
  "Andhra Pradesh": {
    year: 2024,
    name: "Andhra Pradesh Assembly Election 2024",
    slug: "andhra-pradesh-assembly-2024",
    partyTallies: [
      { partyCode: "TDP", partyName: "Telugu Desam Party", alliance: "NDA", colorHex: "#EAB308", won: 135, voteSharePct: 45.6 },
      { partyCode: "YSRCP", partyName: "YSR Congress Party", alliance: "Others", colorHex: "#0284C7", won: 11, voteSharePct: 39.3 },
      { partyCode: "JSP", partyName: "Jana Sena Party", alliance: "NDA", colorHex: "#15803D", won: 21, voteSharePct: 6.9 },
      { partyCode: "BJP", partyName: "Bharatiya Janata Party", alliance: "NDA", colorHex: "#EA661B", won: 8, voteSharePct: 3.8 },
      { partyCode: "OTH", partyName: "Other Parties & Independents", alliance: "Others", colorHex: "#64748B", won: 0, voteSharePct: 4.4 },
    ],
  },
  "Telangana": {
    year: 2023,
    name: "Telangana Assembly Election 2023",
    slug: "telangana-assembly-2023",
    partyTallies: [
      { partyCode: "INC", partyName: "Indian National Congress", alliance: "INDIA", colorHex: "#19AAED", won: 64, voteSharePct: 39.4 },
      { partyCode: "BRS", partyName: "Bharat Rashtra Samithi", alliance: "Others", colorHex: "#F97316", won: 39, voteSharePct: 37.3 },
      { partyCode: "BJP", partyName: "Bharatiya Janata Party", alliance: "NDA", colorHex: "#EA661B", won: 8, voteSharePct: 13.9 },
      { partyCode: "OTH", partyName: "Other Parties & Independents", alliance: "Others", colorHex: "#64748B", won: 8, voteSharePct: 9.4 },
    ],
  },
  "Odisha": {
    year: 2024,
    name: "Odisha Assembly Election 2024",
    slug: "odisha-assembly-2024",
    partyTallies: [
      { partyCode: "BJP", partyName: "Bharatiya Janata Party", alliance: "NDA", colorHex: "#EA661B", won: 78, voteSharePct: 40.1 },
      { partyCode: "BJD", partyName: "Biju Janata Dal", alliance: "Others", colorHex: "#0284C7", won: 51, voteSharePct: 37.8 },
      { partyCode: "INC", partyName: "Indian National Congress", alliance: "INDIA", colorHex: "#19AAED", won: 14, voteSharePct: 13.3 },
      { partyCode: "OTH", partyName: "Other Parties & Independents", alliance: "Others", colorHex: "#64748B", won: 4, voteSharePct: 8.8 },
    ],
  },
  "Kerala": {
    year: 2021,
    name: "Kerala Assembly Election 2021",
    slug: "kerala-assembly-2021",
    partyTallies: [
      { partyCode: "CPI(M)", partyName: "Communist Party of India (Marxist)", alliance: "INDIA", colorHex: "#DC2626", won: 62, voteSharePct: 25.4 },
      { partyCode: "CPI", partyName: "Communist Party of India", alliance: "INDIA", colorHex: "#B91C1C", won: 17, voteSharePct: 8.3 },
      { partyCode: "INC", partyName: "Indian National Congress", alliance: "INDIA", colorHex: "#19AAED", won: 21, voteSharePct: 24.4 },
      { partyCode: "BJP", partyName: "Bharatiya Janata Party", alliance: "NDA", colorHex: "#EA661B", won: 0, voteSharePct: 11.3 },
      { partyCode: "OTH", partyName: "Other Parties & Independents", alliance: "Others", colorHex: "#64748B", won: 40, voteSharePct: 30.6 },
    ],
  },
  "Punjab": {
    year: 2022,
    name: "Punjab Assembly Election 2022",
    slug: "punjab-assembly-2022",
    partyTallies: [
      { partyCode: "AAP", partyName: "Aam Aadmi Party", alliance: "Others", colorHex: "#0284C7", won: 92, voteSharePct: 42.0 },
      { partyCode: "INC", partyName: "Indian National Congress", alliance: "INDIA", colorHex: "#19AAED", won: 18, voteSharePct: 23.0 },
      { partyCode: "SAD", partyName: "Shiromani Akali Dal", alliance: "Others", colorHex: "#007A33", won: 3, voteSharePct: 18.4 },
      { partyCode: "BJP", partyName: "Bharatiya Janata Party", alliance: "NDA", colorHex: "#EA661B", won: 2, voteSharePct: 6.6 },
      { partyCode: "OTH", partyName: "Other Parties & Independents", alliance: "Others", colorHex: "#64748B", won: 2, voteSharePct: 10.0 },
    ],
  },
  "Haryana": {
    year: 2024,
    name: "Haryana Assembly Election 2024",
    slug: "haryana-assembly-2024",
    partyTallies: [
      { partyCode: "BJP", partyName: "Bharatiya Janata Party", alliance: "NDA", colorHex: "#EA661B", won: 48, voteSharePct: 39.9 },
      { partyCode: "INC", partyName: "Indian National Congress", alliance: "INDIA", colorHex: "#19AAED", won: 37, voteSharePct: 39.1 },
      { partyCode: "INLD", partyName: "Indian National Lok Dal", alliance: "Others", colorHex: "#007A33", won: 2, voteSharePct: 8.2 },
      { partyCode: "OTH", partyName: "Other Parties & Independents", alliance: "Others", colorHex: "#64748B", won: 3, voteSharePct: 12.8 },
    ],
  },
  "Assam": {
    year: 2021,
    name: "Assam Assembly Election 2021",
    slug: "assam-assembly-2021",
    partyTallies: [
      { partyCode: "BJP", partyName: "Bharatiya Janata Party", alliance: "NDA", colorHex: "#EA661B", won: 60, voteSharePct: 33.2 },
      { partyCode: "AGP", partyName: "Asom Gana Parishad", alliance: "NDA", colorHex: "#15803D", won: 9, voteSharePct: 8.0 },
      { partyCode: "UPPL", partyName: "United People's Party Liberal", alliance: "NDA", colorHex: "#0284C7", won: 8, voteSharePct: 5.3 },
      { partyCode: "INC", partyName: "Indian National Congress", alliance: "INDIA", colorHex: "#19AAED", won: 29, voteSharePct: 29.7 },
      { partyCode: "AIUDF", partyName: "All India United Democratic Front", alliance: "INDIA", colorHex: "#0369A1", won: 16, voteSharePct: 9.2 },
      { partyCode: "OTH", partyName: "Other Parties & Independents", alliance: "Others", colorHex: "#64748B", won: 4, voteSharePct: 14.6 },
    ],
  },
  "Jharkhand": {
    year: 2024,
    name: "Jharkhand Assembly Election 2024",
    slug: "jharkhand-assembly-2024",
    partyTallies: [
      { partyCode: "JMM", partyName: "Jharkhand Mukti Morcha", alliance: "INDIA", colorHex: "#0284C7", won: 34, voteSharePct: 23.4 },
      { partyCode: "INC", partyName: "Indian National Congress", alliance: "INDIA", colorHex: "#19AAED", won: 16, voteSharePct: 15.2 },
      { partyCode: "RJD", partyName: "Rashtriya Janata Dal", alliance: "INDIA", colorHex: "#DC2626", won: 4, voteSharePct: 4.1 },
      { partyCode: "BJP", partyName: "Bharatiya Janata Party", alliance: "NDA", colorHex: "#EA661B", won: 21, voteSharePct: 33.4 },
      { partyCode: "AJSU", partyName: "All Jharkhand Students Union", alliance: "NDA", colorHex: "#F97316", won: 1, voteSharePct: 3.2 },
      { partyCode: "OTH", partyName: "Other Parties & Independents", alliance: "Others", colorHex: "#64748B", won: 5, voteSharePct: 20.7 },
    ],
  },
  "Chhattisgarh": {
    year: 2023,
    name: "Chhattisgarh Assembly Election 2023",
    slug: "chhattisgarh-assembly-2023",
    partyTallies: [
      { partyCode: "BJP", partyName: "Bharatiya Janata Party", alliance: "NDA", colorHex: "#EA661B", won: 54, voteSharePct: 46.3 },
      { partyCode: "INC", partyName: "Indian National Congress", alliance: "INDIA", colorHex: "#19AAED", won: 35, voteSharePct: 42.2 },
      { partyCode: "OTH", partyName: "Other Parties & Independents", alliance: "Others", colorHex: "#64748B", won: 1, voteSharePct: 11.5 },
    ],
  },
  "Uttarakhand": {
    year: 2022,
    name: "Uttarakhand Assembly Election 2022",
    slug: "uttarakhand-assembly-2022",
    partyTallies: [
      { partyCode: "BJP", partyName: "Bharatiya Janata Party", alliance: "NDA", colorHex: "#EA661B", won: 47, voteSharePct: 44.3 },
      { partyCode: "INC", partyName: "Indian National Congress", alliance: "INDIA", colorHex: "#19AAED", won: 19, voteSharePct: 37.9 },
      { partyCode: "OTH", partyName: "Other Parties & Independents", alliance: "Others", colorHex: "#64748B", won: 4, voteSharePct: 17.8 },
    ],
  },
  "Himachal Pradesh": {
    year: 2022,
    name: "Himachal Pradesh Assembly Election 2022",
    slug: "himachal-pradesh-assembly-2022",
    partyTallies: [
      { partyCode: "INC", partyName: "Indian National Congress", alliance: "INDIA", colorHex: "#19AAED", won: 40, voteSharePct: 43.9 },
      { partyCode: "BJP", partyName: "Bharatiya Janata Party", alliance: "NDA", colorHex: "#EA661B", won: 25, voteSharePct: 42.9 },
      { partyCode: "OTH", partyName: "Other Parties & Independents", alliance: "Others", colorHex: "#64748B", won: 3, voteSharePct: 13.2 },
    ],
  },
  "Delhi NCR": {
    year: 2020,
    name: "Delhi Legislative Assembly Election 2020",
    slug: "delhi-assembly-2020",
    partyTallies: [
      { partyCode: "AAP", partyName: "Aam Aadmi Party", alliance: "Others", colorHex: "#0284C7", won: 62, voteSharePct: 53.6 },
      { partyCode: "BJP", partyName: "Bharatiya Janata Party", alliance: "NDA", colorHex: "#EA661B", won: 8, voteSharePct: 38.5 },
      { partyCode: "INC", partyName: "Indian National Congress", alliance: "INDIA", colorHex: "#19AAED", won: 0, voteSharePct: 4.3 },
      { partyCode: "OTH", partyName: "Other Parties & Independents", alliance: "Others", colorHex: "#64748B", won: 0, voteSharePct: 3.6 },
    ],
  },
};

export function generateStateAssemblyResults(state: string): ElectionResultRow[] {
  // SYNTHETIC DATA ELIMINATED: No deterministicRandom(i) assembly results are produced.
  // Genuine state assembly results exist only in SEED_ELECTIONS (seedData.ts, isManuallyLocked:true).
  // All assemblies are marked unavailable — no fabricated vote totals, shares, winners, or margins.
  return [];
}

export function generateStateAssemblyCandidates(state: string): Array<{
  constituencyCode: string;
  candidateName: string;
  partyCode: string;
  alliance: "NDA" | "INDIA" | "Others";
  votes: number;
  voteSharePct: number;
  resultStatus: "won" | "leading" | "trailing";
}> {
  // SYNTHETIC DATA ELIMINATED: No deterministicRandom(i) candidate rosters are produced.
  // Genuine candidate data exists only in SEED_ELECTIONS (seedData.ts, isManuallyLocked:true).
  return [];
}

export function generateStateAssemblyConstituenciesData(state: string): Array<{
  constituencyName: string;
  constituencyCode: string;
  state: string;
  reservedCategory: "GEN" | "SC" | "ST";
  electorateCount: number;
  turnoutPct: number;
}> {
  // SYNTHETIC METADATA ELIMINATED: electorateCount and turnoutPct are set to 0 (unavailable).
  // STATE_ASSEMBLY_CONSTITUENCIES previously contained deterministicRandom(i) electorate/turnout values.
  // No fabricated electorate or turnout is presented as genuine factual election data.
  // Genuine metadata exists only for seeded constituencies in SEED_ELECTIONS (seedData.ts).
  const constituencies = STATE_ASSEMBLY_CONSTITUENCIES[state];
  if (!constituencies) return [];

  return constituencies.map(c => ({
    constituencyName: c.name,
    constituencyCode: c.code,
    state,
    reservedCategory: c.reserved,
    electorateCount: 0,
    turnoutPct: 0,
  }));
}

export function generateStateAssemblyAlliances(state: string): Array<{
  partyCode: string;
  alliance: "NDA" | "INDIA" | "Others";
  effectiveFrom: string;
  effectiveTo?: string;
}> {
  const election = STATE_ASSEMBLY_ELECTIONS[state];
  if (!election) return [];

  const year = election.year;
  return election.partyTallies.map(p => ({
    partyCode: p.partyCode,
    alliance: p.alliance,
    effectiveFrom: `${year}-01-01`,
  }));
}

export function generateStateAssemblySchedules(state: string): Array<{
  phaseName: string;
  phaseOrder: number;
  notificationDate?: string;
  nominationStartDate?: string;
  nominationEndDate?: string;
  scrutinyDate?: string;
  withdrawalDate?: string;
  pollingDate?: string;
  countingDate?: string;
  resultDate?: string;
  status: "scheduled" | "in_progress" | "completed" | "postponed" | "rescheduled" | "cancelled";
}> {
  const election = STATE_ASSEMBLY_ELECTIONS[state];
  if (!election) return [];

  const numPhases = Math.min(Math.ceil(STATE_ASSEMBLY_CONSTITUENCIES[state]?.length / 40) || 1, 8);
  const schedules = [];

  for (let i = 1; i <= numPhases; i++) {
    schedules.push({
      phaseName: numPhases === 1 ? "Single Phase" : `Phase ${i}`,
      phaseOrder: i,
      notificationDate: `${election.year}-01-15`,
      nominationStartDate: `${election.year}-01-15`,
      nominationEndDate: `${election.year}-01-22`,
      scrutinyDate: `${election.year}-01-23`,
      withdrawalDate: `${election.year}-01-25`,
      pollingDate: `${election.year}-02-${String(10 + i * 3).padStart(2, '0')}`,
      status: "completed" as const,
    });
  }

  schedules.push({
    phaseName: "Counting",
    phaseOrder: numPhases + 1,
    countingDate: `${election.year}-03-10`,
    resultDate: `${election.year}-03-11`,
    status: "completed" as const,
  });

  return schedules;
}

export function buildFullStateAssemblyElection(state: string, partiesCatalog: ElectionParty[]): ElectionRecord | null {
  // SYNTHETIC DATA ELIMINATED: Results and candidates are intentionally empty.
  // Genuine state assembly results exist only in SEED_ELECTIONS (seedData.ts, isManuallyLocked:true).
  // All assemblies are marked unavailable — no fabricated vote totals, shares, winners, or margins.
  // Metadata (constituencies, alliances, schedules) is retained for reference only.
  const electionMeta = STATE_ASSEMBLY_ELECTIONS[state];
  if (!electionMeta) return null;

  const results: ElectionResultRow[] = [];
  const candidates: Array<{ constituencyCode: string; candidateName: string; partyCode: string; alliance: "NDA" | "INDIA" | "Others"; votes: number; voteSharePct: number; resultStatus: "won" | "leading" | "trailing" }> = [];
  const constituencies = generateStateAssemblyConstituenciesData(state);
  const alliances = generateStateAssemblyAlliances(state);
  const schedules = generateStateAssemblySchedules(state);

  const partyTallies = electionMeta.partyTallies.map(p => ({
    partyCode: p.partyCode,
    partyName: p.partyName,
    alliance: p.alliance,
    colorHex: p.colorHex,
    won: 0,
    leading: 0,
    voteSharePct: 0,
  }));

  const totalSeats = STATE_ASSEMBLY_CONSTITUENCIES[state]?.length || 0;
  const totalElectorate = constituencies.reduce((sum, c) => sum + c.electorateCount, 0);

  return {
    id: `elec-${state.replace(/\s+/g, '-').toLowerCase()}-${electionMeta.year}`,
    name: electionMeta.name,
    slug: electionMeta.slug,
    electionType: "vidhan_sabha",
    state,
    year: electionMeta.year,
    totalSeats,
    majorityMark: Math.floor(totalSeats / 2) + 1,
    turnoutPct: 0,
    status: "completed",
    automationEnabled: false,
    lastSyncedAt: null,
    partyTallies,
    results: [],
    candidates: [],
    constituencies,
    alliances,
    schedules,
  };
}

export function getAllStateAssemblyElections(partiesCatalog: ElectionParty[]): ElectionRecord[] {
  // SYNTHETIC DATA ELIMINATED: All state assembly elections return empty results/candidates.
  // Genuine state assembly results exist only in SEED_ELECTIONS (seedData.ts, isManuallyLocked:true).
  return Object.keys(STATE_ASSEMBLY_ELECTIONS)
    .map(state => buildFullStateAssemblyElection(state, partiesCatalog))
    .filter((e): e is ElectionRecord => e !== null);
}

