import { type Fetcher, RemoteError } from "./safeFetch.ts";

export const VERSION = "2.2.1";
type Role = "SENDER" | "RECEIVER";

/** Talks to one operator's OCPI 2.2.1 server. */
export class OcpiClient {
  private found: Promise<Map<string, string>> | null = null;
  constructor(private versionsUrl: string, private token: string, private fetcher: Fetcher) {}

  /** Address of a module, such as "locations". Looked up once, and again after a failure. */
  async endpoint(module: string, role: Role): Promise<string> {
    this.found ??= this.discover().catch((e) => { this.found = null; throw e; });
    const url = (await this.found).get(`${module}/${role}`);
    if (!url) throw new RemoteError(`The server does not offer the "${module}" module.`);
    return url;
  }

  /** Every page of a list. */
  async list(module: string, params: Record<string, string> = {}): Promise<any[]> {
    const base = await this.endpoint(module, "SENDER"), out: any[] = [];
    for (let page = 0; page < 100; page++) {
      const url = new URL(base);
      for (const [k, v] of Object.entries({ ...params, offset: String(out.length), limit: "100" })) url.searchParams.set(k, v);
      const { data, headers } = await this.call(url.href);
      if (!Array.isArray(data)) throw new RemoteError(`The "${module}" answer is not a list.`);
      out.push(...data);
      const total = Number(headers["x-total-count"]);
      if (!data.length || (Number.isFinite(total) && headers["x-total-count"] !== undefined ? out.length >= total : !headers.link)) return out;
    }
    throw new RemoteError(`The "${module}" list is too long.`);
  }

  async command(name: string, body: object): Promise<string> {
    const { data } = await this.call(`${(await this.endpoint("commands", "RECEIVER")).replace(/\/$/, "")}/${name}`, body);
    return String(data?.result ?? "UNKNOWN");
  }

  private async discover(): Promise<Map<string, string>> {
    const versions = (await this.call(this.versionsUrl)).data;
    const url = Array.isArray(versions) && versions.find((v) => v?.version === VERSION)?.url;
    if (!url) throw new RemoteError(`The server does not offer OCPI ${VERSION}.`);
    const details = (await this.call(String(url))).data;
    if (!Array.isArray(details?.endpoints)) throw new RemoteError("The version details have no list of modules.");
    return new Map(details.endpoints.map((e: any) => [`${e.identifier}/${e.role}`, String(e.url)]));
  }

  private async call(url: string, body?: object): Promise<{ data: any; headers: Record<string, any> }> {
    const r = await this.fetcher(url, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Token ${Buffer.from(this.token).toString("base64")}`, ...(body && { "Content-Type": "application/json" }) },
      ...(body && { body: JSON.stringify(body) }),
    });
    if (r.status === 401 || r.status === 403) throw new RemoteError("The server refused the token.");
    if (r.status < 200 || r.status > 299) throw new RemoteError(`The server answered with error ${r.status}.`);
    const code = r.json?.status_code;
    if (typeof code !== "number" || code < 1000 || code > 1999) throw new RemoteError(`The server reported a problem${code ? ` (OCPI ${code})` : ": the answer is not OCPI"}.`);
    return { data: r.json.data, headers: r.headers };
  }
}
