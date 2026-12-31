import { type LookupAddress, lookup } from "node:dns";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { BlockList, isIP } from "node:net";

export type Fetcher = (url: string, o?: { method?: string; headers?: Record<string, string>; body?: string }) => Promise<{ status: number; headers: Record<string, string | string[] | undefined>; json: any }>;

/** A problem the operator can act on. Its message is shown to them. */
export class RemoteError extends Error {}

const blocked = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]] as const) blocked.addSubnet(net, bits, "ipv4");

/** Only ordinary public addresses. For IPv6 that is 2000::/3, without the ranges that wrap an IPv4 address. */
export function isPublic(ip: string): boolean {
  if (isIP(ip) === 4) return !blocked.check(ip, "ipv4");
  const v6 = ip.toLowerCase();
  return isIP(ip) === 6 && /^[23]/.test(v6) && v6.split(":")[0]!.length === 4 && !/^(2002:|2001:0{0,4}:|2001::)/.test(v6);
}

/**
 * Operators tell this server which address to call, so an address must not be able to reach our own network.
 * The check happens at the moment of connecting, on the real IP. Redirects are not followed.
 */
export function makeFetcher({ allowThisComputer = false, timeoutMs = 10_000, maxBytes = 8_000_000 } = {}): Fetcher {
  return (raw, o = {}) => new Promise((ok, no) => {
    let url: URL;
    try { url = new URL(raw); } catch { return no(new RemoteError("The address is not valid.")); }
    const host = url.hostname.replace(/^\[|\]$/g, "");
    const local = allowThisComputer && (host === "localhost" || host === "127.0.0.1");
    if (url.username || url.password) return no(new RemoteError("The address must not contain a user name or password."));
    if (url.protocol !== "https:" && !(local && url.protocol === "http:")) return no(new RemoteError("The address must start with https://"));
    const refuse = () => new RemoteError("This address is not on the public internet.");
    if (!local && isIP(host) && !isPublic(host)) return no(refuse());

    const send = url.protocol === "https:" ? httpsRequest : httpRequest;
    const req = send(url, {
      method: o.method ?? "GET",
      headers: { Accept: "application/json", ...o.headers },
      signal: AbortSignal.timeout(timeoutMs),
      lookup: (name, opts, done) => lookup(name, { ...opts, all: true }, (e, found) => {
        if (e) return done(e, "", 0);
        const good = (found as LookupAddress[]).filter((a) => local || isPublic(a.address));
        if (!good.length) return done(refuse(), "", 0);
        if (opts.all) (done as unknown as (e: null, a: LookupAddress[]) => void)(null, good);
        else done(null, good[0]!.address, good[0]!.family);
      }),
    }, (res) => {
      const parts: Buffer[] = [];
      let size = 0;
      res.on("data", (d: Buffer) => { if ((size += d.length) > maxBytes) req.destroy(new RemoteError("The answer was too large.")); else parts.push(d); });
      res.on("error", fail);
      res.on("end", () => {
        let json: unknown = null;
        try { json = JSON.parse(Buffer.concat(parts).toString("utf8")); } catch { /* some answers have no body */ }
        ok({ status: res.statusCode ?? 0, headers: res.headers, json });
      });
    });
    const fail = (e: Error & { code?: string }) => no(e instanceof RemoteError ? e : new RemoteError(
      e.name === "AbortError" || e.name === "TimeoutError" ? "The server took too long to answer." : e.code === "ENOTFOUND" ? "This address does not exist." : `Could not connect (${e.code ?? "unknown reason"}).`));
    req.on("error", fail);
    req.end(o.body);
  });
}
