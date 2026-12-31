import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { mockGoogle } from "./mockGoogle.ts";
import { SavedListSource } from "./sources/savedList.ts";

// npm run mock-google. The pretend Google as its own server, for trying requests by hand or from other programs.
const data = fileURLToPath(new URL("../data", import.meta.url)), answer = mockGoogle(data, new SavedListSource(data)), port = Number(process.env.MOCK_GOOGLE_PORT) || 4100;
createServer((req, res) => {
  let body = "";
  req.on("data", (c) => { body += c; if (body.length > 200_000) req.destroy(); }).on("end", async () => {
    const r = await answer(`http://localhost${req.url}`, { method: req.method, headers: req.headers as Record<string, string>, body }).catch((e) => { console.error(e); return new Response("{}", { status: 500 }); });
    res.writeHead(r.status, { "Content-Type": "application/json" }).end(await r.text());
  });
}).listen(port, "127.0.0.1", () => console.log(`\nPretend Google Maps is running at http://localhost:${port}. All stations are made up.\n
  POST /v1/places:searchText
  GET  /v1/places/{id}
  POST /directions/v2:computeRoutes
\nSend any text as X-Goog-Api-Key, and an X-Goog-FieldMask as Google requires.\n`));
