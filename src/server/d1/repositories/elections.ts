import { D1Repository } from "../repository";
import { toSqliteTimestamp, toArrayText, fromArrayText } from "../convert";

export function parsePartyTallies(value: unknown): any[] {
  return fromArrayText<any[]>(value);
}

export function serializePartyTallies(value: unknown): string {
  return toArrayText(value ?? []) ?? "[]";
}

/** Normalize a raw D1 election row (snake_case, party_tallies TEXT) into the
 *  ElectionRecord shape (camelCase, partyTallies array) WITHOUT mutating the
 *  stored row. Used by the cron so existing tallies are carried into the sync
 *  and by the public read path so clients get an array, not a JSON string. */
export function normalizeElectionRow(row: any): any {
  if (!row) return row;
  const tallies = parsePartyTallies(row.partyTallies ?? row.party_tallies);
  return {
    ...row,
    id: row.id,
    legacyMongoId: row.legacy_mongo_id ?? undefined,
    electionType: row.election_type ?? row.electionType ?? "lok_sabha",
    totalSeats: Number(row.total_seats ?? row.totalSeats ?? 0),
    majorityMark: Number(row.majority_mark ?? row.majorityMark ?? 0),
    turnoutPct: Number(row.turnout_pct ?? row.turnoutPct ?? 0),
    automationEnabled: row.automation_enabled === 1 || row.automation_enabled === true || row.automationEnabled === true,
    feedUrl: row.feed_url ?? row.feedUrl ?? undefined,
    lastSyncedAt: row.last_synced_at ?? row.lastSyncedAt ?? undefined,
    partyTallies: tallies,
    results: Array.isArray(row.results) ? row.results : [],
  };
}

/** Public API projection: keeps the raw snake_case columns for compatibility
 *  and adds camelCase aliases + a parsed partyTallies array. */
export function toPublicElection(row: any): any {
  if (!row) return row;
  const e = normalizeElectionRow(row);
  return {
    ...row,
    id: e.id,
    electionType: e.electionType,
    totalSeats: e.totalSeats,
    majorityMark: e.majorityMark,
    turnoutPct: e.turnoutPct,
    automationEnabled: e.automationEnabled,
    feedUrl: e.feedUrl,
    lastSyncedAt: e.lastSyncedAt,
    partyTallies: e.partyTallies,
    party_tallies: e.partyTallies,
    results: Array.isArray(row.results) ? row.results : e.results,
  };
}

export class ElectionsRepository extends D1Repository {
  async list(): Promise<any[]> { return this.all("SELECT id,slug,name,election_type,state,year,total_seats,majority_mark,status,is_featured,automation_enabled,created_at,data_confidence,party_tallies FROM elections ORDER BY year DESC"); }
  async get(idOrSlug: string): Promise<any | null> {
    return this.first("SELECT * FROM elections WHERE id=? OR slug=?", [idOrSlug, idOrSlug]);
  }
  async upsert(e: any): Promise<void> {
    const now = toSqliteTimestamp(new Date());
    // Persist nested tallies: accept either camelCase (ElectionRecord) or the
    // snake_case column shape, and serialize arrays to the TEXT JSON column.
    const tallies = serializePartyTallies(e.partyTallies ?? e.party_tallies);
    await this.run("INSERT INTO elections (id,slug,name,election_type,state,year,total_seats,majority_mark,status,is_featured,automation_enabled,created_at,data_confidence,party_tallies) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET slug=excluded.slug,name=excluded.name,election_type=excluded.election_type,state=excluded.state,year=excluded.year,total_seats=excluded.total_seats,majority_mark=excluded.majority_mark,status=excluded.status,is_featured=excluded.is_featured,automation_enabled=excluded.automation_enabled,data_confidence=excluded.data_confidence,party_tallies=excluded.party_tallies",
      [e.id, e.slug ?? e.id, e.name ?? e.title ?? "", e.election_type ?? "general", e.state ?? "", e.year ?? 2026, e.total_seats ?? 0, e.majority_mark ?? 0, e.status ?? "draft", e.is_featured ?? 0, e.automation_enabled ?? 0, e.created_at ?? now, e.data_confidence ?? "low", tallies]);
  }
  async results(electionId: string): Promise<any[]> {
    return this.all("SELECT id,election_id,constituency_name,constituency_code,state,reserved_category,candidate_name,party_code,alliance,votes,vote_share_pct,runner_up_name,runner_up_party,margin,result_status,is_manually_locked,updated_at FROM election_results WHERE election_id=?", [electionId]);
  }
  async addResult(r: any): Promise<void> {
    const now = toSqliteTimestamp(new Date());
    await this.run("INSERT INTO election_results (id,election_id,constituency_id,candidate_id,votes,created_at) VALUES (?,?,?,?,?,?)",
      [r.id, r.election_id, r.constituency_id ?? null, r.candidate_id ?? null, r.votes ?? 0, r.created_at ?? now]);
  }
  async parties(): Promise<any[]> { return this.all("SELECT id,code,name,alliance,color_hex,symbol_name FROM parties"); }
  async constituencies(): Promise<any[]> { return this.all("SELECT id,legacy_mongo_id,election_id,constituency_name,constituency_code,state,reserved_category,electorate_count,turnout_pct,created_at,updated_at FROM constituencies"); }
  async candidates(): Promise<any[]> { return this.all("SELECT id,legacy_mongo_id,election_id,constituency_code,candidate_name,party_code,alliance,votes,vote_share_pct,result_status,created_at,updated_at FROM candidates"); }
}
