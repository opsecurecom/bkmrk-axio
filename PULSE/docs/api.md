# REST and events

GET [`/cfg`](http://localhost:3000/cfg) serves the contents of `config/cfg.json` as public JSON. Changes take effect on the next request. Keep credentials and private settings out of this file.

The base path is /api/v1. See [generated OpenAPI](http://localhost:3000/api/v1/openapi.json) for routes and body schemas. The owner API requires the operator session for OpenAPI and management endpoints. GET health and public market summaries work without authentication. Replace COOKIE below with a local cookie jar from POST join or session.

```sh
curl http://localhost:3000/api/v1/health
curl -b COOKIE "http://localhost:3000/api/v1/tokens/search?q=SOL"
curl -b COOKIE "http://localhost:3000/api/v1/discover?minutes=60&limit=20&offset=0"
curl -N -b COOKIE http://localhost:3000/api/v1/events
```

POST join accepts JSON containing code and optional share (false by default), sets a 30-day HttpOnly member cookie, and checks server-side revocation on every protected request. GET membership returns an active boolean. POST leave ends the current session. POST activity accepts a kind of drag, copy, added, launch or open. Only drag and copy are anonymous. Client-reported events are informational, not verified installations. Invite members have no access to operator configuration, private Discord posts, owner analytics, admin settings or other invite profiles.

The separate loopback listener on port 4310 uses an owner Bearer key. Never proxy these endpoints on the public origin.

- GET /overview returns invite references, milestones, saved item identifiers, activity, delivery errors and masked Telegram settings. It omits invitation codes and bot tokens.
- POST /invite accepts label and returns id and code. POST /code accepts id and returns the code for an active invitation if it has an encrypted copy. POST /revoke accepts id and removes the encrypted copy.
- POST /telegram/pair accepts token and returns a private Start link and a five-minute nonce. POST /telegram/check accepts nonce and waits for a matching private Start message. Poll every four seconds while waiting. The server verifies delivery before saving the chat.
- POST /telegram accepts token and chat for manual setup. POST /telegram/test sends a test to the saved destination. DELETE /telegram removes the connection.

With an operator password configured, POST session with JSON containing password and keep the HttpOnly cookie. It expires after 24 hours. Every write including session and DELETE requires X-Pulse: 1. Set Content-Type to application/json for bodies. Origin must match APP_URL or TRACKER_URL if supplied. Health, provider summary on public, public/markets, public/chart and membership are public. Use the same origin for browser requests. Errors use {error,status}. The default in-process rate limit is 180 requests per minute per apparent client IP. The proxy may share the same IP across connections. Session creation limits attempts separately. List endpoints with pagination take limit 1–1000 (default 200) and zero-based offset. The stored universe can be smaller than a page.

| Method | Relative path | Purpose |
| --- | --- | --- |
| GET | health, status, providers/status | Process and observed provider states |
| GET | feed, feed/search | Filter q by text, handle, room or token ID |
| GET, POST | kols | Read accounts or create with handle and optional active |
| PATCH, DELETE | kols/:id | Lowercase handle, no @ |
| GET | kols/:id/analytics | Observations and horizon statistics |
| GET | tokens, discover, trending | Stored universe and ranking for minutes |
| GET | tokens/search | Live DEX query with q |
| GET | tokens/:chain/:address | Research, sampled history and RPC evidence |
| GET | tokens/:chain/:address/mentions, tokens/:chain/:address/chart | Posts or OHLCV |
| GET, POST | watchlists | Read token IDs or send {id,saved} |
| GET, POST | alerts | Read rules or create with kind, target, token, threshold, minutes, cooldown, enabled and sound |
| PATCH, DELETE | alerts/:id | Modify or remove a rule |
| GET | alerts/history | Recent triggers |
| GET, PATCH | settings | Read or merge preferences |

GET events sends JSON data frames with key, type, id and time. Types include social.post.created, social.post.updated, social.post.deleted, token.detected, token.updated, token.trending, kol.mentioned, alert.triggered, provider.status and config.changed. Fetch the authorized resource again after invalidation. The SSE channel itself does not send message bodies.

An alert target is a keyword or X handle. The optional token field is chain:address. Consensus counts distinct X accounts in minutes. Acceleration counts net change in unique authors. Percentage rules compare consecutive market snapshots. Signed thresholds select direction. Market cap and liquidity are upward crossings in USD. New pair means newly observed or changed primary pair. Watchlist rules respond to social mentions of saved IDs. Cooldown is in minutes per rule and token. Quiet hours affect client delivery, not stored history.



- GET /changes returns an authenticated server-sent event stream. On a refresh message, fetch /overview. Do not put an owner key in the URL. The client reconnects after disconnects.
- POST /rename takes id and label. It updates the displayed alias without changing credentials or revocation status.
- The optional connection object comes from a member’s last opted-in sign-in, expires after seven days and is cleared by a subsequent sign-in without consent or by revocation. Telegram receives no connection metadata.
