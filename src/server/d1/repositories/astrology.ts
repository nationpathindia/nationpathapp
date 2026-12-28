import { D1Repository } from "../repository";
import { toSqliteTimestamp, toJsonText } from "../convert";

export class ZodiacHoroscopesRepository extends D1Repository {
  async get(sign: string, date: string): Promise<any | null> {
    return this.first("SELECT * FROM zodiac_horoscopes WHERE zodiac=? AND slug=?", [sign, date]);
  }
  async upsert(h: any): Promise<void> {
    const now = toSqliteTimestamp(new Date());
    await this.run("INSERT INTO zodiac_horoscopes (id,zodiac,slug,record_type,payload,updated_at) VALUES (?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at",
      [h.id, h.zodiac ?? h.sign ?? "", h.slug ?? h.date ?? "", h.record_type ?? "horoscope", toJsonText(h.content ?? h.payload ?? h), now]);
  }
}

export class AstroProfilesRepository extends D1Repository {
  async get(userId: string): Promise<any | null> { return this.first("SELECT * FROM astro_profiles WHERE user_id=?", [userId]); }
  async upsert(p: any): Promise<void> {
    const now = toSqliteTimestamp(new Date());
    await this.run("INSERT INTO astro_profiles (id,user_id,profile,created_at,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET profile=excluded.profile,updated_at=excluded.updated_at",
      [p.id, p.user_id, toJsonText(p.profile), p.created_at ?? now, now]);
  }
}
