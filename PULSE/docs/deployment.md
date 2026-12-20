# Deployment

Use one private instance per operator. Production needs an HTTPS reverse proxy and persistent storage. Do not expose the Fastify or database port.

1. Copy .env.example to .env. Set APP_URL to the HTTPS origin. Set PULSE_ADMIN_KEY, PULSE_PASSWORD, SESSION_SECRET and POSTGRES_PASSWORD to four different random values. Generate each using `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Use URL-safe database passwords. Leave DATABASE_URL blank for Compose, which injects a private PostgreSQL connection. Set TRACKER_URL only if a second origin also points to this installation.
2. Run the following in the project root.

```sh
docker compose build api
docker compose up -d
docker compose ps
docker compose logs --tail=80 migrate api worker
```

3. Point your TLS proxy to 127.0.0.1:3000. Disable buffering for /api/v1/events and allow streaming. Forward Host and the original Origin. Keep the tracker origin dedicated. For example, with Caddy replace pulse.example.org below.

```
pulse.example.org {
  reverse_proxy 127.0.0.1:3000 {
    flush_interval -1
  }
}
```

4. Verify /api/v1/health. The panel listens separately on port 4310 published only to the loopback interface. Access it locally or through an SSH tunnel to 127.0.0.1:4310. For a private subdomain set ADMIN_URL to its exact HTTPS origin, preserve Host, and proxy only that private hostname to 127.0.0.1:4310. Do not mount the panel under the public site. Sign in with PULSE_ADMIN_KEY, issue a code and test /premium. Check a public chart, add and remove a watchlist entry, then test authorized channels. Use a single worker. Rebuild the image when changing build variables. Back up the pg volume with pg_dump, test restoration separately, and review migrations before upgrading. Use docker compose down to stop without dropping the volume.

Outside Docker set DATABASE_URL in both backend processes. Run pnpm install --frozen-lockfile, pnpm db:generate, pnpm migrate, pnpm build and run pnpm api, pnpm worker and pnpm start under a supervisor with NODE_ENV=production. In local development a blank DATABASE_URL creates the schema automatically. Never run PostgreSQL migrations against SQLite.
