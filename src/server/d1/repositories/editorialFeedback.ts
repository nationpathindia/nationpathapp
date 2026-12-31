import { D1Repository } from "../repository";
import { toSqliteTimestamp } from "../convert";

const ALLOWED_KINDS = new Set(["correction", "comment", "approval", "return_for_revision"]);

export type FeedbackRow = {
  id: string;
  assignment_id: string;
  article_id: string;
  reporter_id: string;
  editor_id: string;
  editor_name: string | null;
  kind: string;
  body: string;
  created_at: string;
};

export class EditorialFeedbackRepository extends D1Repository {
  async create(row: FeedbackRow): Promise<boolean> {
    const now = toSqliteTimestamp(new Date());
    const r = await this.run(
      `INSERT INTO editorial_feedback (id, assignment_id, article_id, reporter_id, editor_id, editor_name, kind, body, created_at)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [row.id, row.assignment_id, row.article_id, row.reporter_id, row.editor_id, row.editor_name ?? null, row.kind, row.body, now]
    );
    return (r.meta?.changes ?? 0) === 1;
  }
  async listByAssignment(assignmentId: string, limit = 50): Promise<any[]> {
    return this.all(
      "SELECT * FROM editorial_feedback WHERE assignment_id=? ORDER BY created_at DESC LIMIT ?",
      [assignmentId, String(Math.min(Number(limit) || 50, 100))]
    );
  }
  static validateKind(k: string): boolean { return ALLOWED_KINDS.has(k); }
}
