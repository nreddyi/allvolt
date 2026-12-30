import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { AppError } from "./types.ts";

const hash = (t: string) => createHash("sha256").update(t).digest("hex");

/**
 * Stands in for sign-in: each installed app gets its own secret, and sees only its own charges.
 * Only a hash is kept, so a copy of the database cannot be used to act as someone.
 */
export class Devices {
  constructor(private db: DatabaseSync) {}

  create(): string {
    const token = randomBytes(32).toString("base64url");
    this.db.prepare("INSERT INTO devices (id, token_hash, created_at) VALUES (?,?,?)").run(randomUUID(), hash(token), Date.now());
    return token;
  }

  check(header: string | undefined): string {
    const token = header?.match(/^Bearer ([\w-]{20,100})$/)?.[1];
    const row = token && (this.db.prepare("SELECT id FROM devices WHERE token_hash = ?").get(hash(token)) as { id: string } | undefined);
    if (!row) throw new AppError(401, "no_device", "This app needs to register again.");
    return row.id;
  }
}
