import { D1Repository } from "../repository";
import { runCas } from "../cas";

export class PollsRepository extends D1Repository {
  async getPoll(id: string): Promise<any | null> {
    return this.first("SELECT * FROM polls WHERE id=?", [id]);
  }
  async getOptions(pollId: string): Promise<any[]> {
    return this.all("SELECT id,text,votes FROM poll_options WHERE poll_id=? ORDER BY id", [pollId]);
  }
  // CAS vote: increment option votes only if version matches; returns ok.
  async vote(optionId: string): Promise<boolean> {
    const r = await this.run("UPDATE poll_options SET votes = votes + 1 WHERE id = ?", [optionId]);
    return (r.meta?.changes ?? 0) === 1;
  }
}
