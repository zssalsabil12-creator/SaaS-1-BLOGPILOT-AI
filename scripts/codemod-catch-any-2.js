/* Pass 2: comparisons the first codemod missed.
 *  X?.statusCode === N / X.statusCode === N  ->  getErrorStatus(X) === N
 *  X?.code === 'P2002'                       ->  getPrismaCode(X) === 'P2002'
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', 'src');

let files = 0;
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) { walk(p); continue; }
    if (!/\.(ts|tsx)$/.test(entry.name)) continue;
    let src = fs.readFileSync(p, 'utf8');
    if (!/statusCode\s*===|\.code\s*===\s*'P2002'/.test(src)) continue;
    const before = src;
    src = src.replace(/\b(err|error|e)\??\.statusCode\b/g, (all, v) => `getErrorStatus(${v})`);
    src = src.replace(/\b(err|error|e)\??\.code\s*===\s*('P\d{4}')/g, (all, v, code) => `getPrismaCode(${v}) === ${code}`);
    if (src !== before) {
      const needsStatus = /getErrorStatus\(/.test(src);
      const needsCode = /getPrismaCode\(/.test(src);
      if ((needsStatus || needsCode) && !src.includes("from '@/lib/catch-unknown'")) {
        const lines = src.split('\n');
        let lastImport = -1;
        for (let i = 0; i < Math.min(lines.length, 60); i++) {
          if (/^import[\s\S]*?from\s+'[^']+';?\s*$/.test(lines[i]) || /^import\s+'[^']+';?\s*$/.test(lines[i])) lastImport = i;
        }
        const names = [needsStatus && 'getErrorStatus', needsCode && 'getPrismaCode'].filter(Boolean).join(', ');
        lines.splice(lastImport + 1, 0, `import { ${names} } from '@/lib/catch-unknown';`);
        src = lines.join('\n');
      }
      fs.writeFileSync(p, src);
      files++;
      console.log(path.relative(ROOT, p));
    }
  }
}
walk(ROOT);
console.log('DONE files:', files);
