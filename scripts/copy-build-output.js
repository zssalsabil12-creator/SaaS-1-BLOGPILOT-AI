const fs = require('fs');
const path = require('path');

// Netlify's OpenNext adapter packages the regular .next output itself.
// Do not create a standalone bundle for this deployment target.
if (process.env.NETLIFY) {
  console.log('Skipping standalone output copy on Netlify; OpenNext handles deployment packaging.');
  process.exit(0);
}

function copyDirSync(src, dest) {
  if (!fs.existsSync(src)) return;
  if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirSync(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

const root = path.resolve(__dirname, '..');
const sourceStatic = path.join(root, '.next', 'static');
const destStatic = path.join(root, '.next', 'standalone', '.next', 'static');
const sourcePublic = path.join(root, 'public');
const destPublic = path.join(root, '.next', 'standalone', 'public');

copyDirSync(sourceStatic, destStatic);
copyDirSync(sourcePublic, destPublic);

// Environment variables belong to the hosting platform, never to a build
// artifact. Remove any stale local env file left by an older build so a
// standalone bundle cannot accidentally contain development credentials.
const standaloneEnv = path.join(root, '.next', 'standalone', '.env');
if (fs.existsSync(standaloneEnv)) fs.rmSync(standaloneEnv, { force: true });

console.log('Copied build outputs to .next/standalone without environment secrets');
