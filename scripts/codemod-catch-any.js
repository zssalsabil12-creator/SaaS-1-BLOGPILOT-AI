/**
 * Codemod: `catch (X: any) { ... }` -> `catch (X) { ... }` (unknown under
 * strict) with type-safe narrowing inside the block:
 *   X.message / X?.message   -> getErrorMessage(X, <prev-fallback-if-literal>)
 *   X.statusCode ??/|| N     -> getErrorStatus(X, N)
 * Only rewrites INSIDE each catch block (brace-depth aware). Never touches
 * string literals except to harvest fallbacks. Idempotent.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', 'src');
const CATCH_RE = /catch\s*\(\s*(err|error|e)\s*:\s*any\s*\)\s*\{/g;

function findBlockEnd(src, openBraceIdx) {
  let depth = 0;
  for (let i = openBraceIdx; i < src.length; i++) {
    const c = src[i];
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) return i; }
    else if (c === '"' || c === "'" || c === '`') {
      const q = c; i++;
      while (i < src.length && src[i] !== q) { if (src[i] === '\\') i++; i++; }
    }
  }
  return -1;
}

let totalFiles = 0, totalBlocks = 0;
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) { walk(p); continue; }
    if (!/\.(ts|tsx)$/.test(entry.name)) continue;
    let src = fs.readFileSync(p, 'utf8');
    if (!CATCH_RE.test(src)) continue;
    CATCH_RE.lastIndex = 0;

    let out = '', last = 0, m;
    let blocks = 0;
    while ((m = CATCH_RE.exec(src)) !== null) {
      const varName = m[1];
      const openIdx = m.index + m[0].length - 1;
      const closeIdx = findBlockEnd(src, openIdx);
      if (closeIdx === -1) continue;
      let body = src.slice(openIdx + 1, closeIdx);

      // message access -> getErrorMessage(var [, literal-fallback])
      const msgRe = new RegExp(`${varName}\\??\\.message`, 'g');
      body = body.replace(msgRe, () => {
        return `getErrorMessage(${varName})`;
      });
      // harvest literal fallbacks that followed: getErrorMessage(X) ?? '...' || '...'
      body = body.replace(/getErrorMessage\((err|error|e)\)\s*(\?\?|\|\|)\s*('(?:[^'\\]|\\.)*')/g,
        (all, v, op, lit) => `getErrorMessage(${v}, ${lit})`);
      // status access
      const stRe1 = new RegExp(`${varName}\\??\\.statusCode\\s*(\\?\\?|\\|\\|)\\s*(\\d{3})`, 'g');
      body = body.replace(stRe1, (all, op, num) => `getErrorStatus(${varName}, ${num})`);
      const stRe2 = new RegExp(`${varName}\\.statusCode`, 'g');
      body = body.replace(stRe2, `getErrorStatus(${varName})`);

      out += src.slice(last, m.index) + `catch (${varName}) {` + body;
      last = closeIdx; // keep the closing brace itself for the next slice
      CATCH_RE.lastIndex = closeIdx;
      blocks++;
    }
    out += src.slice(last);
    if (blocks > 0) {
      // add helper import if needed and missing
      if (/getErrorMessage\(|getErrorStatus\(/.test(out) && !out.includes("from '@/lib/catch-unknown'")) {
        const lines = out.split('\n');
        let insertAt = 0;
        for (let i = 0; i < lines.length; i++) {
          if (/^import\s|^from\s|^\s*}\s*from\s*'/.test(lines[i])) insertAt = i + 1;
          if (i > 40) break;
        }
        // find last top-of-file import line
        let lastImport = -1;
        for (let i = 0; i < Math.min(lines.length, 60); i++) {
          if (/^import[\s\S]*?from\s+'[^']+';?\s*$/.test(lines[i]) || /^import\s+'[^']+';?\s*$/.test(lines[i])) lastImport = i;
        }
        lines.splice(lastImport + 1, 0, "import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';");
        out = lines.join('\n');
      }
      fs.writeFileSync(p, out);
      totalFiles++; totalBlocks += blocks;
      console.log(path.relative(ROOT, p), '->', blocks, 'block(s)');
    }
  }
}
walk(ROOT);
console.log('DONE files:', totalFiles, 'blocks:', totalBlocks);
