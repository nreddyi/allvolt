import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { field } from "./accounts.ts";
import { AppError } from "./types.ts";

/** Requests for help from drivers. */
export class Support {
  constructor(private db: DatabaseSync, private now: () => number = Date.now) {}
  create(ownerId: string, message: unknown, sessionId: unknown): void {
    const text = field(message, "message", 5, 1000);
    let session: string | null = null;
    if (sessionId !== undefined && sessionId !== null) {
      session = String(sessionId);
      if (!this.db.prepare("SELECT 1 FROM sessions WHERE id = ? AND owner_id = ?").get(session, ownerId)) throw new AppError(404, "no_session", "That charge was not found.");
    }
    if ((this.db.prepare("SELECT COUNT(*) AS n FROM tickets WHERE owner_id = ? AND status = 'open'").get(ownerId) as { n: number }).n >= 5) throw new AppError(429, "too_many", "You already have 5 open requests. We will answer those first.");
    this.db.prepare("INSERT INTO tickets (id, owner_id, session_id, message, status, created_at) VALUES (?,?,?,?,'open',?)").run(randomUUID(), ownerId, session, text, this.now());
  }
  list(ownerId: string) {
    return (this.db.prepare("SELECT t.id, t.message, t.reply, t.status, t.created_at AS createdAt, t.closed_at AS closedAt, s.station_name AS station FROM tickets t LEFT JOIN sessions s ON s.id = t.session_id WHERE t.owner_id = ? ORDER BY t.created_at DESC LIMIT 50").all(ownerId) as any[])
      .map((t) => ({ ...t, createdAt: new Date(t.createdAt).toISOString(), closedAt: t.closedAt && new Date(t.closedAt).toISOString() }));
  }
}
