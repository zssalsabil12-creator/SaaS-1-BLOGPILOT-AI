import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

declare global {
  var __prisma_client: PrismaClient | undefined;
}

function createPrismaClient(): PrismaClient {
  const databaseUrl = process.env.DATABASE_URL?.trim() || '';
  const isPostgres = /^postgres(?:ql)?:\/\//i.test(databaseUrl);

  if (isPostgres || process.env.NODE_ENV === 'production') {
    // Cloudflare Workers supports pg TCP sockets through nodejs_compat.
    // In production, keep the connection URL in a Worker secret; never embed
    // database credentials in wrangler.jsonc or a NEXT_PUBLIC_ variable.
    // The placeholder only keeps app startup/auth readiness checks alive;
    // protected database operations still fail until DATABASE_URL is configured.
    const connectionString = isPostgres
      ? databaseUrl
      : 'postgresql://unconfigured:unconfigured@127.0.0.1:5432/unconfigured';
    return new PrismaClient({
      adapter: new PrismaPg({ connectionString }),
    });
  }

  // Local development and unit tests continue using the SQLite schema/client.
  return new PrismaClient();
}

const prisma = global.__prisma_client || createPrismaClient();
if (process.env.NODE_ENV !== 'production') global.__prisma_client = prisma;

export default prisma;
