import type { FastifyInstance, FastifyRequest } from "fastify";
import * as oauth from "oauth4webapi";
import { z } from "zod";
import { env } from "../../config/app";

// A member cookie identifies a single browser session, even on a shared invite.
// Never write user tokens, X profiles or timeline data to shared Pulse storage.
const as: oauth.AuthorizationServer = {
  issuer: "https://x.com",
  authorization_endpoint: "https://x.com/i/oauth2/authorize",
  token_endpoint: "https://api.x.com/2/oauth2/token",
  revocation_endpoint: "https://api.x.com/2/oauth2/revoke",
};
const app = new URL(env.APP_URL);
if (app.hostname === "localhost") app.hostname = "127.0.0.1";
const redirectUri = app.origin + "/api/v1/x/callback";
const client = { client_id: process.env.X_CLIENT_ID?.trim() || "" };
const secret = process.env.X_CLIENT_SECRET?.trim();
const enabled = Boolean(
  client.client_id &&
  secret &&
  (app.protocol === "https:" || app.hostname === "127.0.0.1"),
);
const auth = () => oauth.ClientSecretBasic(secret!);
const options = () => ({ signal: AbortSignal.timeout(10000) });
const profile = z.object({
  id: z.string().regex(/^\d+$/),
  username: z.string().regex(/^\w{1,15}$/),
  name: z.string().optional(),
  profile_image_url: z.string().optional(),
});
const statuses = z.object({
  data: z
    .array(
      z.object({
        id: z.string().regex(/^\d+$/),
        author_id: z.string(),
        created_at: z.string(),
        text: z.string(),
        note_tweet: z.object({ text: z.string() }).optional(),
      }),
    )
    .optional(),
  includes: z.object({ users: z.array(profile).optional() }).optional(),
  meta: z.object({ result_count: z.number() }),
});
type Post = {
  id: string;
  handle: string;
  name: string;
  avatar?: string;
  time: number;
  text: string;
};
type Connection = {
  member: string;
  token: string;
  expires: number;
  id: string;
  username: string;
  posts: Post[];
  updated: number;
  next: number;
  loading?: Promise<void>;
  error?: string;
};
type Pending = {
  member: string;
  verifier: string;
  state: string;
  expires: number;
  used: boolean;
};
const sessions = new Map<string, Connection>();
const pending = new Map<string, Pending>();
async function revoke(token: string) {
  try {
    const response = await oauth.revocationRequest(as, client, auth(), token, {
      ...options(),
      additionalParameters: { token_type_hint: "access_token" },
    });
    await oauth.processRevocationResponse(response);
    return true;
  } catch {
    return false;
  }
}
export function unlinkSession(key: string) {
  pending.delete(key);
  const old = sessions.get(key);
  sessions.delete(key);
  return old ? revoke(old.token) : Promise.resolve(true);
}
export function unlinkInvite(member: string) {
  for (const [key, item] of [...sessions, ...pending])
    if (item.member === member) void unlinkSession(key);
}
function getConnection(key: string) {
  const item = sessions.get(key);
  if (item && item.expires <= Date.now()) {
    sessions.delete(key);
    return;
  }
  return item;
}
async function readX(token: string, path: string) {
  return oauth.protectedResourceRequest(
    token,
    "GET",
    new URL("https://api.x.com/2/" + path),
    undefined,
    undefined,
    options(),
  );
}
class ProviderError extends Error {
  constructor(public status: number) {
    super("X request failed");
  }
}
async function loadTimeline(link: Connection) {
  const params = new URLSearchParams({
    max_results: "40",
    expansions: "author_id",
    "tweet.fields": "created_at,author_id,note_tweet",
    "user.fields": "username,name,profile_image_url",
  });
  if (link.posts[0]) params.set("since_id", link.posts[0].id);
  const response = await readX(
    link.token,
    "users/" + link.id + "/timelines/reverse_chronological?" + params,
  );
  if (!response.ok) throw new ProviderError(response.status);
  const result = statuses.parse(await response.json());
  const users = new Map(result.includes?.users?.map((u) => [u.id, u]));
  const incoming: Post[] = [];
  for (const p of result.data || []) {
    const user = users.get(p.author_id);
    if (!user || !Number.isFinite(Date.parse(p.created_at))) continue;
    incoming.push({
      id: p.id,
      handle: user.username,
      name: user.name || user.username,
      avatar: user.profile_image_url?.startsWith("https://pbs.twimg.com/")
        ? user.profile_image_url
        : undefined,
      text: p.note_tweet?.text || p.text,
      time: Date.parse(p.created_at),
    });
  }
  link.posts = [
    ...new Map([...incoming, ...link.posts].map((p) => [p.id, p])).values(),
  ]
    .sort((a, b) => b.time - a.time)
    .slice(0, 100);
  link.error = undefined;
  link.updated = Date.now();
  link.next = link.updated + 60000;
}
export function xRoutes(
  server: FastifyInstance,
  sessionKey: (r: FastifyRequest) => string,
) {
  const cleanup = setInterval(() => {
    for (const [key, item] of pending)
      if (item.expires < Date.now()) pending.delete(key);
    for (const key of sessions.keys()) getConnection(key);
  }, 60000);
  cleanup.unref();
  server.addHook("onClose", async () => {
    clearInterval(cleanup);
    pending.clear();
    sessions.clear();
  });
  server.get("/api/v1/x/status", async (req) => {
    const account = getConnection(sessionKey(req));
    return { enabled, origin: app.origin, username: account?.username || null };
  });
  server.post("/api/v1/x/connect", async (req, res) => {
    if (!enabled)
      return res.code(503).send({ error: "X sign-in is not configured." });
    if (req.headers.origin !== app.origin)
      return res
        .code(400)
        .send({ error: "Open Premium on the configured X callback origin." });
    const key = sessionKey(req);
    if (getConnection(key))
      return res
        .code(409)
        .send({ error: "Disconnect your current X account first." });
    const verifier = oauth.generateRandomCodeVerifier(),
      state = oauth.generateRandomState();
    const url = new URL(as.authorization_endpoint!);
    url.search = new URLSearchParams({
      response_type: "code",
      client_id: client.client_id,
      redirect_uri: redirectUri,
      scope: "tweet.read users.read",
      state,
      code_challenge: await oauth.calculatePKCECodeChallenge(verifier),
      code_challenge_method: "S256",
    })
      .toString()
      .replaceAll("+", "%20");
    pending.set(key, {
      member: req.member!.id,
      verifier,
      state,
      expires: Date.now() + 600000,
      used: false,
    });
    return { url: url.href };
  });
  server.get("/api/v1/x/callback", async (req, res) => {
    res.header("Referrer-Policy", "no-referrer");
    const back = (status: string) =>
      res.redirect("/premium?view=following&x=" + status, 303);
    const key = sessionKey(req),
      attempt = pending.get(key);
    const params = new URL(req.url, app.origin).searchParams;
    if (
      !attempt ||
      attempt.used ||
      attempt.expires < Date.now() ||
      attempt.member !== req.member!.id ||
      params.get("state") !== attempt.state
    )
      return back("expired");
    attempt.used = true;
    let issued: string | undefined;
    try {
      if (params.has("error")) return back("cancelled");
      const checked = oauth.validateAuthResponse(
        as,
        client,
        params,
        attempt.state,
      );
      const response = await oauth.authorizationCodeGrantRequest(
        as,
        client,
        auth(),
        checked,
        redirectUri,
        attempt.verifier,
        options(),
      );
      const grant = await oauth.processAuthorizationCodeResponse(
        as,
        client,
        response,
      );
      issued = grant.access_token;
      const me = await readX(issued, "users/me");
      if (!me.ok) throw new ProviderError(me.status);
      const { id, username } = profile.parse((await me.json()).data);
      if (pending.get(key) !== attempt || attempt.expires < Date.now())
        return back("expired");
      sessions.set(key, {
        member: attempt.member,
        token: issued,
        id,
        username,
        expires: Date.now() + Math.min(7200, grant.expires_in ?? 7200) * 1000,
        posts: [],
        updated: 0,
        next: 0,
      });
      issued = undefined;
      return back("connected");
    } catch {
      return back("failed");
    } finally {
      if (pending.get(key) === attempt) pending.delete(key);
      if (issued) void revoke(issued);
    }
  });
  server.post("/api/v1/x/disconnect", async (req) => ({
    revoked: await unlinkSession(sessionKey(req)),
  }));
  server.get("/api/v1/x/following", async (req, res) => {
    const key = sessionKey(req),
      link = getConnection(key);
    const expired = () =>
      res.code(409).send({ error: "Reconnect X to refresh your timeline." });
    if (!link || link.member !== req.member!.id) return expired();
    if (link.next <= Date.now()) {
      link.loading ??= loadTimeline(link).finally(() => {
        link.loading = undefined;
      });
      try {
        await link.loading;
      } catch (e) {
        const code =
          e instanceof ProviderError
            ? e.status
            : (e as { response?: Response })?.response?.status;
        if (code === 401) {
          if (sessions.get(key) === link) sessions.delete(key);
          return expired();
        }
        link.next = Date.now() + (code === 429 ? 90000 : 30000);
        link.error =
          code === 429
            ? "X is rate limiting updates. Try again shortly."
            : code === 402 || code === 403
              ? "X has not granted timeline access to this app."
              : "X couldn’t refresh your timeline. Try again shortly.";
      }
    }
    if (getConnection(key) !== link) return expired();
    return {
      username: link.username,
      posts: link.posts,
      updated: link.updated,
      error: link.error,
    };
  });
}
