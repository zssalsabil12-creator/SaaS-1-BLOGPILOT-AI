/** Wire ToolResultCTA into the 7 pages with non-standard result conditionals. */
const fs = require('fs');

const jobs = [
  ['heading-structure-analyzer', 'pageData && !loading'],
  ['seo-title-analyzer', 'pageData && titleAnalysis && metaAnalysis'],
  ['readability-analyzer', 'results'],
  ['url-slug-generator', 'slug'],
  ['robots-txt-generator', 'generated && output'],
  ['serp-snippet-preview', 'title.trim()'],
  ['open-graph-preview', 'fields.title.trim()'],
];

for (const [slug, cond] of jobs) {
  const f = 'src/app/free-tools/' + slug + '/page.tsx';
  let s = fs.readFileSync(f, 'utf8');
  if (s.includes('ToolResultCTA')) continue;
  s = s.replace(
    /(import\s*\{[^}]*FreeToolLayout[^}]*\}\s*from\s*'@\/components\/free-tools\/free-tool-layout';)/,
    "$1\nimport { ToolResultCTA } from '@/components/free-tools/tool-result-cta';",
  );
  const closeIdx = s.lastIndexOf('    </FreeToolLayout>');
  if (closeIdx === -1) { console.log('SKIP', slug); continue; }
  const summary = (slug === 'serp-snippet-preview' || slug === 'open-graph-preview')
    ? 'Your snippet preview is live — refine it, then take the next step.'
    : 'Your result is ready — review the details above, then take the next step.';
  const insert = '\n      {' + cond + ' && (\n        <ToolResultCTA tool="' + slug + '" resultSummary={`' + summary + '`} />\n      )}\n';
  s = s.slice(0, closeIdx) + insert + s.slice(closeIdx);
  fs.writeFileSync(f, s);
  console.log('+', slug);
}
