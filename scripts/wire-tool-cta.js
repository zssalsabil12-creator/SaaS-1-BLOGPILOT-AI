/**
 * Insert <ToolResultCTA> into every free-tool page that lacks it.
 * Safe pattern: a self-contained conditional sibling placed just before
 * </FreeToolLayout> — no brace-matching inside existing JSX.
 * Idempotent; prints pages it could not handle.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', 'src', 'app', 'free-tools');
const REG = fs.readFileSync(path.join(__dirname, '..', 'src', 'lib', 'free-tools', 'tool-registry.ts'), 'utf8');

// slug -> title from the registry
const titles = {};
const regRe = /slug:\s*'([\w-]+)'[\s\S]{0,400}?title:\s*'([^']+)'/g;
let m;
while ((m = regRe.exec(REG)) !== null) titles[m[1]] = m[2];

const RESULT_VARS = ['result', 'analysis', 'output', 'stats', 'report', 'summary', 'check', 'audit', 'scan', 'grade', 'preview', 'rewritten', 'detected', 'suggestions'];
const SUMMARY = (t) => `Your ${t} result is ready — review the breakdown above, then take the next step.`;

const dirs = fs.readdirSync(ROOT, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
let ok = 0, skipped = [];

for (const slug of dirs) {
  const file = path.join(ROOT, slug, 'page.tsx');
  if (!fs.existsSync(file)) { skipped.push(`${slug}: no page.tsx`); continue; }
  let src = fs.readFileSync(file, 'utf8');
  if (src.includes('ToolResultCTA')) { ok++; continue; }

  // find result variable: first `{VAR && (` where VAR in RESULT_VARS
  let resultVar = null;
  for (const v of RESULT_VARS) {
    const re = new RegExp(`\\{${v} && \\(`);
    if (re.test(src)) { resultVar = v; break; }
  }
  if (!resultVar) { skipped.push(`${slug}: no result conditional found`); continue; }

  // 1) add import after FreeToolLayout import
  if (!src.includes("from '@/components/free-tools/tool-result-cta'")) {
    src = src.replace(
      /(import\s*\{[^}]*FreeToolLayout[^}]*\}\s*from\s*'@\/components\/free-tools\/free-tool-layout';)/,
      `$1\nimport { ToolResultCTA } from '@/components/free-tools/tool-result-cta';`,
    );
  }

  // 2) insert conditional CTA before </FreeToolLayout>
  const title = titles[slug] || slug;
  const insert = `
      {${resultVar} && (
        <ToolResultCTA tool="${slug}" resultSummary={\`${SUMMARY(title)}\`} />
      )}
`;
  const closeIdx = src.lastIndexOf('    </FreeToolLayout>');
  if (closeIdx === -1) { skipped.push(`${slug}: no FreeToolLayout close`); continue; }
  src = src.slice(0, closeIdx) + insert + src.slice(closeIdx);

  fs.writeFileSync(file, src);
  ok++;
  console.log(`+ ${slug} (var: ${resultVar})`);
}

console.log(`\nDONE: ${ok} wired, skipped: ${skipped.length}`);
skipped.forEach((s) => console.log('  SKIP', s));
