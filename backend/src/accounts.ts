import { randomInt, randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { together } from "./db.ts";
import { checkPassword, hashPassword, newToken, sameHash, type Secrets, sha } from "./security.ts";
import { AppError } from "./types.ts";

/** Sends sign-in codes. The one used in development prints them in the server window. */
export interface CodeSender { where: "sms" | "terminal"; send(phone: string, code: string): Promise<void> }
export const terminalSender: CodeSender = {
  where: "terminal",
  async send(phone, code) { console.log(`\nSign-in code for ${phone}: ${code}\n`); },
};

export interface Caller { ownerId: string; deviceId: string; signedIn: boolean }
export interface Staff { id: string; role: "operator" | "admin"; email: string; operatorId: string | null }

const MIN = 60_000, DAY = 86_400_000;
export const LOGIN_HOURS = 12;

/** Drivers. Each installed app has its own secret, and signing in links it to a person. */
export class Drivers {
  constructor(private db: DatabaseSync, private secrets: Secrets, private sender: CodeSender | null, private now: () => number = Date.now) {}

  newDevice(): string {
    const token = newToken();
    this.db.prepare("INSERT INTO devices (id, token_hash, created_at) VALUES (?,?,?)").run(randomUUID(), sha(token), this.now());
    return token;
  }

  caller(header: string | undefined): Caller {
    const token = header?.match(/^Bearer ([\w-]{20,100})$/)?.[1];
    const d = token && (this.db.prepare("SELECT id, user_id FROM devices WHERE token_hash = ?").get(sha(token)) as { id: string; user_id: string | null } | undefined);
    if (!d) throw new AppError(401, "no_device", "This app needs to register again.");
    return { deviceId: d.id, ownerId: d.user_id ?? d.id, signedIn: d.user_id !== null };
  }

  me(c: Caller) {
    const u = c.signedIn ? (this.db.prepare("SELECT phone FROM users WHERE id = ?").get(c.ownerId) as { phone: string }) : null;
    return { signedIn: c.signedIn, phone: u?.phone ?? null, codeBy: this.sender?.where ?? null };
  }

  async sendCode(raw: unknown): Promise<{ sentBy: string }> {
    if (!this.sender) throw new AppError(503, "no_sms", "Sign-in is not available yet.");
    const phone = cleanPhone(raw), t = this.now(), day = Math.floor(t / DAY);
    const old = this.db.prepare("SELECT sent_at, day, sent_today FROM codes WHERE phone = ?").get(phone) as { sent_at: number; day: number; sent_today: number } | undefined;
    if (old && t - old.sent_at < MIN) throw new AppError(429, "wait", "A code was just sent. Wait a minute before asking for another.");
    const today = old?.day === day ? old.sent_today : 0;
    if (today >= 5) throw new AppError(429, "too_many_codes", "Too many codes were sent to this number today. Try again tomorrow.");
    const code = String(randomInt(1_000_000)).padStart(6, "0");
    this.db.prepare("INSERT OR REPLACE INTO codes (phone, code_hash, expires_at, tries, sent_at, day, sent_today) VALUES (?,?,?,0,?,?,?)")
      .run(phone, this.secrets.codeHash(phone, code), t + 5 * MIN, t, day, today + 1);
    await this.sender.send(phone, code);
    return { sentBy: this.sender.where };
  }

  verify(c: Caller, raw: unknown, code: unknown): void {
    const phone = cleanPhone(raw);
    const row = this.db.prepare("SELECT code_hash, expires_at, tries FROM codes WHERE phone = ?").get(phone) as { code_hash: string; expires_at: number; tries: number } | undefined;
    if (!row || row.expires_at < this.now() || row.tries >= 5) throw new AppError(400, "code_expired", "This code has expired. Ask for a new one.");
    this.db.prepare("UPDATE codes SET tries = tries + 1 WHERE phone = ?").run(phone);
    if (typeof code !== "string" || !sameHash(row.code_hash, this.secrets.codeHash(phone, code.trim()))) throw new AppError(400, "wrong_code", "That code is not right. Check it and try again.");
    if (this.charging(c.ownerId)) throw new AppError(409, "charging", "Finish your current charge before signing in.");
    together(this.db, () => {
      this.db.prepare("UPDATE codes SET expires_at = 0 WHERE phone = ?").run(phone);
      let id = (this.db.prepare("SELECT id FROM users WHERE phone = ?").get(phone) as { id: string } | undefined)?.id;
      if (!id) {
        id = randomUUID();
        this.db.prepare("INSERT INTO users (id, role, phone, created_at) VALUES (?,'driver',?,?)").run(id, phone, this.now());
      }
      this.db.prepare("UPDATE devices SET user_id = ? WHERE id = ?").run(id, c.deviceId);
      // Charges and requests made on this phone before signing in now belong to the person.
      this.db.prepare("UPDATE sessions SET owner_id = ? WHERE owner_id = ?").run(id, c.deviceId);
      this.db.prepare("UPDATE tickets SET owner_id = ? WHERE owner_id = ?").run(id, c.deviceId);
      this.db.prepare("UPDATE bookings SET owner_id = ? WHERE owner_id = ?").run(id, c.deviceId);
    });
  }

  signOut(c: Caller): void { this.db.prepare("UPDATE devices SET user_id = NULL WHERE id = ?").run(c.deviceId); }

  /** Removes who the person is. Charges stay, without a name, because the accounts must still add up. */
  deleteAccount(c: Caller): void {
    if (!c.signedIn) throw new AppError(400, "not_signed_in", "You are not signed in.");
    if (this.charging(c.ownerId)) throw new AppError(409, "charging", "Finish your current charge first.");
    together(this.db, () => {
      this.db.prepare("UPDATE devices SET user_id = NULL WHERE user_id = ?").run(c.ownerId);
      this.db.prepare("UPDATE users SET phone = NULL, deleted_at = ? WHERE id = ?").run(this.now(), c.ownerId);
      this.db.prepare("UPDATE bookings SET state = 'cancelled' WHERE owner_id = ? AND state = 'booked'").run(c.ownerId);
      this.db.prepare("UPDATE tickets SET message = '(removed)', reply = NULL, status = 'closed' WHERE owner_id = ?").run(c.ownerId);
    });
  }

  private charging(owner: string): boolean {
    return !!this.db.prepare("SELECT 1 FROM sessions WHERE owner_id = ? AND state NOT IN ('finished','failed')").get(owner);
  }
}

/** People who use the web console: charging operators, and Allvolt's own admins. */
export class StaffAccounts {
  private fails = new Map<string, { n: number; until: number }>();
  constructor(private db: DatabaseSync, private now: () => number = Date.now) {}

  async registerOperator(b: Record<string, unknown>): Promise<string> {
    const name = field(b.company, "company name", 2, 80), phone = cleanPhone(b.phone), email = cleanEmail(b.email), hash = await hashPassword(goodPassword(b.password));
    const op = randomUUID(), user = randomUUID();
    try {
      together(this.db, () => {
        this.db.prepare("INSERT INTO operators (id, name, email, phone, status, created_at) VALUES (?,?,?,?,'pending',?)").run(op, name, email, phone, this.now());
        this.db.prepare("INSERT INTO users (id, role, email, password, operator_id, created_at) VALUES (?,'operator',?,?,?,?)").run(user, email, hash, op, this.now());
      });
    } catch (e) {
      if (String(e).includes("UNIQUE")) throw new AppError(409, "email_used", "This email already has an account. Sign in instead.");
      throw e;
    }
    this.log(user, "Registered as an operator", name);
    return this.login(user);
  }

  /** Makes an admin, or gives an existing admin a new password and signs them out everywhere. */
  async setAdmin(rawEmail: string, password: string): Promise<void> {
    const email = cleanEmail(rawEmail), hash = await hashPassword(goodPassword(password));
    const u = this.db.prepare("SELECT id, role FROM users WHERE email = ?").get(email) as { id: string; role: string } | undefined;
    if (u && u.role !== "admin") throw new AppError(409, "email_used", "This email belongs to an operator.");
    if (u) {
      this.db.prepare("UPDATE users SET password = ? WHERE id = ?").run(hash, u.id);
      this.db.prepare("DELETE FROM logins WHERE user_id = ?").run(u.id);
    } else this.db.prepare("INSERT INTO users (id, role, email, password, created_at) VALUES (?,'admin',?,?,?)").run(randomUUID(), email, hash, this.now());
  }

  async signIn(rawEmail: unknown, password: unknown): Promise<string> {
    const email = cleanEmail(rawEmail), t = this.now(), f = this.fails.get(email);
    if (f && f.until <= t) this.fails.delete(email);
    if (f && f.until > t && f.n >= 8) throw new AppError(429, "locked", "Too many wrong passwords. Try again in 15 minutes.");
    // Counted before the slow check, so many guesses at once are also limited.
    this.fails.set(email, { n: (this.fails.get(email)?.n ?? 0) + 1, until: t + 15 * MIN });
    const u = this.db.prepare("SELECT id, password FROM users WHERE email = ? AND role IN ('operator','admin')").get(email) as { id: string; password: string } | undefined;
    // An unknown email takes as long as a known one, so timing does not reveal who has an account.
    const ok = await checkPassword(typeof password === "string" ? password.slice(0, 200) : "", u?.password ?? NOBODY);
    if (!u || !ok) throw new AppError(401, "wrong_login", "The email or password is not right.");
    this.fails.delete(email);
    this.log(u.id, "Signed in");
    return this.login(u.id);
  }

  who(cookie: string | undefined): Staff | null {
    const token = cookieToken(cookie);
    return token ? ((this.db.prepare("SELECT u.id, u.role, u.email, u.operator_id AS operatorId FROM logins l JOIN users u ON u.id = l.user_id WHERE l.token_hash = ? AND l.expires_at > ?")
      .get(sha(token), this.now()) as Staff | undefined) ?? null) : null;
  }
  signOut(cookie: string | undefined): void {
    const token = cookieToken(cookie);
    if (token) this.db.prepare("DELETE FROM logins WHERE token_hash = ?").run(sha(token));
  }
  log(userId: string, action: string, target: string | null = null, detail: string | null = null): void {
    this.db.prepare("INSERT INTO audit (at, user_id, action, target, detail) VALUES (?,?,?,?,?)").run(this.now(), userId, action, target, detail);
  }
  private login(userId: string): string {
    const token = newToken();
    this.db.prepare("DELETE FROM logins WHERE expires_at < ?").run(this.now());
    this.db.prepare("INSERT INTO logins (token_hash, user_id, expires_at) VALUES (?,?,?)").run(sha(token), userId, this.now() + LOGIN_HOURS * 60 * MIN);
    return token;
  }
}
const NOBODY = await hashPassword(newToken());
const cookieToken = (c: string | undefined) => c?.match(/(?:^|;\s*)allvolt=([\w-]{20,100})(?:;|$)/)?.[1];

export function field(v: unknown, name: string, min: number, max: number): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (s.length < min || s.length > max) throw new AppError(400, "bad_input", `Enter the ${name} (${min} to ${max} characters).`);
  return s;
}
function cleanPhone(v: unknown): string {
  const d = typeof v === "string" ? v.replace(/[\s()-]/g, "").replace(/^(\+?91|0)(?=\d{10}$)/, "") : "";
  if (!/^[6-9]\d{9}$/.test(d)) throw new AppError(400, "bad_phone", "Enter a 10-digit Indian mobile number.");
  return `+91${d}`;
}
function cleanEmail(v: unknown): string {
  const s = typeof v === "string" ? v.trim().toLowerCase() : "";
  if (s.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) throw new AppError(400, "bad_email", "Enter a valid email address.");
  return s;
}
function goodPassword(v: unknown): string {
  if (typeof v !== "string" || v.length < 12 || v.length > 200) throw new AppError(400, "weak_password", "Use a password with at least 12 characters.");
  return v;
}
