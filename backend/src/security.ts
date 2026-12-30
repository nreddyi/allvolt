import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

export const sha = (t: string) => createHash("sha256").update(t).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");
export const sameHash = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** One server secret, split into separate keys for separate jobs. */
export class Secrets {
  private box: Buffer;
  private mac: Buffer;
  constructor(secret: string) {
    if (secret.length < 32) throw new Error("APP_SECRET must have at least 32 characters.");
    const key = (use: string) => Buffer.from(hkdfSync("sha256", secret, "allvolt", use, 32));
    this.box = key("credentials");
    this.mac = key("codes");
  }

  /** APP_SECRET, or on a developer's computer a file made on first run. */
  static load(env: string | undefined, file: string, production: boolean): Secrets {
    if (env) return new Secrets(env);
    if (production) throw new Error("Set APP_SECRET before running in production.");
    if (!existsSync(file)) writeFileSync(file, newToken(), { mode: 0o600 });
    return new Secrets(readFileSync(file, "utf8").trim());
  }

  /** owner is bound in, so one operator's credentials cannot be moved to another. */
  seal(text: string, owner: string): string {
    const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", this.box, iv).setAAD(Buffer.from(owner));
    const body = Buffer.concat([c.update(text, "utf8"), c.final()]);
    return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64");
  }
  open(sealed: string, owner: string): string {
    const b = Buffer.from(sealed, "base64");
    const d = createDecipheriv("aes-256-gcm", this.box, b.subarray(0, 12), { authTagLength: 16 }).setAAD(Buffer.from(owner)).setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
  }
  /** Six digits are easy to guess from a plain hash, so this one needs the server's key. */
  codeHash(phone: string, code: string): string { return createHmac("sha256", this.mac).update(`${phone}:${code}`).digest("hex"); }
}

const derive = (p: string, salt: Buffer) => new Promise<Buffer>((ok, no) =>
  scrypt(p, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 }, (e, k) => (e ? no(e) : ok(k))));
export async function hashPassword(p: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString("base64")}.${(await derive(p, salt)).toString("base64")}`;
}
export async function checkPassword(p: string, saved: string): Promise<boolean> {
  const [salt, key] = saved.split(".").map((x) => Buffer.from(x, "base64"));
  return timingSafeEqual(await derive(p, salt!), key!);
}
