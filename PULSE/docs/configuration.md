# Configuration

All commands use the repository root. Copy .env.example to .env. Keep keys out of Git. Server variables are loaded by dotenv. Boolean flags accept true or false. Restart processes after server changes. Rebuild after public origin, GitHub link or bookmarklet changes.

- APP_URL is the full browser origin without a trailing slash. API_URL is the internal Fastify address used by the Next proxy at build time. PORT_API defaults to 4300. TRACKER_URL optionally points to a dedicated origin serving Pulse Premium and its own /api/v1 proxy. GITHUB_URL is your published HTTPS repository link. Navigation hides it until configured.
- PULSE_ADMIN_KEY protects the owner panel. Supply a separate random secret of at least 32 characters in production. For local setup a blank value generates .pulse-owner.txt. ADMIN_URL must match the exact owner origin. The default is http://127.0.0.1:4310 with ADMIN_PORT=4310. Keep it separate from the public origin. Telegram settings are entered in this panel.
- DATABASE_URL selects PostgreSQL. Empty uses node:sqlite. POSTGRES_PASSWORD is for Compose. REDIS_URL is reserved and unused. One worker and database-backed events avoid an extra broker.
- PULSE_PASSWORD must have at least 12 characters. SESSION_SECRET must have at least 32. Both are required in production, with a remote app origin, or with social credentials. Use independent random values. Rotating SESSION_SECRET invalidates existing cookies.
- X_MODE, X_POLL_SECONDS (minimum 15), X_DAILY_REQUESTS and MARKET_SECONDS (minimum 30) control ingestion. See providers.md for provider keys, intents and permissions.
- ENABLE_X_TRACKER and ENABLE_DISCORD_TRACKER control ingestion. ENABLE_MARKET_DATA gates REST market requests. ENABLE_TOKEN_DISCOVERY controls discovery ranking routes, profile polling and social resolution. ENABLE_KOL_ANALYTICS gates account statistics. ENABLE_ALERTS controls evaluation. ENABLE_BOOKMARKLET controls distribution on the site. Disabling features does not purge retained records.
- Edit config/kols.json before first initialization. After that manage accounts through the UI. Change weights and saturation thresholds in config/scoring.ts, categories and windows in config/filters.ts, rule names in config/notifications.ts and explorers in config/chains.ts. Keep weights totaling 100. New chains also require address validation and provider mappings.


## Optional connection details

The sign-in checkbox defaults to off. When enabled, the server records the latest sign-in’s network address, country estimate, browser family and major version, operating system and broad device type. No precise location or raw user agent is stored in this record. The owner panel hides the snapshot at seven days. The API prunes expired records hourly and on startup. A new sign-in replaces the snapshot or clears it if unchecked. Device details are inferred and a VPN can change the observed country.

The default uses the API socket address. Loopback and private addresses have no country estimate. On a remote deployment, route the API directly behind a trusted reverse proxy, set PULSE_TRUSTED_PROXY to its exact peer IP and have it overwrite X-Real-IP with the real client IP. Restrict direct API access to the proxy. The bundled Next.js rewrite alone can expose a loopback address, so review this setting before relying on IP reports. Never trust a client-supplied forwarding header. The IP country database is local and updates when you upgrade @ip-location-db/geo-asn-country-mmdb.

## Owner settings

Open [Settings](http://127.0.0.1:4310/settings) in the private owner console. The page uses the usual owner sign-in. Appearance, reduced motion and successful action confirmations are browser preferences. Restore defaults returns these preferences to Pulse rose, system motion and confirmations on. Pausing automatic refreshes affects the current tab until it is resumed or reloaded. Refresh now requests a fresh view manually.

The installed build shows the version of the generated launcher on disk. This page serves HTML and does not publish a machine-readable configuration, control installed bookmarks or change the public site.
