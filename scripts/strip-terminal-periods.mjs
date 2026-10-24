/* eslint-disable */
/**
 * strip-terminal-periods — a copy-style sweep.
 *
 * Removes the sentence-final full stop from USER-FACING copy only:
 * headings, ledes, paragraphs, list items, card copy, tool descriptions,
 * FAQ answers, metadata descriptions.
 *
 * Deliberately NOT touched:
 *  - API responses, error strings and log messages (a sentence needs its
 *    stop, and they are not copy)
 *  - AI prompts (the model is trained on punctuated prose)
 *  - library internals, code identifiers, file paths, URLs, versions
 *  - decimals, abbreviations, initials, and enumerations
 *
 * Usage: node scripts/strip-terminal-periods.mjs [--dry]
 */

import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const DRY = process.argv.includes('--dry');

/* ── the files that hold user-facing copy ─────────────────────────────────── */

const SCAN_ROOTS = ['src/app', 'src/components', 'src/lib', 'src/data'];

/* Paths that are never marketing copy. */
const SKIP_PATTERNS = [
  /src[\\/]app[\\/]api[\\/]/,
  /src[\\/]lib[\\/]ai[\\/]/,
  /src[\\/]lib[\\/]auth\.ts$/,
  /src[\\/]lib[\\/]credits\.ts$/,
  /src[\\/]lib[\\/]catch-unknown\.ts$/,
  /src[\\/]lib[\\/]rate-limit\.ts$/,
  /src[\\/]lib[\\/]secrets\.ts$/,
  /src[\\/]lib[\\/]store\.ts$/,
  /src[\\/]lib[\\/]experiments\.ts$/,
  /src[\\/]lib[\\/]utils\.ts$/,
  /src[\\/]lib[\\/]seo[\\/]meta\.ts$/,
  /src[\\/]lib[\\/]entitlements\.ts$/,
  /src[\\/]lib[\\/]wordpress\.ts$/,
  /src[\\/]lib[\\/]affiliate-ideas\.ts$/,
  /src[\\/]lib[\\/]billing\.ts$/,
  /src[\\/]components[\\/]ui[\\/]/,
  /src[\\/]components[\\/]dashboard[\\/]/,
  /src[\\/]components[\\/]landing[\\/]artistic[\\/]/,
  /\.test\.[jt]sx?$/,
  /\.spec\.[jt]sx?$/,
];

/* Object keys whose string value is displayed to a person. */
const COPY_KEYS = new Set([
  'title', 'description', 'body', 'answer', 'question', 'label', 'text',
  'summary', 'headline', 'lede', 'lead', 'note', 'cta', 'caption', 'tagline',
  'subtitle', 'sub', 'intro', 'content', 'heading', 'subheading', 'eyebrow',
  'kicker', 'blurb', 'snippet', 'excerpt', 'detail', 'details', 'message',
  'name', 'steps', 'value', 'items',
]);

/* ── the rule ─────────────────────────────────────────────────────────────── */

/* A stop that belongs to the sentence, not to an abbreviation, a decimal,
   an initial, a file name, a URL, a version, or an enumeration.
   Tested against the string WITHOUT its final stop, so the abbreviations are
   written without a trailing dot. */
const ABBREVIATIONS = new RegExp(
  '(?:' +
    '\\b[A-Z]|' + // a single-letter word: "A."
    '\\b(?:vs|etc|eg|ie|approx|inc|ltd|co|corp|st|jr|sr|dr|mr|mrs|ms|prof|' +
    'rev|gen|col|ser|dept|univ|plc|est|no|num|fig|vol|al|p|pg|ed|eds)' +
  ')$',
  'i',
);

function stripFinalPeriod(value) {
  if (!value.endsWith('.')) return value;

  const before = value.slice(0, -1);

  /* Must end in a word, not a digit (decimals) or a symbol. */
  if (!/[A-Za-z\u0600-\u06FF\u2019\u201d\"'”’)\)&#;]$/.test(before)) return value;

  /* An entity such as &rsquo; may sit between the word and the stop. */
  if (/&[a-z]+;$/i.test(before)) {
    const withoutEntity = before.replace(/&[a-z]+;$/i, '');
    if (!/[A-Za-z\u0600-\u06FF]$/.test(withoutEntity)) return value;
    if (ABBREVIATIONS.test(withoutEntity)) return value;
    return before;
  }

  if (ABBREVIATIONS.test(before)) return value;

  /* Decimals: "0.85." — the stop follows a digit. */
  if (/\d\.$/.test(before)) return value;

  /* File names, routes, extensions, versions: "page.tsx", "/pricing", "v1.2" */
  if (!/\s/.test(before) && /\.[A-Za-z0-9]{1,6}$/.test(before)) return value;
  if (/https?:\/\//.test(value)) return value;
  if (/\bv?\d+\.\d+(\.\d+)?$/.test(before)) return value;

  /* A lone capital letter before the stop is an initial, not a sentence. */
  if (/\b[A-Z]$/.test(before)) return value;

  return before;
}

/* ── the scanner ──────────────────────────────────────────────────────────── */

/* JSX text: between > and < on the same logical chunk. */
const JSX_TEXT = />([^<>{}]*[A-Za-z\u0600-\u06FF][^<>{}]*\.)(?=\s*<)/g;

/* A copy-bearing property: key: 'value' or key: "value" */
const COPY_PROP =
  /(\b)(title|description|body|answer|question|label|text|summary|headline|lede|lead|note|cta|caption|tagline|subtitle|sub|intro|content|heading|subheading|eyebrow|kicker|blurb|snippet|excerpt|detail|details|message|name)\s*:\s*(['"])((?:\\.|(?!\3)[^\\])*)\3/g;

/* A copy-bearing JSX prop: title="value" / description="value" / aria-label */
const JSX_PROP =
  /\b(title|description|body|answer|question|label|summary|headline|lede|note|cta|tagline|subtitle|intro|content|heading|eyebrow|kicker|blurb|placeholder|alt|aria-label)\s*=\s*(['"])((?:\\.|(?!\2)[^\\])*)\2/g;

function cleanFile(path) {
  const original = readFileSync(path, 'utf8');
  let out = original;
  let changed = 0;

  /* 1 — JSX text nodes */
  out = out.replace(JSX_TEXT, (m, text) => {
    const next = stripFinalPeriod(text);
    if (next === text) return m;
    changed += 1;
    return `>${next}`;
  });

  /* 2 — copy-bearing object properties */
  out = out.replace(COPY_PROP, (m, b, key, q, value) => {
    const next = stripFinalPeriod(value);
    if (next === value) return m;
    changed += 1;
    return `${b}${key}: ${q}${next}${q}`;
  });

  /* 3 — copy-bearing JSX props */
  out = out.replace(JSX_PROP, (m, key, q, value) => {
    const next = stripFinalPeriod(value);
    if (next === value) return m;
    changed += 1;
    return `${key}=${q}${next}${q}`;
  });

  if (out !== original && !DRY) writeFileSync(path, out, 'utf8');
  return changed;
}

/* ── walk ─────────────────────────────────────────────────────────────────── */

function walk(dir, files = []) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return files;
  }
  for (const entry of entries) {
    const full = join(dir, entry);
    let st;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory()) walk(full, files);
    else if (/\.(tsx?|mdx?)$/.test(entry)) files.push(full);
  }
  return files;
}

const all = [];
for (const root of SCAN_ROOTS) walk(join(ROOT, root), all);

let totalChanged = 0;
let totalFiles = 0;
const report = [];

for (const file of all) {
  const rel = relative(ROOT, file).replace(/\\/g, '/');
  if (SKIP_PATTERNS.some((p) => p.test(rel))) continue;
  const n = cleanFile(file);
  if (n > 0) {
    totalChanged += n;
    totalFiles += 1;
    report.push(`${n}\t${rel}`);
  }
}

report.sort((a, b) => Number(b.split('\t')[0]) - Number(a.split('\t')[0]));
console.log(report.join('\n'));
console.log(
  `\n${DRY ? '[dry] ' : ''}${totalChanged} terminal periods removed across ${totalFiles} files`,
);
