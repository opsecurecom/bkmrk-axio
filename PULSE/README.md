# Pulse

Members can open **Following** in the [Premium tracker](http://127.0.0.1:3000/premium?view=following) to connect X. See [X sign-in setup](docs/x-following.md). The [owner console](http://localhost:3000/admin) is separate from personal timelines.

**Activity notifications** shows recent Pulse actions in the open console. Each label refers to an invitation, which can be shared. Installation attempts and launches are separate events. This preference has no effect on Telegram.

The public site has a homepage with an interactive market preview and a single invitation-only Pulse Premium page. The owner panel runs on a separate local HTTP listener. No participant gets access to the owner panel from an invitation code.

## Run locally

Use Node 22.22+ and pnpm 11.25.0 in the project root.

```sh
pnpm install --frozen-lockfile
pnpm db:generate
pnpm dev
```

1. Open [Owner](http://127.0.0.1:4310) on this computer. The first local API start creates a private .pulse-owner.txt beside package.json unless you set PULSE_ADMIN_KEY. Keep this key private. It is intentionally excluded from the source ZIP. Sign in and select New invite. Give it a label, create the code and share it privately. Select any invite for its timeline, saved items and access controls. The short PLS reference identifies an invitation in reports. Use Copy code for the actual login credential.
2. Open [Pulse Premium](http://localhost:3000/premium) and enter a code. Each code has a separate watchlist, saved posts, preferences and alert rules. Use a separate code for each person. Anyone who knows a code can use its profile until you revoke it. An invitation does not verify a real-world identity. Sessions expire after 30 days.
3. At [the homepage](http://localhost:3000/#install), use **Link invite** before installing if you want the attempt tied to a specific code. Then drag the new bookmarklet to the bookmarks bar. Replace old copies. The v2 launcher opens Premium in its own compact window to avoid a blocked localhost iframe. A bookmark pointing at localhost only works where Pulse runs.
4. For alerts, open [Owner → Telegram](http://127.0.0.1:4310/#telegram). Revoke any shared token in [BotFather](https://t.me/BotFather) and paste the replacement into the panel. Choose **Connect via Telegram**, follow **Open Telegram**, press **Start** in the bot chat and return to the panel. The private link expires in five minutes. Check for the confirmation message. You can also use **Send test message** after pairing.

For a group, webhook or bot already receiving updates elsewhere, use **Enter chat ID manually**. Start the bot in the destination or add it with permission to post. The number at the start of the token identifies the bot and cannot be used as the recipient. The API saves the encrypted token only after Telegram confirms delivery. See **Activity → Delivery failures** for errors. The service limits event notifications to 15 per minute. Throttled and failed events are visible in Activity and are not resent automatically.

The owner sees Pulse actions, saved token identifiers, saved X post IDs and recent activity. Bookmark drag starts and URL copies indicate attempts only. A website cannot confirm an ordinary drag was saved. The optional [Pulse Save extension](docs/bookmarklet.md) creates a regular bookmark and reports its own successful saves. No outside browsing or bookmark history is read. Activity is grouped by invite label after sign-in. Anonymous installation attempts are marked Visitor. No user identification is inferred from host pages.

The public chart uses DEX Screener and GeckoTerminal. X requires the operator's provider configuration and active accounts. No Discord messages are shared with invited members. The original owner-only APIs remain available with PULSE_PASSWORD and SESSION_SECRET. The public dashboard and live tracker routes redirect to Premium.

## Checks

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm verify:live
node scripts/verify-session.mjs
pnpm browser
```

Browser tests require the local site, Chrome, Playwright Chromium (`pnpm exec playwright install chromium` or set PULSE_TEST_CHROMIUM to a compatible executable) and public market access. The membership test uses a separate in-memory database. For a compiled local app, run pnpm api, pnpm worker and pnpm start in separate terminals after building. Stop previous processes first.

## Documentation

- [Configuration](docs/configuration.md) and [deployment](docs/deployment.md)
- [Provider setup](docs/providers.md) and [architecture](docs/architecture.md)
- [REST and SSE](docs/api.md) and [bookmarklet](docs/bookmarklet.md)
- [Verification](docs/verification.md) and [security](SECURITY.md)

MIT for original code. See THIRD_PARTY_NOTICES.txt for dependencies. TradingView Lightweight Charts™ https://www.tradingview.com/. No market or platform data rights are conveyed.


## Live owner view

Select a member to see activity for their invitation. Rename changes the display label, including future Telegram messages. The private code and short reference stay fixed. Authenticated event streaming updates the console as events arrive. The 24-hour chart uses the most recent 500 events. Connection details are optional at sign-in and visible only in the owner panel. See [configuration](docs/configuration.md) before deploying behind a proxy.