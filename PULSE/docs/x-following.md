# Following in Pulse Premium

Each Premium member can use **Following → Connect X** in the workspace or the bookmark window. They approve read-only access on X’s own site and return to the Following tab. Pulse never asks for an X password. The ordinary Feed tab continues to display shared content.

## One-time setup by the site operator

1. In the [X Developer Console](https://console.x.com/), enable OAuth 2.0 user authentication on a **Web App** with read access. The app must have access to [the personal timeline endpoint](https://docs.x.com/x-api/users/get-timeline). Check the app’s usage limits and billing before enabling it.
2. Register the exact callback URL. For this local install use `http://127.0.0.1:3000/api/v1/x/callback`. For a hosted install use the HTTPS origin from APP_URL followed by `/api/v1/x/callback`. Keep the hostname, port and path exact. [X app configuration](https://docs.x.com/fundamentals/developer-apps) specifies the loopback IP for local testing.
3. Put the **OAuth 2.0 Client ID** and **Client Secret** into the API server’s private environment as X_CLIENT_ID and X_CLIENT_SECRET. A local development server loads these from the project root .env file. The app-only X_BEARER_TOKEN setting belongs to the separate shared feed. Keep all secrets out of public configuration, browser code, logs, screenshots and chat.
4. Restart the API. For local testing open [Premium on 127.0.0.1](http://127.0.0.1:3000/premium?view=following) and enter a Premium invitation. A cookie from localhost does not carry over to 127.0.0.1. Sign in on the callback host before connecting X.

## Privacy and behavior

Pulse uses [authorization code flow with PKCE](https://docs.x.com/fundamentals/authentication/oauth-2-0/authorization-code) and asks for tweet.read and users.read. It obtains the member’s profile ID from /2/users/me and reads their reverse-chronological X home timeline. It does not import a following list, write to X, access DMs, or subscribe the shared tracker to other people’s accounts.

The visible Following tab polls about once per minute and searches up to 100 recent posts held in memory. It is a timeline view, not a complete archive. Multiple tabs in one Premium browser session share the connection. Different sessions are independent even if they use the same invitation. Personal posts and authorization details are excluded from the owner panel, shared database, activity log and Telegram alerts.

The API keeps the connection in memory for the current Premium session and at most two hours. Reconnect after the X token expires or the API restarts. No offline access is requested. Disconnect clears the session connection and requests revocation from X. Signing out or revoking the invite also clears the connection. If revocation cannot be confirmed, remove the grant in X’s connected apps settings.

Use a single API instance or session affinity. Avoid logging callback query strings at the reverse proxy. X may restrict timeline access or rate-limit requests. The UI shows unavailable and rate-limited states without substituting shared posts.
