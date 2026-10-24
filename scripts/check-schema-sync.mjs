// CI guard: prisma/schema.postgres.prisma must be the deterministic output of
// scripts/make-postgres-schema.mjs applied to prisma/schema.prisma.
//
// Canonical relationship (do not edit the postgres file by hand):
//   prisma/schema.prisma          ← source of truth (SQLite, local dev)
//   prisma/schema.postgres.prisma ← generated artifact (PostgreSQL, prod)
// Regenerate with: npm run db:pg:schema
// Deploy scripts (db:migrate:deploy, db:migrate:status) regenerate first,
// so production can never drift; this check catches a stale committed copy.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const target = path.join(root, 'prisma', 'schema.postgres.prisma');
const committed = fs.readFileSync(target, 'utf8');

execFileSync(process.execPath, [path.join(root, 'scripts', 'make-postgres-schema.mjs')], {
  cwd: root,
  stdio: 'pipe',
});
// The generator writes to the real target; compare, then restore the
// committed bytes so this check is read-only.
const regenerated = fs.readFileSync(target, 'utf8');
if (regenerated !== committed) {
  fs.writeFileSync(target, committed, 'utf8');
  console.error(
    'check-schema-sync: prisma/schema.postgres.prisma is stale.\n' +
      'Run `npm run db:pg:schema` and commit the regenerated file.',
  );
  process.exit(1);
}
console.log('check-schema-sync: postgres schema is in sync with schema.prisma.');
