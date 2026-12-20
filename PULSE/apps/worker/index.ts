import { env, on } from "../../config/app";
import { sol } from "../../config/chains";
import { x } from "../../providers/x";
import { discord } from "../../providers/discord";
import { market, profiles } from "../../providers/dexscreener";
import { list, put, status, trim } from "../../packages/database";
import { observe } from "./ingest";
import { setTimeout as wait } from "node:timers/promises";
import { valid } from "../../packages/token-analysis";
const beat = () => put("meta", "heartbeat", Date.now());
await beat();
setInterval(beat, 10000);
for (const [id, p] of [
  ["Discord", discord],
  ["X", x],
] as const)
  p.start().catch(() => status(id, "Offline"));
async function refresh() {
  if (!on("MARKET_DATA")) return status("DEX Screener", "Disabled");
  const highlights = new Set(["solana:" + sol]);
  const keys = new Set([
    "solana:" + sol,
    ...(await list("watch")).map((w) => w.id),
  ]);
  for (const m of await list("invites")) {
    if (m.revoked) continue;
    for (const w of await list("watch:" + m.id)) keys.add(w.id);
    await trim("events:" + m.id, Date.now() - 120000);
  }
  if (on("TOKEN_DISCOVERY")) {
    for (const v of await profiles().catch(() => [])) {
      keys.add(v.chainId + ":" + v.tokenAddress);
      highlights.add(v.chainId + ":" + v.tokenAddress);
    }
    for (const p of await list("feed", 100))
      for (const id of p.tokens) keys.add(id);
  }
  const published = [];
  for (const key of [...keys].slice(0, 80)) {
    const [chain, address] = key.split(":");
    if (!valid(address, chain)) continue;
    try {
      const t = (await market.lookup(chain, address)).find(
        (t) =>
          t.id === key || (chain !== "solana" && t.id === key.toLowerCase()),
      );
      if (t) {
        if (highlights.has(key)) published.push(t);
        await observe(t);
        await trim("samples:" + t.id, Date.now() - 604800000);
      }
    } catch {
      continue;
    }
    await wait(250);
  }
  if (published.length) await put("meta", "highlights", published);
}
while (true) {
  await refresh().catch(() => console.error("Market refresh failed"));
  await trim("search", Date.now() - 3600000);
  await trim("events", Date.now() - 120000);
  await trim("feed", Date.now() - 604800000);
  await trim("tokens", Date.now() - 86400000);
  await wait(env.MARKET_SECONDS * 1000);
}
