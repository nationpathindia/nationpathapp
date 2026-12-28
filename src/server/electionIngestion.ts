import crypto from "node:crypto";
import type { ElectionRecord, ElectionResultRow, ElectionParty } from "../shared/types";
import { recalculateElectionTallies } from "./rssAndElectionSync";
import { stableUuidFromSeed } from "./supabaseSync";

export interface IngestionSource {
  id: string;
  name: string;
  type: "eci_form20" | "eci_form21c" | "eci_csv" | "eci_json" | "ceo_website" | "manual";
  url?: string;
  fetchedAt: string;
  verified: boolean;
  verificationNotes?: string;
}

export interface IngestionBatch {
  id: string;
  electionSlug: string;
  source: IngestionSource;
  type: "results" | "candidates" | "constituencies" | "schedules" | "alliances" | "full";
  status: "pending" | "processing" | "completed" | "failed" | "partial";
  totalRows: number;
  successfulRows: number;
  failedRows: number;
  errors: Array<{ row: number; field?: string; message: string }>;
  startedAt: string;
  completedAt?: string;
  createdBy?: string;
}

export interface ParsedConstituencyResult {
  constituencyCode: string;
  constituencyName: string;
  state: string;
  reservedCategory: "GEN" | "SC" | "ST";
  candidateName: string;
  partyCode: string;
  alliance: "NDA" | "INDIA" | "Others";
  votes: number;
  voteSharePct: number;
  runnerUpName: string;
  runnerUpParty: string;
  margin: number;
  notaVotes?: number;
  resultStatus: "won" | "leading" | "trailing";
  isManuallyLocked: boolean;
  sourcePayload?: Record<string, unknown>;
}

export interface ParsedCandidate {
  constituencyCode: string;
  candidateName: string;
  partyCode: string;
  alliance: "NDA" | "INDIA" | "Others";
  votes: number;
  voteSharePct: number;
  resultStatus: "won" | "leading" | "trailing";
  sourcePayload?: Record<string, unknown>;
}

export interface ParsedConstituency {
  constituencyCode: string;
  constituencyName: string;
  state: string;
  reservedCategory: "GEN" | "SC" | "ST";
  electorateCount?: number;
  turnoutPct?: number;
  sourcePayload?: Record<string, unknown>;
}

export interface ParsedAlliance {
  partyCode: string;
  alliance: "NDA" | "INDIA" | "Others";
  effectiveFrom: string;
  effectiveTo?: string;
  sourcePayload?: Record<string, unknown>;
}

export interface ParsedSchedule {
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
  sourcePayload?: Record<string, unknown>;
}

const VALID_RESERVED_CATEGORIES = ["GEN", "SC", "ST"] as const;
const VALID_ALLIANCES = ["NDA", "INDIA", "Others"] as const;
const VALID_RESULT_STATUSES = ["won", "leading", "trailing"] as const;
const VALID_SCHEDULE_STATUSES = ["scheduled", "in_progress", "completed", "postponed", "rescheduled", "cancelled"] as const;

export function validateConstituencyCode(code: string): boolean {
  return /^[A-Z]{2}-[A-Z]{2}-\d{1,3}$/.test(code) || /^[A-Z]{2}-\d{1,3}$/.test(code);
}

export function validateReservedCategory(cat: string): cat is "GEN" | "SC" | "ST" {
  return VALID_RESERVED_CATEGORIES.includes(cat as any);
}

export function validateAlliance(alliance: string): alliance is "NDA" | "INDIA" | "Others" {
  return VALID_ALLIANCES.includes(alliance as any);
}

export function validateResultStatus(status: string): status is "won" | "leading" | "trailing" {
  return VALID_RESULT_STATUSES.includes(status as any);
}

export function validateScheduleStatus(status: string): status is "scheduled" | "in_progress" | "completed" | "postponed" | "rescheduled" | "cancelled" {
  return VALID_SCHEDULE_STATUSES.includes(status as any);
}

export function parseEciCsvResults(csvText: string): { rows: ParsedConstituencyResult[]; errors: string[] } {
  const lines = csvText.trim().split("\n");
  if (lines.length < 2) return { rows: [], errors: ["CSV must have header and at least one data row"] };

  const header = lines[0].split(",").map((h) => h.trim().toLowerCase());
  const requiredFields = ["constituencycode", "constituencyname", "state", "candidatename", "partycode", "votes", "votesharepct", "runnerupname", "runnerupparty", "margin", "resultstatus"];
  const missingFields = requiredFields.filter((f) => !header.includes(f));
  if (missingFields.length > 0) {
    return { rows: [], errors: [`Missing required columns: ${missingFields.join(", ")}`] };
  }

  const rows: ParsedConstituencyResult[] = [];
  const errors: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(",").map((v) => v.trim());
    if (values.length !== header.length) {
      errors.push(`Row ${i + 1}: Column count mismatch (expected ${header.length}, got ${values.length})`);
      continue;
    }

    const row: Record<string, string> = {};
    header.forEach((h, idx) => { row[h] = values[idx]; });

    const constituencyCode = row.constituencycode;
    if (!validateConstituencyCode(constituencyCode)) {
      errors.push(`Row ${i + 1}: Invalid constituency code format: ${constituencyCode}`);
      continue;
    }

    const reservedCategory = row.reservedcategory?.toUpperCase() || "GEN";
    if (!validateReservedCategory(reservedCategory)) {
      errors.push(`Row ${i + 1}: Invalid reserved category: ${reservedCategory}`);
      continue;
    }

    const alliance = row.alliance?.toUpperCase() || "Others";
    if (!validateAlliance(alliance)) {
      errors.push(`Row ${i + 1}: Invalid alliance: ${alliance}`);
      continue;
    }

    const resultStatus = row.resultstatus?.toLowerCase();
    if (!validateResultStatus(resultStatus)) {
      errors.push(`Row ${i + 1}: Invalid result status: ${resultStatus}`);
      continue;
    }

    const votes = parseInt(row.votes || "0", 10);
    const voteSharePct = parseFloat(row.votesharepct || "0");
    const margin = parseInt(row.margin || "0", 10);
    const notaVotes = row.notavotes ? parseInt(row.notavotes, 10) : undefined;

    if (isNaN(votes) || votes < 0) {
      errors.push(`Row ${i + 1}: Invalid votes: ${row.votes}`);
      continue;
    }
    if (isNaN(voteSharePct) || voteSharePct < 0 || voteSharePct > 100) {
      errors.push(`Row ${i + 1}: Invalid vote share %: ${row.votesharepct}`);
      continue;
    }
    if (isNaN(margin) || margin < 0) {
      errors.push(`Row ${i + 1}: Invalid margin: ${row.margin}`);
      continue;
    }
    if (notaVotes !== undefined && (isNaN(notaVotes) || notaVotes < 0)) {
      errors.push(`Row ${i + 1}: Invalid NOTA votes: ${row.notavotes}`);
      continue;
    }

    rows.push({
      constituencyCode,
      constituencyName: row.constituencyname,
      state: row.state,
      reservedCategory,
      candidateName: row.candidatename,
      partyCode: row.partycode.toUpperCase(),
      alliance,
      votes,
      notaVotes,
      voteSharePct,
      runnerUpName: row.runnerupname || "—",
      runnerUpParty: row.runnerupparty || "OTH",
      margin,
      resultStatus,
      isManuallyLocked: row.ismanuallylocked === "true",
      sourcePayload: { csvRow: i + 1, source: "eci_csv" },
    });
  }

  return { rows, errors };
}

export function parseEciCsvCandidates(csvText: string): { rows: ParsedCandidate[]; errors: string[] } {
  const lines = csvText.trim().split("\n");
  if (lines.length < 2) return { rows: [], errors: ["CSV must have header and at least one data row"] };

  const header = lines[0].split(",").map((h) => h.trim().toLowerCase());
  const requiredFields = ["constituencycode", "candidatename", "partycode", "votes", "votesharepct", "resultstatus"];
  const missingFields = requiredFields.filter((f) => !header.includes(f));
  if (missingFields.length > 0) {
    return { rows: [], errors: [`Missing required columns: ${missingFields.join(", ")}`] };
  }

  const rows: ParsedCandidate[] = [];
  const errors: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(",").map((v) => v.trim());
    if (values.length !== header.length) {
      errors.push(`Row ${i + 1}: Column count mismatch`);
      continue;
    }

    const row: Record<string, string> = {};
    header.forEach((h, idx) => { row[h] = values[idx]; });

    const constituencyCode = row.constituencycode;
    if (!validateConstituencyCode(constituencyCode)) {
      errors.push(`Row ${i + 1}: Invalid constituency code format: ${constituencyCode}`);
      continue;
    }

    const alliance = row.alliance?.toUpperCase() || "Others";
    if (!validateAlliance(alliance)) {
      errors.push(`Row ${i + 1}: Invalid alliance: ${alliance}`);
      continue;
    }

    const resultStatus = row.resultstatus?.toLowerCase();
    if (!validateResultStatus(resultStatus)) {
      errors.push(`Row ${i + 1}: Invalid result status: ${resultStatus}`);
      continue;
    }

    const votes = parseInt(row.votes || "0", 10);
    const voteSharePct = parseFloat(row.votesharepct || "0");

    if (isNaN(votes) || votes < 0) {
      errors.push(`Row ${i + 1}: Invalid votes: ${row.votes}`);
      continue;
    }
    if (isNaN(voteSharePct) || voteSharePct < 0 || voteSharePct > 100) {
      errors.push(`Row ${i + 1}: Invalid vote share %: ${row.votesharepct}`);
      continue;
    }

    rows.push({
      constituencyCode,
      candidateName: row.candidatename,
      partyCode: row.partycode.toUpperCase(),
      alliance,
      votes,
      voteSharePct,
      resultStatus,
      sourcePayload: { csvRow: i + 1, source: "eci_csv" },
    });
  }

  return { rows, errors };
}

export function parseEciCsvConstituencies(csvText: string): { rows: ParsedConstituency[]; errors: string[] } {
  const lines = csvText.trim().split("\n");
  if (lines.length < 2) return { rows: [], errors: ["CSV must have header and at least one data row"] };

  const header = lines[0].split(",").map((h) => h.trim().toLowerCase());
  const requiredFields = ["constituencycode", "constituencyname", "state"];
  const missingFields = requiredFields.filter((f) => !header.includes(f));
  if (missingFields.length > 0) {
    return { rows: [], errors: [`Missing required columns: ${missingFields.join(", ")}`] };
  }

  const rows: ParsedConstituency[] = [];
  const errors: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(",").map((v) => v.trim());
    if (values.length !== header.length) {
      errors.push(`Row ${i + 1}: Column count mismatch`);
      continue;
    }

    const row: Record<string, string> = {};
    header.forEach((h, idx) => { row[h] = values[idx]; });

    const constituencyCode = row.constituencycode;
    if (!validateConstituencyCode(constituencyCode)) {
      errors.push(`Row ${i + 1}: Invalid constituency code format: ${constituencyCode}`);
      continue;
    }

    const reservedCategory = row.reservedcategory?.toUpperCase() || "GEN";
    if (!validateReservedCategory(reservedCategory)) {
      errors.push(`Row ${i + 1}: Invalid reserved category: ${reservedCategory}`);
      continue;
    }

    const electorateCount = row.electoratecount ? parseInt(row.electoratecount, 10) : undefined;
    const turnoutPct = row.turnoutpct ? parseFloat(row.turnoutpct) : undefined;

    if (electorateCount !== undefined && (isNaN(electorateCount) || electorateCount < 0)) {
      errors.push(`Row ${i + 1}: Invalid electorate count: ${row.electoratecount}`);
      continue;
    }
    if (turnoutPct !== undefined && (isNaN(turnoutPct) || turnoutPct < 0 || turnoutPct > 100)) {
      errors.push(`Row ${i + 1}: Invalid turnout %: ${row.turnoutpct}`);
      continue;
    }

    rows.push({
      constituencyCode,
      constituencyName: row.constituencyname,
      state: row.state,
      reservedCategory,
      electorateCount,
      turnoutPct,
      sourcePayload: { csvRow: i + 1, source: "eci_csv" },
    });
  }

  return { rows, errors };
}

export function parseEciCsvAlliances(csvText: string): { rows: ParsedAlliance[]; errors: string[] } {
  const lines = csvText.trim().split("\n");
  if (lines.length < 2) return { rows: [], errors: ["CSV must have header and at least one data row"] };

  const header = lines[0].split(",").map((h) => h.trim().toLowerCase());
  const requiredFields = ["partycode", "alliance"];
  const missingFields = requiredFields.filter((f) => !header.includes(f));
  if (missingFields.length > 0) {
    return { rows: [], errors: [`Missing required columns: ${missingFields.join(", ")}`] };
  }

  const rows: ParsedAlliance[] = [];
  const errors: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(",").map((v) => v.trim());
    if (values.length !== header.length) {
      errors.push(`Row ${i + 1}: Column count mismatch`);
      continue;
    }

    const row: Record<string, string> = {};
    header.forEach((h, idx) => { row[h] = values[idx]; });

    const alliance = row.alliance?.toUpperCase();
    if (!validateAlliance(alliance)) {
      errors.push(`Row ${i + 1}: Invalid alliance: ${alliance}`);
      continue;
    }

    rows.push({
      partyCode: row.partycode.toUpperCase(),
      alliance,
      effectiveFrom: row.effectivefrom || "1951-01-01",
      effectiveTo: row.effectiveto || undefined,
      sourcePayload: { csvRow: i + 1, source: "eci_csv" },
    });
  }

  return { rows, errors };
}

export function parseEciCsvSchedules(csvText: string): { rows: ParsedSchedule[]; errors: string[] } {
  const lines = csvText.trim().split("\n");
  if (lines.length < 2) return { rows: [], errors: ["CSV must have header and at least one data row"] };

  const header = lines[0].split(",").map((h) => h.trim().toLowerCase());
  const requiredFields = ["phasename", "phaseorder"];
  const missingFields = requiredFields.filter((f) => !header.includes(f));
  if (missingFields.length > 0) {
    return { rows: [], errors: [`Missing required columns: ${missingFields.join(", ")}`] };
  }

  const rows: ParsedSchedule[] = [];
  const errors: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(",").map((v) => v.trim());
    if (values.length !== header.length) {
      errors.push(`Row ${i + 1}: Column count mismatch`);
      continue;
    }

    const row: Record<string, string> = {};
    header.forEach((h, idx) => { row[h] = values[idx]; });

    const phaseOrder = parseInt(row.phaseorder, 10);
    if (isNaN(phaseOrder) || phaseOrder < 1) {
      errors.push(`Row ${i + 1}: Invalid phase order: ${row.phaseorder}`);
      continue;
    }

    const status = row.status?.toLowerCase() || "scheduled";
    if (!validateScheduleStatus(status)) {
      errors.push(`Row ${i + 1}: Invalid schedule status: ${status}`);
      continue;
    }

    rows.push({
      phaseName: row.phasename,
      phaseOrder,
      notificationDate: row.notificationdate || undefined,
      nominationStartDate: row.nominationstartdate || undefined,
      nominationEndDate: row.nominationenddate || undefined,
      scrutinyDate: row.scrutinydate || undefined,
      withdrawalDate: row.withdrawaldate || undefined,
      pollingDate: row.pollingdate || undefined,
      countingDate: row.countingdate || undefined,
      resultDate: row.resultdate || undefined,
      status,
      sourcePayload: { csvRow: i + 1, source: "eci_csv" },
    });
  }

  return { rows, errors };
}

export function applyIngestionToElection(
  election: ElectionRecord,
  parsed: {
    results?: ParsedConstituencyResult[];
    candidates?: ParsedCandidate[];
    constituencies?: ParsedConstituency[];
    alliances?: ParsedAlliance[];
    schedules?: ParsedSchedule[];
  },
  partiesCatalog: ElectionParty[],
  options: { lockManual?: boolean } = {}
): { updated: boolean; stats: { results: number; candidates: number; constituencies: number; alliances: number; schedules: number } } {
  let updated = false;
  const stats = { results: 0, candidates: 0, constituencies: 0, alliances: 0, schedules: 0 };

  if (parsed.results && parsed.results.length > 0) {
    for (const r of parsed.results) {
      const existingIdx = election.results.findIndex((er) => er.constituencyCode === r.constituencyCode);
      const newResult: ElectionResultRow = {
        id: existingIdx >= 0 ? election.results[existingIdx].id : `res-${crypto.randomUUID().slice(0, 8)}`,
        electionId: election.id,
        constituencyName: r.constituencyName,
        constituencyCode: r.constituencyCode,
        state: r.state,
        reservedCategory: r.reservedCategory,
        candidateName: r.candidateName,
        partyCode: r.partyCode,
        alliance: r.alliance,
        votes: r.votes,
        voteSharePct: r.voteSharePct,
        runnerUpName: r.runnerUpName,
        runnerUpParty: r.runnerUpParty,
        margin: r.margin,
        notaVotes: r.notaVotes,
        resultStatus: r.resultStatus,
        isManuallyLocked: options.lockManual ? (existingIdx >= 0 ? election.results[existingIdx].isManuallyLocked : false) : r.isManuallyLocked,
      };
      if (existingIdx >= 0) {
        if (!election.results[existingIdx].isManuallyLocked || !options.lockManual) {
          election.results[existingIdx] = newResult;
          updated = true;
        }
      } else {
        election.results.unshift(newResult);
        updated = true;
      }
      stats.results++;
    }
  }

  if (parsed.candidates && parsed.candidates.length > 0) {
    election.candidates = election.candidates || [];
    for (const c of parsed.candidates) {
      const existingIdx = election.candidates!.findIndex((ec) => ec.constituencyCode === c.constituencyCode && ec.candidateName === c.candidateName);
      if (existingIdx >= 0) {
        election.candidates![existingIdx] = { ...election.candidates![existingIdx], ...c };
      } else {
        election.candidates!.push(c);
      }
      stats.candidates++;
    }
    updated = true;
  }

  if (parsed.constituencies && parsed.constituencies.length > 0) {
    election.constituencies = election.constituencies || [];
    for (const c of parsed.constituencies) {
      const existingIdx = election.constituencies!.findIndex((ec) => ec.constituencyCode === c.constituencyCode);
      if (existingIdx >= 0) {
        election.constituencies![existingIdx] = { ...election.constituencies![existingIdx], ...c };
      } else {
        election.constituencies!.push(c);
      }
      stats.constituencies++;
    }
    updated = true;
  }

  if (parsed.alliances && parsed.alliances.length > 0) {
    election.alliances = election.alliances || [];
    for (const a of parsed.alliances) {
      const existingIdx = election.alliances!.findIndex((ea) => ea.partyCode === a.partyCode);
      if (existingIdx >= 0) {
        election.alliances![existingIdx] = { ...election.alliances![existingIdx], ...a };
      } else {
        election.alliances!.push(a);
      }
      stats.alliances++;
    }
    updated = true;
  }

  if (parsed.schedules && parsed.schedules.length > 0) {
    election.schedules = election.schedules || [];
    for (const s of parsed.schedules) {
      const existingIdx = election.schedules!.findIndex((es) => es.phaseName === s.phaseName);
      if (existingIdx >= 0) {
        election.schedules![existingIdx] = { ...election.schedules![existingIdx], ...s };
      } else {
        election.schedules!.push(s);
      }
      stats.schedules++;
    }
    updated = true;
  }

  if (updated) {
    recalculateElectionTallies(election, partiesCatalog);
    election.lastSyncedAt = new Date().toISOString();
  }

  return { updated, stats };
}

export function createIngestionBatch(
  electionSlug: string,
  source: IngestionSource,
  type: IngestionBatch["type"],
  totalRows: number,
  createdBy?: string
): IngestionBatch {
  return {
    id: `batch-${crypto.randomUUID().slice(0, 8)}`,
    electionSlug,
    source,
    type,
    status: "pending",
    totalRows,
    successfulRows: 0,
    failedRows: 0,
    errors: [],
    startedAt: new Date().toISOString(),
    createdBy,
  };
}