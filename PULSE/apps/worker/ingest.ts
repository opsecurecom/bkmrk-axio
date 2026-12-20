import { put, list, get, emit, drop } from "../../packages/database";
import type { Post, Token } from "../../packages/types";
import { score } from "../../packages/scoring";
import { resolver, detect } from "../../packages/token-analysis";
import { evaluate } from "../../packages/notifications";
import { on } from "../../config/app";
export async function observe(t: Token) {
  const prev = await get<Token>("tokens", t.id);
  if (prev && prev.time >= t.time) return;
  await put("tokens", t.id, t);
  const posts = (await list<Post>("feed", 5000)).filter((p) =>
    p.tokens.includes(t.id),
  );
  const rank = score(t, posts);
  await put(
    "samples:" + t.id,
    String(t.time),
    { time: t.time, price: t.price, liquidity: t.liquidity, score: rank.score },
    t.time,
  );
  await emit("token.updated", t.id);
  if (rank.mentions) await emit("token.trending", t.id);
  await evaluate(undefined, t, prev);
}
export async function remove(id: string) {
  await drop("feed", id);
  await emit("social.post.deleted", id);
}
export async function ingest(post: Post) {
  const old = await get<Post>("feed", post.id);
  if (
    old &&
    old.text === post.text &&
    old.url === post.url &&
    JSON.stringify(old.media) === JSON.stringify(post.media)
  )
    return;
  const observed = Date.now(),
    tokens = on("TOKEN_DISCOVERY") ? await resolver.resolve(post.text) : [];
  const item = {
    ...post,
    ...detect(post.text),
    observed,
    tokens: tokens.map((t) => t.id),
  };
  await put("feed", item.id, item, item.time);
  await emit(old ? "social.post.updated" : "social.post.created", post.id);
  const account =
    post.source === "X" ? await get("kols", post.handle.toLowerCase()) : null;
  if (!account?.muted)
    await evaluate(item, undefined, undefined, account?.sound);
  for (const token of tokens) {
    await observe({ ...token, time: Date.now() });
    await emit("token.detected", token.id);
    if (account) await emit("kol.mentioned", account.id);
    if (!account?.muted) await evaluate(item, token, undefined, account?.sound);
  }
}
