const $ = (s) => document.querySelector(s);
class Html { constructor(s) { this.s = s; } }
/** Everything put into a page is escaped, unless it was itself made with html``. */
const esc = (v) => v instanceof Html ? v.s : Array.isArray(v) ? v.map(esc).join("") : String(v ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const html = (parts, ...v) => new Html(parts.reduce((a, p, i) => a + esc(v[i - 1]) + p));
const rs = (p) => (p / 100).toLocaleString("en-IN", { style: "currency", currency: "INR" });
const kwh = (w) => `${(w / 1000).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kWh`;
const when = (t) => new Date(t).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
const pct = (bp) => `${bp / 100}%`;
let me = null, tt;
const toast = (m) => { const p = document.createElement("p"); p.textContent = m; $("#toast").replaceChildren(p); clearTimeout(tt); tt = setTimeout(() => $("#toast").replaceChildren(), 5000); };

async function api(path, method = "GET", body) {
  const r = await fetch(`/api/console${path}`, { method, headers: { "X-Allvolt": "1", ...(body && { "Content-Type": "application/json" }) }, body: body && JSON.stringify(body) }).catch(() => { throw new Error("The server did not answer."); });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && me) { me = null; show(); }
  if (!r.ok) throw new Error(j.message ?? "Something went wrong.");
  return j;
}
const table = (heads, rows, empty) => rows.length ? html`<div class="scroll"><table><thead><tr>${heads.map((h) => h[0] === ">" ? html`<th class="n">${h.slice(1)}</th>` : html`<th>${h}</th>`)}</tr></thead><tbody>${rows}</tbody></table></div>` : html`<p class="mut">${empty}</p>`;
const stat = (n, label, hot) => html`<div class="${hot ? "hot" : ""}"><b>${n}</b><span>${label}</span></div>`;
const STATUS = { pending: ["Waiting for approval", "warn"], sandbox: ["In testing", "good"], live: ["Live", "good"], suspended: ["Suspended", "bad"] };
const status = (s) => html`<span class="${STATUS[s][1]}">${STATUS[s][0]}</span>`;
const STATE = { pending: "Starting", checking: "Starting", charging: "Charging", stopping: "Stopping", billing: "Billing", finished: "Finished", failed: "Did not start" };

const chargeTable = (list, admin) => table(["When", ...(admin ? ["Network"] : []), "Station", "State", ">Energy", ">Energy price", ">GST", ">Total"], list.map((c) => html`<tr>
  <td>${when(c.createdAt)}${c.test ? html`<br><span class="sm warn">Test</span>` : ""}</td>${admin ? html`<td>${c.network}</td>` : ""}<td>${c.station}<br><span class="sm mut">${c.connector}</span></td>
  <td>${STATE[c.state]}${c.failure ? html`<br><span class="sm mut">${c.failure}</span>` : ""}${c.mismatch ? html`<br><span class="sm bad">Operator's record says ${kwh(c.recordWh)}</span>` : ""}${admin ? html`<br><button class="btn two sm" data-do="events" data-id="${c.id}">History</button>` : ""}</td>
  <td class="n">${kwh(c.wh)}</td><td class="n">${c.energyPaise == null ? "" : rs(c.energyPaise)}</td><td class="n">${c.gstPaise == null ? "" : rs(c.gstPaise)}</td><td class="n">${c.totalPaise == null ? "" : rs(c.totalPaise)}</td></tr>`), "No charges yet.");
const settleTable = (list, admin) => table(["Made", ...(admin ? ["Operator"] : []), ">Charges", ">Energy price", ">Commission", ">GST collected", ">To pay operator", "Paid"], list.map((s) => html`<tr>
  <td>${when(s.createdAt)}${s.test ? html`<br><span class="sm warn">Test, no real money</span>` : ""}</td>${admin ? html`<td>${s.operator}</td>` : ""}<td class="n">${s.charges}<br><span class="sm mut">${kwh(s.wh)}</span></td><td class="n">${rs(s.energyPaise)}</td><td class="n">${rs(s.commissionPaise)}</td><td class="n">${rs(s.gstPaise)}</td><td class="n"><b>${rs(s.payablePaise)}</b></td>
  <td>${s.paidAt ? html`${when(s.paidAt)}<br><span class="sm mut">${s.reference}</span>` : admin ? html`<form class="row" data-form="paid" data-id="${s.id}"><label>Bank reference<input name="reference" required minlength="3" maxlength="60"></label><button class="btn two">Mark paid</button></form>` : "Not yet"}</td></tr>`), "No settlements yet.");
const GSTNOTE = html`<p class="sm mut">The amount to pay is energy price plus GST, minus commission. Who reports the GST must be agreed with an accountant before real payments.</p>`;

const PAGES = {
  operator: {
    home: ["Overview", async () => {
      const o = await api("/operator"), c = o.connection, done = [!!c, !!c?.result?.ok, o.hasInboundToken, o.status === "sandbox" || o.status === "live"];
      return html`<h1>${o.name}</h1><div class="stats">${stat(STATUS[o.status][0], "Status", done[3])}${stat(o.active, "Charging now")}${stat(o.totals.charges, "Finished charges")}${stat(kwh(o.totals.wh), "Energy")}${stat(rs(o.totals.energy), "Energy price")}</div>
      <section><h2>Getting connected</h2><ol class="steps">${["Save your OCPI address and token", "Pass the connection check", "Make a token so your system can send us updates", "Allvolt approves you for testing"].map((t, i) => html`<li class="${done[i] ? "good" : ""}">${t}${done[i] ? ": done" : ""}</li>`)}</ol></section>
      <p class="mut">Commission: ${pct(o.commissionBp)} of the energy price.</p>`;
    }],
    connection: ["Connection", async () => {
      const o = await api("/operator"), c = o.connection, r = c?.result;
      return html`<h1>Connection</h1><div class="split"><section class="stack"><h2>How we reach you</h2><p class="mut">We need OCPI 2.2.1 with locations, tariffs, sessions and commands.</p>
      <form data-form="connection"><label>OCPI versions address<input name="url" required type="url" value="${c?.url}" placeholder="https://example.com/ocpi/versions"></label><label>Token you give us<input name="token" required type="password" autocomplete="off" minlength="4"></label><p class="sm mut">The token is stored encrypted and is never shown again. Changing the connection means a new check and approval.</p><button class="btn">Save</button></form></section>
      <section class="stack"><h2>Check</h2>${r ? html`<div class="box"><p class="${r.ok ? "good" : "bad"}">${r.message}</p>${r.stations || r.ok ? html`<p>${r.chargers} charger${r.chargers === 1 ? "" : "s"} at ${r.stations} station${r.stations === 1 ? "" : "s"}</p>` : ""}${r.leftOut.price ? html`<p class="warn">${r.leftOut.price} left out: only one price per kWh in rupees is supported so far.</p>` : ""}${r.leftOut.start ? html`<p class="warn">${r.leftOut.start} left out: they do not allow starting from an app.</p>` : ""}<p class="sm mut">Checked ${when(c.testedAt)}</p></div>` : html`<p class="mut">${c ? "Not checked yet." : "Save the connection first."}</p>`}
      <button class="btn" data-do="check" ${c ? "" : "disabled"}>Run the check</button>
      <h2>How you reach us</h2><label>Our OCPI address<code>${o.ourVersionsUrl}</code></label><div id="token"></div><button class="btn two" data-do="token">${o.hasInboundToken ? "Replace token" : "Make a token"}</button></section></div>`;
    }],
    stations: ["Stations", async () => {
      const { stations, problem } = await api("/operator/stations");
      return html`<h1>Stations</h1>${problem ? html`<p class="bad">${problem}</p>` : ""}<p class="mut">Read from your system. Change prices and stations there, and they update here within a minute.</p>
      ${table(["Station", "Charger", "Type", "Status", ">Price per kWh, before GST"], stations.flatMap((s) => s.connectors.map((c) => html`<tr><td>${s.name}<br><span class="sm mut">${s.address}</span></td><td>${c.label}</td><td>${c.type}, ${c.kw} kW</td><td class="${c.status === "free" ? "good" : "warn"}">${{ free: "Free", busy: "In use", broken: "Not working" }[c.status]}</td><td class="n">${rs(c.paisePerKwh)}</td></tr>`)), "No stations to show. Check your connection.")}`;
    }],
    charges: ["Charges", async () => html`<h1>Charges</h1>${chargeTable((await api("/operator/charges")).charges)}`],
    settlements: ["Settlements", async () => html`<h1>Settlements</h1>${settleTable((await api("/operator/settlements")).settlements)}${GSTNOTE}`],
  },
  admin: {
    home: ["Overview", async () => {
      const o = await api("/overview".replace("/", "/admin/")), max = Math.max(1, ...o.days.map((d) => d.wh)), sum = (k) => o.networks.reduce((n, x) => n + x[k], 0);
      const money = (t, m) => html`<section><h2>${t}</h2><div class="stats">${stat(m.charges, "Finished charges")}${stat(kwh(m.wh), "Energy")}${stat(rs(m.total), "Paid by drivers")}${stat(rs(m.commission), "Our commission")}</div></section>`;
      return html`<h1>Overview</h1><div class="stats">${stat(o.active, "Charging now", true)}${stat(o.drivers, "Signed-in drivers")}${stat(o.devices, "Installed apps")}${stat(o.operators, `Operators, ${o.waiting} waiting`)}${stat(`${sum("free")} of ${sum("chargers")}`, "Chargers free")}${stat(o.openTickets, "Open support requests")}</div>
      ${money("Test charges, no real money", o.test)}${o.real.charges ? money("Real charges", o.real) : html`<section><h2>Real charges</h2><p class="mut">None. Real charging needs a payment company and a live operator.</p></section>`}
      <section><h2>Energy in the last 14 days, all charges</h2><svg viewBox="0 0 700 170" role="img" aria-label="Energy per day">${o.days.map((d, i) => { const h = Math.round((d.wh / max) * 110); return html`<rect x="${i * 50 + 6}" y="${130 - h}" width="38" height="${Math.max(h, 1)}" rx="4" fill="${i === 13 ? "#2df08c" : "#0a1534"}"/><text x="${i * 50 + 25}" y="150" font-size="12" text-anchor="middle" fill="#4d5a75">${new Date(d.day).getDate()}</text>${d.wh ? html`<text x="${i * 50 + 25}" y="${124 - h}" font-size="12" text-anchor="middle" fill="#0a1534">${(d.wh / 1000).toFixed(1)}</text>` : ""}`; })}</svg><p class="sm mut">kWh per day. ${o.failed} charge${o.failed === 1 ? "" : "s"} did not start.</p></section>
      <section><h2>Networks</h2>${table(["Network", ">Stations", ">Chargers", ">Free", ">Not working", "Connection"], o.networks.map((n) => html`<tr><td>${n.name}${n.test ? html`<br><span class="sm warn">Test</span>` : ""}</td><td class="n">${n.stations}</td><td class="n">${n.chargers}</td><td class="n">${n.free}</td><td class="n">${n.broken}</td><td class="${n.problem ? "bad" : "good"}">${n.problem ?? "Working"}</td></tr>`), "No networks are on.")}</section>`;
    }],
    operators: ["Operators", async () => {
      const { operators } = await api("/admin/operators");
      return html`<h1>Operators</h1>${operators.length ? operators.map((o) => html`<section class="box"><h2>${o.name}</h2><p>${status(o.status)}. ${o.email}, ${o.phone}</p><p class="sm ${o.ok ? "good" : "warn"}">${o.url ? `${o.url}. ${o.ok ? "Connection works" : o.ok === 0 ? "Connection does not work" : "Not checked yet"}` : "No connection saved yet"}</p>
        <form class="row" data-form="operator" data-id="${o.id}"><label>Status<select name="status"><option value="sandbox" ${o.status !== "suspended" ? "selected" : ""}>In testing</option><option value="suspended" ${o.status === "suspended" ? "selected" : ""}>Suspended</option></select></label><label>Commission, %<input name="commission" type="number" min="0" max="50" step="0.01" value="${o.commissionBp / 100}"></label><button class="btn">${o.status === "pending" ? "Approve" : "Save"}</button></form>
        <p>${o.unsettled} charge${o.unsettled === 1 ? "" : "s"} not settled yet</p><button class="btn two" data-do="settle" data-id="${o.id}" ${o.unsettled ? "" : "disabled"}>Make a settlement</button></section>`) : html`<p class="mut">No operators have registered yet. Send them the address of this page.</p>`}`;
    }],
    charges: ["Charges", async () => html`<h1>Charges</h1><div id="events"></div>${chargeTable((await api("/admin/charges")).charges, true)}`],
    settlements: ["Settlements", async () => html`<h1>Settlements</h1>${settleTable((await api("/admin/settlements")).settlements, true)}${GSTNOTE}`],
    support: ["Support", async () => {
      const { tickets } = await api("/admin/tickets");
      return html`<h1>Support requests</h1>${tickets.length ? tickets.map((t) => html`<section class="box"><p class="sm mut">${when(t.createdAt)}${t.station ? `. ${t.station}, ${STATE[t.state].toLowerCase()}${t.totalPaise ? `, ${rs(t.totalPaise)}` : ""}` : ""}</p><p>${t.message}</p>${t.status === "open" ? html`<form data-form="ticket" data-id="${t.id}"><label>Reply<textarea name="reply" required minlength="2" maxlength="1000" rows="3"></textarea></label><button class="btn">Send and close</button></form>` : html`<p class="good">Closed${t.reply ? `: ${t.reply}` : ""}</p>`}</section>`) : html`<p class="mut">No requests yet.</p>`}`;
    }],
    log: ["Activity log", async () => html`<h1>Activity log</h1>${table(["When", "Who", "What", "Details"], (await api("/admin/audit")).audit.map((a) => html`<tr><td>${when(a.at)}</td><td>${a.email}</td><td>${a.action}</td><td>${[a.target, a.detail].filter(Boolean).join(". ")}</td></tr>`), "Nothing yet.")}`],
  },
};
const signIn = html`<h1>Allvolt console</h1><div class="split"><section><h2>Sign in</h2><form data-form="login"><label>Email<input name="email" type="email" required autocomplete="username"></label><label>Password<input name="password" type="password" required autocomplete="current-password"></label><button class="btn">Sign in</button></form></section>
<section><h2>Register your charging network</h2><form data-form="register"><label>Company name<input name="company" required minlength="2" maxlength="80" autocomplete="organization"></label><label>Mobile number<input name="phone" type="tel" required autocomplete="tel"></label><label>Work email<input name="email" type="email" required autocomplete="email"></label><label>Password, at least 12 characters<input name="password" type="password" required minlength="12" autocomplete="new-password"></label><button class="btn">Register</button></form></section></div>`;

let turn = 0;
async function show() {
  const mine = ++turn, pages = me && PAGES[me.role], name = location.hash.slice(1), page = pages && (Object.hasOwn(pages, name) ? name : "home");
  $("#top").innerHTML = esc(html`<b>Allvolt</b>${pages ? Object.entries(pages).map(([k, [t]]) => html`<a href="#${k}" ${k === page ? new Html('aria-current="page"') : ""}>${t}</a>`) : ""}${me ? html`<button class="end" data-do="logout">Sign out</button>` : ""}`);
  let body;
  try { body = me ? await pages[page][1]() : signIn; } catch (e) { body = html`<h1>${pages?.[page]?.[0] ?? "Allvolt console"}</h1><p class="bad">${e.message}</p>`; }
  if (mine === turn) $("#main").innerHTML = esc(body);
}
const enter = async () => { me = await api("/me").catch(() => null); await show(); };
const FORMS = {
  login: async (f) => { await api("/login", "POST", f); await enter(); }, register: async (f) => { await api("/register", "POST", f); location.hash = "home"; await enter(); },
  connection: async (f) => { await api("/operator/connection", "PUT", f); toast("Saved. Now run the check."); await show(); },
  operator: async (f, id) => { await api(`/admin/operators/${id}`, "PUT", { status: f.status, commissionBp: Math.round(Number(f.commission) * 100) }); toast("Saved"); await show(); },
  paid: async (f, id) => { await api(`/admin/settlements/${id}/paid`, "PUT", f); toast("Marked as paid"); await show(); },
  ticket: async (f, id) => { await api(`/admin/tickets/${id}`, "PUT", f); toast("Reply sent"); await show(); },
};
const DO = {
  logout: async () => { await api("/logout", "POST"); me = null; await show(); },
  check: async () => { await api("/operator/connection/check", "POST"); await show(); },
  token: async () => { const { token } = await api("/operator/token", "POST"); $("#token").innerHTML = esc(html`<div class="box"><p><b>Copy this token now.</b> It is not shown again.</p><code>${token}</code></div>`); },
  settle: async (id) => { await api("/admin/settlements", "POST", { operatorId: id }); location.hash = "settlements"; },
  events: async (id) => { const { events } = await api(`/admin/charges/${id}`); $("#events").innerHTML = esc(html`<section class="box"><h2>History of this charge</h2>${table(["When", "State", "What happened"], events.map((e) => html`<tr><td>${new Date(e.at).toLocaleTimeString("en-IN")}</td><td>${STATE[e.state]}</td><td>${e.note}</td></tr>`), "")}</section>`); $("#events").scrollIntoView(); },
};
const run = async (b, job) => { if (b) b.disabled = true; try { await job(); } catch (e) { toast(e.message); } finally { if (b?.isConnected) b.disabled = false; } };
document.addEventListener("submit", (e) => { e.preventDefault(); const f = e.target; void run(f.querySelector("button"), () => FORMS[f.dataset.form](Object.fromEntries(new FormData(f)), f.dataset.id)); });
document.addEventListener("click", (e) => { const b = e.target.closest("[data-do]"); if (b) void run(b, () => DO[b.dataset.do](b.dataset.id)); });
document.addEventListener("click", (e) => { if (e.target.closest("header a[aria-current]")) void show(); });
addEventListener("hashchange", show);
void enter();
