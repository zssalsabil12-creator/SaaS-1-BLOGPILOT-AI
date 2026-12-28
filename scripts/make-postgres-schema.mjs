// Generates prisma/schema.postgres.prisma from prisma/schema.prisma.
//
// The PostgreSQL client is generated without a Rust query engine so it can
// run in Cloudflare Workers with Prisma's pg driver adapter and nodejs_compat.
// Local development keeps the SQLite schema/client and its normal engine.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(root, 'prisma', 'schema.prisma');
const target = path.join(root, 'prisma', 'schema.postgres.prisma');

let content = fs.readFileSync(source, 'utf8');

const datasource = /datasource\\s+db\\s*\\{[\\s\\S]*?\\}/;
if (!datasource.test(content)) {
  console.error('make-postgres-schema: no datasource block found in schema.prisma');
  process.exit(1);
}

content = content.replace(datasource, (match) =>
  match
    .replace(/provider\\s*=\\s*"(sqlite|postgresql)"/, 'provider = "postgresql"')
    .replace(/url\\s*=\\s*"[^"]*"/, 'url      = env("DATABASE_URL")'),
);

const generator = /generator\\s+client\\s*\\{[\\s\\S]*?\\}/;
if (!generator.test(content)) {
  console.error('make-postgres-schema: no client generator block found in schema.prisma');
  process.exit(1);
}
content = content.replace(generator, (match) => {
  const withoutEngineType = match.replace(/^\\s*engineType\\s*=\\s*"[^"]+"\\s*\\r?\\n/gm, '');
  return withoutEngineType.replace(/(provider\\s*=\\s*"prisma-client-js"\\s*\\r?\\n)/, '$1  engineType = "client"\\n');
});

fs.writeFileSync(target, content, 'utf8');
console.log('Generated prisma/schema.postgres.prisma (PostgreSQL, engineType = client)');
