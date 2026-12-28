import { D1Repository } from "../repository";
import { toSqliteTimestamp } from "../convert";

export class SubscriptionsRepository extends D1Repository {
  async plans(): Promise<any[]> { return this.all("SELECT id,slug,name,product,plan_type,billing_cycle,price,original_price,discount,currency,duration_days,features,description,short_description,badge,is_popular,is_recommended,status,display_order FROM subscription_plans"); }
  async list(): Promise<any[]> { return this.all("SELECT id,user_id,plan_code,amount_inr,status,cancel_at_period_end,cancelled_at,starts_at,expires_at,created_at,updated_at,payment_id,order_id FROM subscriptions"); }
  async upsert(s: any): Promise<void> {
    const now = toSqliteTimestamp(new Date());
    await this.run("INSERT INTO subscriptions (id,user_id,plan_code,amount_inr,cancel_at_period_end,status,starts_at,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET plan_code=excluded.plan_code,amount_inr=excluded.amount_inr,status=excluded.status,updated_at=excluded.updated_at",
      [s.id, s.user_id, s.plan_code ?? "free", s.amount_inr ?? 0, s.cancel_at_period_end ?? 0, s.status ?? "active", s.starts_at ?? now, s.created_at ?? now, now]);
  }
  async recordPayment(p: any): Promise<void> {
    const now = toSqliteTimestamp(new Date());
    await this.run("INSERT INTO payment_transactions (id,user_id,amount,status,created_at) VALUES (?,?,?,?,?)",
      [p.id, p.user_id, p.amount ?? 0, p.status ?? "pending", p.created_at ?? now]);
  }
  async claimWebhook(id: string): Promise<boolean> {
    await this.run("INSERT OR IGNORE INTO webhook_events (id,provider,event_id,processed,received_at) VALUES (?,?,?,?,?)", [id, "test", id, 1, toSqliteTimestamp(new Date())]);
    return true;
  }
}
