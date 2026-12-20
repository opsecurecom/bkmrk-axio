import { member, membership, record, scope, startOwner } from "./access";
import Fastify from "fastify";
import swagger from "@fastify/swagger";
import limit from "@fastify/rate-limit";
import { createHmac, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import { z } from "zod";
import { env, on } from "../../config/app";
import { explorers } from "../../config/chains";
import { init, get, put, list, drop, emit } from "../../packages/database";
import {
  rule,
  prefs,
  account,
  type Token,
  type Post,
  type Account,
} from "../../packages/types";
import { market, candles } from "../../providers/dexscreener";
import { rpc } from "../../providers/solana";
import { score } from "../../packages/scoring";
import { analytics } from "../../packages/social-analysis";
import { valid } from "../../packages/token-analysis";
await init();
const server = Fastify({
  ajv: { customOptions: { useDefaults: false, removeAdditional: false } },
  // Never log a callback's authorization code, state, headers or query string.
  logger: {
    serializers: {
      req: (req) => ({ method: req.method, path: req.url?.split("?")[0] }),
    },
  },
  bodyLimit: 131072,
});
await server.register(limit, { max: 180, timeWindow: 60000 });
await server.register(swagger, {
  openapi: { info: { title: "PULSE", version: "1.0.0" } },
});
const sign = (v: string) =>
  createHmac("sha256", env.SESSION_SECRET || "local")
    .update(v)
    .digest("hex");
const equal = (a: string, b: string) =>
  timingSafeEqual(Buffer.from(sign(a)), Buffer.from(sign(b)));
const fail = (code: number, message: string): never => {
  throw Object.assign(Error(message), { statusCode: code });
};
server.setErrorHandler((e: any, req, res) => {
  const code = e instanceof z.ZodError ? 400 : e.statusCode || 502;
  res.code(code).send({
    error:
      code === 400
        ? "Invalid request"
        : code >= 500
          ? "Provider unavailable"
          : e.message,
    status: code,
  });
});
const prefix = "/api/v1/";
const site = new URL(env.APP_URL);
const allowedOrigins = new Set([site.origin, process.env.TRACKER_URL]);
if (["localhost", "127.0.0.1"].includes(site.hostname)) {
  const alias = new URL(site);
  alias.hostname = site.hostname === "localhost" ? "127.0.0.1" : "localhost";
  allowedOrigins.add(alias.origin);
}
server.addHook("onRequest", async (req, res) => {
  res.header("Cache-Control", "private, no-store");
  if (req.headers.origin && !allowedOrigins.has(req.headers.origin))
    fail(403, "Invalid origin");
  if (req.method !== "GET" && req.headers["x-pulse"] !== "1")
    fail(403, "Missing X-Pulse");
  if (!env.PULSE_PASSWORD && !["localhost", "127.0.0.1"].includes(req.hostname))
    fail(403, "Local access only");
  if (req.routeOptions.url === "/cfg") return;
  const path = req.routeOptions.url?.slice(prefix.length) || "";
  if (
    [
      "health",
      "public",
      "public/chart",
      "public/markets",
      "join",
      "session",
      "activity",
      "membership",
    ].includes(path)
  )
    return;
  req.member = await member(req);
  if (path.startsWith("x/")) {
    if (req.member) return;
    if (path === "x/callback")
      return res
        .header("Referrer-Policy", "no-referrer")
        .redirect("/premium?view=following&x=expired", 303);
    fail(401, "Premium sign-in required");
  }
  if (req.member) {
    if (
      [
        "settings",
        "alerts",
        "alerts/:id",
        "alerts/history",
        "watchlists",
        "events",
        "leave",
      ].includes(path)
    )
      return;
    if (
      req.method === "GET" &&
      [
        "feed",
        "feed/search",
        "kols",
        "tokens",
        "tokens/search",
        "tokens/:chain/:address",
        "tokens/:chain/:address/chart",
        "tokens/:chain/:address/mentions",
        "discover",
        "trending",
      ].includes(path)
    )
      return;
    fail(403, "Owner only");
  }
  if (!env.PULSE_PASSWORD) fail(401, "Invite required");
  const [expires, mac] =
    req.headers.cookie?.match(/(?:^|; )pulse=([\d.\w]+)/)?.[1]?.split(".") ||
    [];
  if (!(Number(expires) > Date.now() && mac && equal(mac, sign(expires))))
    fail(401, "Sign in required");
});
const publicConfig = new URL("../../config/cfg.json", import.meta.url);
server.get("/cfg", async (_, res) => {
  try {
    const raw = await readFile(publicConfig, "utf8");
    JSON.parse(raw);
    return res.type("application/json; charset=utf-8").send(raw);
  } catch {
    return res.code(500).send({ error: "Public configuration unavailable" });
  }
});
membership(server);
server.post(
  prefix + "session",
  { config: { rateLimit: { max: 6, timeWindow: 60000 } } },
  async (req, res) => {
    const pass = z.object({ password: z.string() }).parse(req.body).password;
    if (!env.PULSE_PASSWORD || !equal(pass, env.PULSE_PASSWORD))
      fail(401, "Invalid password");
    const exp = String(Date.now() + 86400000);
    res.header(
      "Set-Cookie",
      "pulse=" +
        exp +
        "." +
        sign(exp) +
        "; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400" +
        (env.APP_URL.startsWith("https:") ? "; Secure" : ""),
    );
    return { ok: true };
  },
);
const page = (rows: any[], q: any) => {
  const { offset, limit } = z
    .object({
      offset: z.coerce.number().int().nonnegative().default(0),
      limit: z.coerce.number().int().min(1).max(1000).default(200),
    })
    .parse(q);
  return rows.slice(offset, offset + limit);
};
async function feed(guest = false) {
  const grant = await get("meta", "grant");
  return (await list<Post>("feed", 5000)).filter(
    (p) =>
      p.source === "X" ||
      (!guest &&
        on("DISCORD_TRACKER") &&
        process.env.DISCORD_BOT_TOKEN &&
        grant &&
        grant.user === process.env.DISCORD_USER_ID &&
        process.env.DISCORD_CHANNEL_IDS?.split(",").some(
          (v) => v.trim() === p.channel,
        ) &&
        Date.now() - grant.time < 50000 &&
        grant.ids.includes(p.channel)),
  );
}
async function statuses() {
  const heartbeat = await get("meta", "heartbeat"),
    online = heartbeat && Date.now() - heartbeat < 30000;
  return [
    { id: "Worker", state: online ? "Connected" : "Offline", time: heartbeat },
    ...(await list("status")).map((p) =>
      !online && ["Discord", "X"].includes(p.id)
        ? { ...p, state: "Offline" }
        : p,
    ),
  ];
}
function route(
  method: "GET" | "POST" | "DELETE" | "PATCH",
  path: string,
  fn: (req: any) => any,
  schema?: z.ZodType,
) {
  const names = path.match(/:\w+/g) || [];
  server.route({
    method,
    url: prefix + path,
    schema: {
      ...(schema
        ? { body: z.toJSONSchema(schema, { io: "input", target: "draft-7" }) }
        : {}),
      ...(names.length
        ? {
            params: {
              type: "object",
              properties: Object.fromEntries(
                names.map((v) => [v.slice(1), { type: "string" }]),
              ),
              required: names.map((v) => v.slice(1)),
            },
          }
        : {}),
    },
    handler: async (req) => fn(req),
  });
}
const read = (path: string, f: (req: any) => any) => route("GET", path, f);
read("openapi.json", () => server.swagger());
read("health", () => ({ ok: true }));
for (const path of ["status", "providers/status"]) read(path, statuses);
for (const path of ["feed", "feed/search"])
  read(path, async ({ query: q, member }) =>
    page(
      (await feed(!!member)).filter((p) =>
        [p.handle, p.name, p.text, p.room, ...p.tokens]
          .join(" ")
          .toLowerCase()
          .includes(String(q.q || "").toLowerCase()),
      ),
      q,
    ),
  );
read("kols", async ({ query: q, member }) =>
  page(
    await Promise.all(
      (await list<Account>("kols"))
        .filter((k) => !member || k.active)
        .map(async (k) => ({
          ...(member
            ? { id: k.id, handle: k.handle, category: k.category }
            : k),
          profile: await get("profiles", k.id),
        })),
    ),
    q,
  ),
);
read("kols/:id/analytics", async ({ params }) => {
  if (!on("KOL_ANALYTICS")) fail(404, "Disabled");
  const posts = (await feed()).filter(
    (p) => p.source === "X" && p.handle.toLowerCase() === params.id,
  );
  const samples: Record<string, any[]> = {};
  for (const id of new Set(posts.flatMap((p) => p.tokens)))
    samples[id] = await list("samples:" + id, 12000);
  return analytics(posts, samples);
});
for (const [path, schema] of [
  ["kols", account],
  ["alerts", rule],
] as const) {
  if (path === "alerts")
    read(path, async (req) => page(await list(scope(req, path)), req.query));
  route(
    "POST",
    path,
    async (req) => {
      const { body } = req;
      const bucket = scope(req, path);
      const item = schema.parse(body),
        id = "handle" in item ? item.handle.toLowerCase() : crypto.randomUUID();
      if (await get(bucket, id)) fail(409, "Already added");
      await put(bucket, id, { ...item, id });
      if (req.member) await record(req, "Alert created");
      else await emit("config.changed", id);
      return { ...item, id };
    },
    schema,
  );
  route(
    "PATCH",
    path + "/:id",
    async (req) => {
      const {
        body,
        params: { id },
      } = req;
      const bucket = scope(req, path);
      const old = await get(bucket, id);
      if (!old) fail(404, "Missing item");
      const item = schema.parse({ ...old, ...body });
      if ("handle" in item && item.handle.toLowerCase() !== id)
        fail(400, "Handle mismatch");
      await put(bucket, id, { ...item, id });
      if (req.member) await record(req, "Alert changed");
      else await emit("config.changed", id);
      return { ...item, id };
    },
    schema.partial(),
  );
  route("DELETE", path + "/:id", async (req) => {
    const id = req.params.id;
    await drop(scope(req, path), id);
    if (req.member) await record(req, "Alert removed");
    else await emit("config.changed", id);
    return { ok: true };
  });
}
read("alerts/history", async (req) =>
  page(await list(scope(req, "history")), req.query),
);
const preferences = (req: any) =>
  req.member ? get("prefs", req.member.id) : get("meta", "prefs");
read("settings", async (req) => (await preferences(req)) || {});
route(
  "PATCH",
  "settings",
  async (req) => {
    const old = (await preferences(req)) || {},
      data = prefs.parse(req.body);
    if (req.member && data.saved) {
      const before: string[] = old.saved || [],
        after = data.saved;
      const allowed = new Map((await feed(true)).map((p) => [p.id, p]));
      for (const id of after)
        if (!before.includes(id) && !allowed.has(id)) fail(400, "Unknown post");
      for (const id of new Set([...before, ...after]))
        if (before.includes(id) !== after.includes(id))
          await record(
            req,
            after.includes(id) ? "Post saved" : "Post removed",
            allowed.get(id)?.url || id,
          );
    }
    return req.member
      ? put("prefs", req.member.id, { ...old, ...data })
      : put("meta", "prefs", { ...old, ...data });
  },
  prefs,
);
read("watchlists", (req) => list(scope(req, "watch")));
const watch = z.object({ id: z.string(), saved: z.boolean() });
route(
  "POST",
  "watchlists",
  async (req) => {
    const { id, saved } = watch.parse(req.body);
    const bucket = scope(req, "watch");
    const exists = !!(await get(bucket, id));
    if (exists === saved) return { id, saved };
    if (req.member && saved && (await list(bucket)).length >= 40)
      fail(400, "Watchlist full");
    if (saved) {
      if (!(await get("tokens", id))) {
        const match = await get("search", id);
        if (!match) fail(404, "Unknown token");
        await put("tokens", id, match);
      }
      await put(bucket, id, { id });
    } else await drop(bucket, id);
    if (req.member)
      await record(req, saved ? "Token saved" : "Token removed", id);
    else await emit("config.changed", id);
    return { id, saved };
  },
  watch,
);
read("public/markets", async () => (await get("meta", "highlights")) || []);
const solId = "solana:So11111111111111111111111111111111111111112";
read("public", async () => ({
  token: await get("tokens", solId),
  states: await statuses(),
  bookmarklet: on("BOOKMARKLET"),
}));
read("public/chart", async () => {
  const t = await get("tokens", solId);
  return t ? candles(t) : [];
});
async function enrich(rows: Token[], q: any, guest = false) {
  const minutes = z.coerce
    .number()
    .int()
    .min(1)
    .max(1440)
    .default(15)
    .parse(q.minutes);
  const posts = await feed(guest);
  return Promise.all(
    rows.map(async (t) => ({
      ...t,
      ...score(
        t,
        posts.filter((p) => p.tokens.includes(t.id)),
        minutes,
      ),
      spark: (await list("samples:" + t.id, 30)).reverse().map((s) => s.price),
    })),
  );
}
async function rankedRows(path: string, req: any) {
  if (req.member) {
    const ids = new Set((await list(scope(req, "watch"))).map((w) => w.id));
    for (const t of (await get("meta", "highlights")) || []) ids.add(t.id);
    for (const p of await feed(true)) for (const id of p.tokens) ids.add(id);
    return (
      await Promise.all(
        [...ids].slice(0, 200).map((id) => get<Token>("tokens", id)),
      )
    ).filter((t): t is Token => !!t);
  }
  const tokens = await list<Token>("tokens", 500);
  if (path === "tokens") return tokens;
  const ids = new Set((await list("watch")).map((w) => w.id));
  for (const p of await feed()) for (const id of p.tokens) ids.add(id);
  const rows = await Promise.all(
    tokens.map(async (t) =>
      ids.has(t.id) || (await list("samples:" + t.id, 1)).length
        ? t
        : undefined,
    ),
  );
  return rows.filter((t): t is Token => !!t);
}
for (const path of ["tokens", "discover", "trending"])
  read(path, async (req) => {
    const q = req.query;
    if (path !== "tokens" && !on("TOKEN_DISCOVERY")) fail(404, "Disabled");
    return page(
      (await enrich(await rankedRows(path, req), q, !!req.member)).sort(
        (a, b) => b.score - a.score,
      ),
      q,
    );
  });
read("tokens/search", async ({ query: q, member }) => {
  const term = z.string().trim().min(1).max(120).parse(q.q);
  let rows = await market.search(term);
  if (!rows.length && valid(term))
    rows = (
      await Promise.all(
        (term.startsWith("0x") ? ["ethereum", "base", "bsc"] : ["solana"]).map(
          (c) => market.lookup(c, term),
        ),
      )
    ).flat();
  for (const t of rows) await put("search", t.id, t);
  return enrich(rows, q, !!member);
});
async function token({ chain, address }: any) {
  if (!Object.hasOwn(explorers, chain) || !valid(address, chain))
    fail(400, "Invalid address");
  const id =
    chain + ":" + (chain === "solana" ? address : address.toLowerCase());
  const stored =
    (await get<Token>("tokens", id)) || (await get<Token>("search", id));
  if (stored && Date.now() - stored.time < 60000) return stored;
  const fresh = (await market.lookup(chain, address).catch(() => [])).find(
    (t) => t.id === id || t.pair === address,
  );
  return fresh || stored || fail(404, "Token unavailable");
}
read("tokens/:chain/:address", async ({ params, member }) => {
  const t = await token(params);
  await put("search", t.id, t);
  return {
    ...(await enrich([t], {}, !!member))[0],
    samples: (await list("samples:" + t.id, 1440)).reverse(),
    risk: await rpc.inspect(t).catch(() => ({})),
  };
});
read("tokens/:chain/:address/mentions", async ({ params, query, member }) => {
  const t = await token(params);
  return page(
    (await feed(!!member)).filter((p) => p.tokens.includes(t.id)),
    query,
  );
});
read("tokens/:chain/:address/chart", async ({ params }) =>
  candles(await token(params)),
);
server.get(prefix + "events", async (req, res) => {
  res.hijack();
  res.raw.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    "X-Accel-Buffering": "no",
  });
  res.raw.write(": pulse\n\n");
  let since = Date.now(),
    seen = new Set<string>();
  const timer = setInterval(async () => {
    try {
      if (req.member && !(await member(req))) {
        res.raw.write('data: {"type":"revoked"}\n\n');
        res.raw.end();
        return;
      }
      const rows = (await list(scope(req, "events"), 300))
        .filter((e) => e.time >= since && !seen.has(e.key))
        .reverse();
      for (const e of rows) {
        res.raw.write("data: " + JSON.stringify(e) + "\n\n");
        since = Math.max(since, e.time);
        seen.add(e.key);
      }
      if (req.member && Date.now() - since > 12000) {
        since = Date.now();
        res.raw.write('data: {"type":"refresh"}\n\n');
      }
      if (!rows.length) res.raw.write(": heartbeat\n\n");
    } catch {
      res.raw.end();
    }
  }, 2000);
  const end = setTimeout(() => res.raw.end(), 300000);
  res.raw.on("close", () => {
    clearInterval(timer);
    clearTimeout(end);
  });
});
await server.listen({
  host: process.env.API_HOST || "127.0.0.1",
  port: env.PORT_API,
});

if (process.env.DISABLE_OWNER !== "true") await startOwner();
