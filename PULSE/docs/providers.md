# Provider setup

## X

1. Create a developer project and app via [X](https://docs.x.com/). Configure read access, enable billing or access appropriate to your account, and issue an app bearer token. Use a dedicated app for filtered streaming.
2. In the server .env set X_BEARER_TOKEN, SESSION_SECRET and PULSE_PASSWORD. Start with X_MODE=poll and an explicit X_DAILY_REQUESTS. The UTC counter includes profile lookups, timeline requests, stream connections and rule calls. It does not cap streamed posts or represent a monetary limit. Configure provider-side spending limits too.
3. Restart API and worker. Use the operator session and PATCH /api/v1/kols/:id with active set to true. Activating an account may initiate paid requests. Starter accounts remain inactive until selected.
4. Poll mode caches profile IDs for a day, requests up to ten initial posts, then follows since_id and next-page cursors. It does not backfill the entire timeline. X_MODE=stream manages from: rules tagged pulse:v1. Auto attempts streaming and switches to polling for 402/403. Clean up residual tagged rules in X when retiring the service or changing modes. The worker does not delete unrelated rules. 429 responses defer calls until the reset header or fallback delay. Other transport failures back off exponentially. Edits replace the first ID in a delivered edit history. Missed events during downtime, deletions and edits that the endpoint never returns are not recovered automatically.

References include [Filtered Stream](https://docs.x.com/x-api/posts/filtered-stream/introduction) and [API documentation](https://docs.x.com/). Check the operator endpoint /api/v1/status and the X developer console for availability.

## Discord (operator only)

1. In the [Developer Portal](https://discord.com/developers/applications) create an application and bot. Enable Message Content Intent on the Bot page. Obtain any required approval before using it. Store the bot token only as DISCORD_BOT_TOKEN.
2. Generate an installation URL for the bot scope with View Channel and Read Message History. An authorized server administrator must install it. Restrict its channel overrides to intended public or private guild text channels. No administrator or message sending permission is needed.
3. Turn on Discord Developer Mode. Copy your own user ID to DISCORD_USER_ID and selected channel IDs to DISCORD_CHANNEL_IDS, comma separated. DISCORD_CLIENT_ID records the application ID for setup. It is not a personal token. This deployment belongs only to that member.
4. Restart the API and worker. Check the operator endpoint /api/v1/status and post an authorized test message. The bot uses guilds, guild messages and message content intents. Both bot and configured member must have View Channel and Read Message History. DMs and threads are excluded. Channel grants are rechecked every 30 seconds. Feed access expires after 50 seconds without refresh. Edits, deletions and bulk deletions are processed while online. Previously generated alerts, metrics and backups may outlive source messages. Use a fresh database if changing the operator.

See [Discord Gateway](https://docs.discord.com/developers/events/gateway). No personal accounts are automated.

## Market and chain data

[DEX Screener](https://docs.dexscreener.com/api/reference) supplies profiles, pairs, liquidity and token search. Recent profiles are a discovery input, not evidence of organic interest. Active boosts are marked when reported. Search and lookup prefer the most liquid returned base-token pair. GeckoTerminal supplies five-minute OHLCV when it supports the pool. Some providers omit fields. A symbol search shows candidates only. A 32-byte Base58 mint or 20-byte EVM address must match one returned token or pair to count in social scoring. A DEX link can supply a chain hint. Other supported links are scanned for literal addresses.

Set SOLANA_RPC_URL or HELIUS_API_KEY for parsed mint authority, freeze authority, supply and largest token account share. Helius takes priority. Largest account share is not beneficial ownership. Optional ETHEREUM_RPC_URL, BASE_RPC_URL and BSC_RPC_URL enable eth_getCode. Contract verification, ownership and pool concentration remain unknown without further evidence.

## Adding a provider

Implement MarketDataProvider in providers/my-market/index.ts. Return Token objects with nullable missing numbers, millisecond time, unique chain:address IDs, pair and raw DEX-compatible metadata. Keep Solana case, lowercase EVM addresses. Add tests for malformed and empty results. Replace the market import in apps/api/server.ts, apps/worker/index.ts and packages/token-analysis/index.ts, or re-export your adapter in providers/dexscreener/index.ts. For complete market replacement also supply profiles() and candles() in that module. For social providers implement start(), normalize to Post, call ingest or remove, and register with the worker startup list. Implement permissions before accepting private data. Extend the Post source union and UI filters for a new network. The notification boundary exposes send() and scoring exposes score().
