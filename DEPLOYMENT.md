# BlogPilot AI production deployment

This project deploys as a Node.js 20+ Next.js standalone application.

## Files to upload

Use the generated `blogpilot-ai-production.zip` package. It contains the
production standalone server, static assets, public assets, Prisma migrations,
the PostgreSQL schema, `package.json`, and this guide.

The package deliberately excludes source maps, development dependencies, local
databases, archives, browser binaries, and all `.env` files.

## Hosting requirements

1. Node.js 20 or newer.
2. PostgreSQL reachable through `DATABASE_URL`.
3. Persistent environment variables configured in the hosting dashboard.
4. HTTPS in front of the application.

Start from `.env.example` and configure production values in the hosting
provider. Never upload `.env`, `.env.local`, or any file containing secrets.
At minimum configure `DATABASE_URL`, `AUTH_SECRET`, and `ENCRYPTION_KEY`.

## Database deployment

Run migrations before starting the new server:

```bash
npm ci
npm run db:migrate:deploy
```

Start the standalone server:

```bash
HOSTNAME=0.0.0.0 PORT=3000 node .next/standalone/server.js
```

## Health checks

After startup verify `/`, `/api/health`, `/login`, `/robots.txt`, and
`/sitemap.xml`. Do not expose Prisma Studio, development servers, or local
SQLite databases in production.
