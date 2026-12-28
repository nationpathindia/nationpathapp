import { D1Repository } from "../repository";
import { toSqliteTimestamp } from "../convert";

export class UsersRepository extends D1Repository {
  async getByEmail(email: string): Promise<any | null> {
    return this.first("SELECT id,email,name,role,is_active,password_hash FROM users WHERE email=?", [email]);
  }
  async getById(id: string): Promise<any | null> {
    return this.first("SELECT id,email,name,role,is_active FROM users WHERE id=?", [id]);
  }
  async upsert(u: any): Promise<void> {
    const now = toSqliteTimestamp(new Date());
    await this.run(
      "INSERT INTO users (id,email,name,role,status,is_active,password_hash,provider,free_charts_used,free_chart_limit,subscription_tier,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET email=excluded.email,name=excluded.name,role=excluded.role,status=excluded.status,is_active=excluded.is_active,password_hash=excluded.password_hash,provider=excluded.provider,updated_at=excluded.updated_at",
      [u.id, u.email, u.name ?? null, u.role ?? "user", u.status ?? "active", u.is_active ? 1 : 0, u.password_hash ?? null, u.provider ?? "local", u.free_charts_used ?? 0, u.free_chart_limit ?? 0, u.subscription_tier ?? "free", u.created_at ?? now, now]
    );
  }
  async setActive(id: string, active: boolean): Promise<void> {
    await this.run("UPDATE users SET is_active=? WHERE id=?", [active ? 1 : 0, id]);
  }
  async remove(id: string): Promise<number> {
    const r = await this.run("DELETE FROM users WHERE id=?", [id]);
    return r.meta?.changes ?? 0;
  }
}
