import { connectionDetails } from "./connection";
import { telegramRoutes, send, explain, eventMessage } from "./telegram";
import Fastify, { type FastifyInstance, type FastifyRequest } from "fastify";
import limit from "@fastify/rate-limit";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import {
  createHash,
  randomBytes,
  timingSafeEqual,
  createCipheriv,
  createDecipheriv,
} from "node:crypto";
import { z } from "zod";
import { get, put, list, drop, trim } from "../../packages/database";
import { env } from "../../config/app";
import { unlinkSession, unlinkInvite, xRoutes } from "./x-following";

const hash = (v: string) => createHash("sha256").update(v).digest("hex");
const random = () => randomBytes(24).toString("base64url");
const path = ".pulse-owner.txt";
function ownerKey() {
  if (process.env.PULSE_ADMIN_KEY)
    return z.string().min(32).parse(process.env.PULSE_ADMIN_KEY);
  if (process.env.NODE_ENV === "production")
    throw Error("Set PULSE_ADMIN_KEY (32+ characters)");
  if (!existsSync(path))
    writeFileSync(path, random() + "\n", { flag: "wx", mode: 0o600 });
  return z.string().min(32).parse(readFileSync(path, "utf8").trim());
}
const secret = ownerKey();
const cipherKey = Buffer.from(hash("pulse-telegram:" + secret), "hex");
function seal(value: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", cipherKey, iv);
  return Buffer.concat([
    iv,
    cipher.update(value, "utf8"),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
}
function unseal(value: string) {
  const bytes = Buffer.from(value, "base64"),
    dec = createDecipheriv("aes-256-gcm", cipherKey, bytes.subarray(0, 12));
  dec.setAuthTag(bytes.subarray(-16));
  return Buffer.concat([
    dec.update(bytes.subarray(12, -16)),
    dec.final(),
  ]).toString();
}
export type Member = {
  id: string;
  label: string;
  created: number;
  revoked?: number;
};
declare module "fastify" {
  interface FastifyRequest {
    member?: Member;
  }
}
export const scope = (req: FastifyRequest, bucket: string) =>
  req.member ? bucket + ":" + req.member.id : bucket;
function reference(id: string) {
  return (
    "PLS-" +
    id
      .slice(0, 8)
      .toUpperCase()
      .replace(/(.{4})(.{4})/, "$1-$2")
  );
}
const watchers = new Set<() => void>();
function changed() {
  for (const notify of watchers) notify();
}
const maxAge = 7 * 86400000;
const retention = 30 * 86400000;
const actions = [
  "Invite used",
  "Premium opened",
  "Bookmark added",
  "Bookmark launched",
  "Bookmark drag started",
  "Bookmark URL copied",
  "Token saved",
  "Token removed",
  "Post saved",
  "Post removed",
  "Alert created",
  "Alert changed",
  "Alert removed",
  "Signed out",
  "Signed in",
] as const;
let sent: number[] = [];
export async function record(
  req: FastifyRequest,
  action: (typeof actions)[number],
  detail = "",
) {
  const time = Date.now(),
    id = crypto.randomUUID(),
    label = req.member
      ? (await get("aliases", req.member.id)) || req.member.label
      : "Visitor";
  const telegram = await get("owner", "telegram");
  const entry = {
    id,
    time,
    action,
    label,
    detail,
    member: req.member?.id,
    delivery: telegram ? "Pending" : "Off",
    reason: "",
  };
  if (
    req.member &&
    [
      "Invite used",
      "Premium opened",
      "Bookmark launched",
      "Bookmark added",
    ].includes(action)
  ) {
    const milestone = req.member.id + ":" + action;
    if (!(await get("milestones", milestone)))
      await put("milestones", milestone, time);
  }
  await put("activity", id, entry, time);
  await trim("activity", time - retention);
  changed();
  if (!telegram) return;
  sent = sent.filter((t) => time - t < 60000);
  if (sent.length >= 15) {
    await put("activity", id, { ...entry, delivery: "Throttled" }, time);
    changed();
    return;
  }
  sent.push(time);
  void (async () => {
    try {
      await send(
        unseal(telegram.token),
        telegram.chat,
        eventMessage(entry, req.member ? reference(req.member.id) : undefined),
        req.member ? reference(req.member.id) : undefined,
      );
      entry.delivery = "Sent";
    } catch (e) {
      entry.delivery = "Failed";
      entry.reason = explain(e);
    }
    await put("activity", id, entry, time);
    changed();
  })().catch(() => console.warn("Could not save notification status"));
}
const sid = (req: FastifyRequest) =>
  hash(
    req.headers.cookie?.match(/(?:^|; )pulse_member=([\w-]+)(?:;|$)/)?.[1] ||
      "",
  );
export async function member(req: FastifyRequest): Promise<Member | undefined> {
  const session = await get("sessions", sid(req));
  if (!session || session.until <= Date.now()) return;
  const invite = await get<Member>("invites", session.id);
  if (invite && !invite.revoked) return invite;
}
const prefix = "/api/v1/";
const restricted = { config: { rateLimit: { max: 10, timeWindow: 60000 } } };
export function membership(server: FastifyInstance) {
  xRoutes(server, sid);
  const cookie =
    "; HttpOnly; SameSite=Lax; Path=/api/v1" +
    (env.APP_URL.startsWith("https:") ? "; Secure" : "");
  server.post(prefix + "join", restricted, async (req, res) => {
    const { code, share } = z
      .object({
        share: z.boolean().default(false),
        code: z.string().trim().min(1).max(128),
      })
      .parse(req.body);
    const id = await get("codes", hash(code));
    const invite = id && (await get<Member>("invites", id));
    if (!invite || invite.revoked)
      return res
        .code(401)
        .send({ error: "This invitation is invalid or revoked." });
    if (req.headers.cookie) void unlinkSession(sid(req));
    const key = random();
    await trim("sessions", Date.now() - retention);
    await put("sessions", hash(key), { id, until: Date.now() + retention });
    res.header(
      "Set-Cookie",
      "pulse_member=" + key + cookie + "; Max-Age=2592000",
    );
    req.member = invite;
    if (share) {
      const at = Date.now();
      await put("connections", id, { ...connectionDetails(req), at }, at);
    } else await drop("connections", id);
    await record(
      req,
      (await get("milestones", id + ":Invite used"))
        ? "Signed in"
        : "Invite used",
    );
    return { ok: true };
  });
  server.get(prefix + "membership", async (req) => ({
    active: !!(await member(req)),
  }));
  server.post(prefix + "leave", async (req, res) => {
    void unlinkSession(sid(req));
    await drop("sessions", sid(req));
    res.header("Set-Cookie", "pulse_member=" + cookie + "; Max-Age=0");
    await record(req, "Signed out");
    return { ok: true };
  });
  server.post(prefix + "activity", restricted, async (req, res) => {
    const kind = z
      .object({ kind: z.enum(["drag", "copy", "launch", "open", "added"]) })
      .parse(req.body).kind;
    req.member = await member(req);
    if (kind !== "drag" && kind !== "copy" && !req.member)
      return res.code(401).send({ error: "Invitation required" });
    await record(
      req,
      (
        {
          added: "Bookmark added",
          drag: "Bookmark drag started",
          copy: "Bookmark URL copied",
          launch: "Bookmark launched",
          open: "Premium opened",
        } as const
      )[kind],
    );
    return { ok: true };
  });
}
export async function startOwner() {
  const port = z.coerce
    .number()
    .int()
    .min(1024)
    .max(65535)
    .parse(process.env.ADMIN_PORT || 4310);
  const origin = new URL(process.env.ADMIN_URL || "http://127.0.0.1:" + port);
  const site = new URL(env.APP_URL);
  const upstream = new URL(
    process.env.ADMIN_UPSTREAM || "http://127.0.0.1:" + port,
  );
  const ownerHosts = new Set([origin.host, upstream.host]);
  const ownerOrigins = new Set([origin.origin, site.origin]);
  for (const url of [origin, site]) {
    if (
      url.protocol !== "https:" &&
      !["localhost", "127.0.0.1"].includes(url.hostname)
    )
      throw Error("Owner access requires HTTPS");
  }
  if (["localhost", "127.0.0.1"].includes(site.hostname)) {
    const alias = new URL(site);
    alias.hostname = site.hostname === "localhost" ? "127.0.0.1" : "localhost";
    ownerOrigins.add(alias.origin);
  }
  const admin = Fastify({ logger: false, bodyLimit: 4096 });
  await admin.register(limit, { max: 90, timeWindow: 60000 });
  admin.addHook("onRequest", async (req, res) => {
    res.headers({
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy":
        "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    });
    if (
      !ownerHosts.has(req.headers.host || "") ||
      (req.headers.origin && !ownerOrigins.has(req.headers.origin))
    )
      return res.code(403).send({ error: "Invalid owner origin" });
    if (
      req.method === "GET" &&
      [
        "/",
        "/panel",
        "/settings",
        "/cfg",
        "/owner.js",
        "/console.css",
        "/sans.woff2",
        "/mono.woff2",
      ].includes(req.url)
    )
      return;
    if (
      !timingSafeEqual(
        Buffer.from(hash(req.headers.authorization || "")),
        Buffer.from(hash("Bearer " + secret)),
      )
    )
      return res.code(401).send({ error: "Owner key required" });
  });
  admin.setErrorHandler((e: any, req, res) =>
    res
      .code(e.statusCode || 400)
      .send({ error: "Request failed. Check the fields and try again." }),
  );
  admin.get("/cfg", async (_, res) =>
    res.type("text/html; charset=utf-8").send(""),
  );
  for (const path of ["/", "/settings", "/panel"])
    admin.get(path, async (_, res) => {
      const html = readFileSync(
        new URL("../admin/index.html", import.meta.url),
        "utf8",
      );
      // Keep direct loopback access compatible with existing owner bookmarks.
      return res
        .type("text/html; charset=utf-8")
        .send(
          html.replaceAll("{{ownerBase}}", path === "/panel" ? "/admin" : ""),
        );
    });
  admin.get("/owner.js", async (_, res) =>
    res
      .type("text/javascript; charset=utf-8")
      .send(readFileSync(new URL("../admin/owner.js", import.meta.url))),
  );
  admin.get("/console.css", async (_, res) =>
    res
      .type("text/css; charset=utf-8")
      .send(readFileSync(new URL("../admin/console.css", import.meta.url))),
  );
  // A local installation may have its original private invite in a separate file.
  // Import it only if the stored hash already belongs to that invite.
  const legacy = ".pulse-first-invite.txt";
  if (!process.env.PULSE_ADMIN_KEY && existsSync(legacy)) {
    const value = readFileSync(legacy, "utf8").trim();
    const id = await get("codes", hash(value));
    if (
      id &&
      !(await get("inviteSecrets", id)) &&
      !(await get("invites", id))?.revoked
    )
      await put("inviteSecrets", id, seal(value));
  }
  // Preserve the first known milestones from before the per-invitation view.
  if (!(await get("meta", "milestones-v1"))) {
    for (const entry of (await list("activity", 500)).reverse()) {
      if (
        !entry.member ||
        Date.now() - entry.time >= retention ||
        ![
          "Invite used",
          "Premium opened",
          "Bookmark launched",
          "Bookmark added",
        ].includes(entry.action)
      )
        continue;
      const key = entry.member + ":" + entry.action;
      if (!(await get("milestones", key)))
        await put("milestones", key, entry.time);
    }
    await put("meta", "milestones-v1", true);
  }
  admin.post("/code", async (req, res) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.body);
    const item = await get("invites", id);
    const stored = await get("inviteSecrets", id);
    if (!item || item.revoked || !stored)
      return res
        .code(404)
        .send({ error: "Code unavailable. Create a new invitation." });
    try {
      return { code: unseal(stored) };
    } catch {
      return res.code(409).send({
        error: "This key cannot decrypt the invitation. Create a new code.",
      });
    }
  });
  for (const [name, file] of [
    ["sans", "geist-sans/Geist-Variable.woff2"],
    ["mono", "geist-mono/GeistMono-Variable.woff2"],
  ]) {
    admin.get("/" + name + ".woff2", async (_, res) =>
      res
        .type("font/woff2")
        .send(readFileSync("node_modules/geist/dist/fonts/" + file)),
    );
  }
  admin.get("/changes", async (req, res) => {
    res.hijack();
    const stream = res.raw;
    stream.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-store",
      "X-Accel-Buffering": "no",
      "X-Content-Type-Options": "nosniff",
    });
    const update = () => stream.write("data: refresh\n\n");
    const tick = setInterval(() => stream.write(": alive\n\n"), 15000);
    watchers.add(update);
    stream.once("close", () => {
      clearInterval(tick);
      watchers.delete(update);
    });
    update();
  });
  admin.post("/rename", async (req, res) => {
    const { id, label } = z
      .object({
        id: z.uuid(),
        label: z
          .string()
          .trim()
          .min(1)
          .max(48)
          .regex(/^[^\r\n]+$/),
      })
      .parse(req.body);
    const invite = await get("invites", id);
    if (!invite) return res.code(404).send({ error: "Invitation not found" });
    // Keep aliases independent from access state so a rename cannot undo revocation.
    await put("aliases", id, label);
    changed();
    return { ok: true };
  });
  await trim("connections", Date.now() - maxAge);
  const purge = setInterval(() => {
    void trim("connections", Date.now() - maxAge).catch(() =>
      console.warn("Connection cleanup failed"),
    );
  }, 3600000);
  purge.unref();
  admin.addHook("onClose", async () => {
    clearInterval(purge);
  });
  function bookmarkVersion() {
    try {
      const { version } = JSON.parse(
        readFileSync(
          new URL("../web/public/launch.json", import.meta.url),
          "utf8",
        ),
      );
      return typeof version === "string" && /^\d+\.\d+\.\d+$/.test(version)
        ? version
        : null;
    } catch {
      return null;
    }
  }
  admin.get("/overview", async () => {
    const telegram = await get("owner", "telegram");
    const invites = await list<Member>("invites");
    const names = new Map(
      await Promise.all(
        invites.map(
          async (i) => [i.id, (await get("aliases", i.id)) || i.label] as const,
        ),
      ),
    );
    const activity = (await list("activity", 500)).filter(
      (a) => Date.now() - a.time < retention,
    );
    return {
      checked: Date.now(),
      bookmarkVersion: bookmarkVersion(),
      telegram: telegram
        ? {
            username: telegram.username,
            chatEnding: String(telegram.chat).slice(-4),
            verified: telegram.verified,
          }
        : null,
      invites: await Promise.all(
        invites.map(async (i) => ({
          ...i,
          label: names.get(i.id),
          connection: await get("connections", i.id).then((c) =>
            c && Date.now() - c.at < maxAge ? c : null,
          ),
          reference: reference(i.id),
          canCopy: !i.revoked && !!(await get("inviteSecrets", i.id)),
          milestones: await Promise.all(
            [
              "Invite used",
              "Premium opened",
              "Bookmark launched",
              "Bookmark added",
            ].map(
              async (action) =>
                (await get("milestones", i.id + ":" + action)) || null,
            ),
          ),
          watch: (await list("watch:" + i.id)).map((x) => x.id),
          posts: (await get("prefs", i.id))?.saved || [],
        })),
      ),
      activity: activity.map((a) => ({
        ...a,
        label: names.get(a.member) || a.label,
      })),
      connected: !!telegram,
    };
  });
  admin.post("/invite", async (req) => {
    const label = z
      .object({ label: z.string().trim().min(1).max(48) })
      .parse(req.body).label;
    const code = "PULSE-" + random(),
      id = crypto.randomUUID();
    await put("invites", id, { id, label, created: Date.now() });
    await put("codes", hash(code), id);
    await put("inviteSecrets", id, seal(code));
    changed();
    return { code, id };
  });
  admin.post("/revoke", async (req) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.body);
    const invite = await get("invites", id);
    if (!invite) throw Error();
    await put("invites", id, { ...invite, revoked: Date.now() });
    unlinkInvite(id);
    await drop("inviteSecrets", id);
    await drop("connections", id);
    changed();
    return { ok: true };
  });
  telegramRoutes(admin, seal, unseal);
  await admin.listen({ port, host: process.env.ADMIN_BIND || "127.0.0.1" });
  return admin;
}
