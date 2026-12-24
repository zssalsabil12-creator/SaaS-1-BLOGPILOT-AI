'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  FileText,
  Gauge,
  Globe,
  ListTree,
  Loader2,
  Network,
  Radar,
  Send,
  ShieldCheck,
  X,
  Check,
  CircleAlert,
  Bot,
} from 'lucide-react';
import { FreeToolLayout } from '@/components/free-tools/free-tool-layout';
import { ToolFaq, ToolResultCTA } from '@/components/free-tools/tool-result-cta';
import { trackToolEvent } from '@/lib/free-tools/tracking';
import { getErrorMessage } from '@/lib/catch-unknown';

type GeoToolSlug =
  | 'geo-audit'
  | 'ai-citation-readiness'
  | 'citation-source-checker'
  | 'ai-crawler-checker'
  | 'entity-consistency'
  | 'ai-content-structure'
  | 'geo-score';

interface GeoAuditResult {
  url: string;
  finalUrl: string;
  checkedAt: string;
  http: { status: number; ok: boolean; contentType: string | null; redirected: boolean; server: string | null };
  crawl: {
    robots: {
      found: boolean;
      status: number | null;
      aiBots: Array<{
        token: string;
        label: string;
        purpose: string;
        status: 'allowed' | 'blocked' | 'not-mentioned' | 'unavailable';
        evidence: string;
      }>;
      sitemapUrls: string[];
    };
    sitemap: { found: boolean; url: string | null; status: number | null };
    indexability: { noindex: boolean; evidence: string[] };
  };
  extraction: {
    title: string | null;
    description: string | null;
    canonical: string | null;
    headings: { h1: string[]; h2: string[]; h3: string[] };
    visibleWords: number;
    links: { internal: number; external: number };
    jsonLdBlocks: number;
    schemaTypes: string[];
    jsSignals: { scriptCount: number; visibleTextLow: boolean; challengeDetected: boolean };
  };
  entity: { names: string[]; consistent: boolean; evidence: string[] };
  evidence: {
    externalReferences: number;
    hasAuthor: boolean;
    hasPublishedDate: boolean;
    hasModifiedDate: boolean;
    hasNumbers: boolean;
    hasCitations: boolean;
    score: number;
  };
  scores: { technicalHealth: number; aiSearchReadiness: number; citationReadiness: number };
  factors: { technical: AuditFactor[]; aiSearch: AuditFactor[]; citation: AuditFactor[] };
  issues: AuditIssue[];
  actions: Array<AuditIssue & { rank: number }>;
  observedAiVisibility: null;
}

interface AuditFactor {
  name: string;
  score: number;
  max: number;
  evidence: string[];
}

interface AuditIssue {
  id: string;
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info';
  area: string;
  title: string;
  evidence: string;
  why: string;
  impact: string;
  confidence: string;
  fix: string;
}

const TOOL_CONFIG: Record<GeoToolSlug, {
  eyebrow: string;
  title: string;
  accent: string;
  description: string;
  cta: string;
  icon: React.ElementType;
  faq: Array<{ q: string; a: string }>;
}> = {
  'geo-audit': {
    eyebrow: 'GEO / AI Search',
    title: 'Free GEO & AEO Audit Tool',
    accent: 'text-cyan-600 dark:text-cyan-300',
    description: 'Audit a public page for GEO and AEO readiness, including AI-search crawlability, indexability, entity clarity, answer structure, and source evidence',
    cta: 'Run GEO Audit',
    icon: Radar,
    faq: [
      { q: 'What does this GEO audit measure?', a: 'It measures observable technical, content, entity, and citation-readiness signals in the page response. It does not claim that ChatGPT, Gemini, Claude, or another system will cite the page.' },
      { q: 'Does the score guarantee AI citations?', a: 'No. AI visibility depends on each product, query, retrieval system, freshness, competition, and many other factors. The score is a diagnostic prioritization tool.' },
      { q: 'Do I need an account?', a: 'No. This public version is designed as a free acquisition tool and does not require login for the basic audit.' },
    ],
  },
  'ai-citation-readiness': {
    eyebrow: 'GEO / Citations',
    title: 'AI Search Citation Readiness Checker',
    accent: 'text-violet-600 dark:text-violet-300',
    description: 'Review answer clarity, source links, freshness, structure, and entity signals that support AI-search citation readiness; this is not a live citation tracker',
    cta: 'Check Citation Readiness',
    icon: FileText,
    faq: [
      { q: 'What is citation readiness?', a: 'Citation readiness describes observable signals that make claims easier to understand and verify, such as clear answers, source links, dates, structured sections, and entity context.' },
      { q: 'Does this check live AI citations?', a: 'No. It intentionally reports readiness signals rather than pretending to observe citations that were not measured.' },
      { q: 'How can I improve a weak result?', a: 'Strengthen direct answers, link important factual claims to authoritative sources, expose accurate dates and authorship, and keep entity naming consistent.' },
    ],
  },
  'citation-source-checker': {
    eyebrow: 'GEO / Sources',
    title: 'Citation & Source Checker',
    accent: 'text-blue-600 dark:text-blue-300',
    description: 'Audit a public page for visible source links, citation signals, authorship, dates, numbers, and evidence readiness without pretending to measure third-party citation decisions',
    cta: 'Check Sources',
    icon: FileText,
    faq: [
      { q: 'What does this source checker measure?', a: 'It measures observable evidence signals in the fetched page, including external references, citation patterns, author and date signals, numbers, and BlogPilot citation-readiness factors.' },
      { q: 'Does it judge whether a source is authoritative?', a: 'No. A URL alone cannot prove that a source is authoritative or accurate. The tool reports source presence and readiness signals, leaving source-quality judgment to the publisher.' },
      { q: 'Does a strong source score guarantee AI citations?', a: 'No. It is a diagnostic for evidence and traceability signals, not a predictor or guarantee of retrieval, ranking, or citation.' },
    ],
  },
  'ai-crawler-checker': {
    eyebrow: 'GEO / Crawling',
    title: 'AI Crawler Access & robots.txt Checker',
    accent: 'text-emerald-600 dark:text-emerald-300',
    description: 'Check robots.txt rules for OpenAI Search, GPTBot, ClaudeBot, and Google-Extended, plus noindex signals, sitemap discovery, and page fetchability',
    cta: 'Check AI Crawlers',
    icon: Bot,
    faq: [
      { q: 'Which AI crawlers are checked?', a: 'The checker evaluates OpenAI Search, GPTBot, Anthropic ClaudeBot, and Google-Extended directives when they are present in robots.txt.' },
      { q: 'Does allowing a crawler guarantee visibility?', a: 'No. Allowing a crawler only removes one access constraint. Retrieval, ranking, indexing, freshness, and product-specific policies still matter.' },
      { q: 'What if a crawler is not mentioned?', a: 'Not mentioned is different from blocked. The result reports the observed robots rule state rather than assuming an unmentioned bot is blocked.' },
    ],
  },
  'entity-consistency': {
    eyebrow: 'GEO / Entities',
    title: 'Entity Consistency Checker',
    accent: 'text-fuchsia-600 dark:text-fuchsia-300',
    description: 'Compare Open Graph and JSON-LD identity signals to detect missing or conflicting names that can make entity resolution harder',
    cta: 'Check Entity Signals',
    icon: Network,
    faq: [
      { q: 'What is entity consistency?', a: 'It is the consistency of explicit identity signals across machine-readable page markup, especially Open Graph site naming and structured data.' },
      { q: 'Why does it matter for AI search?', a: 'Consistent identity gives retrieval and knowledge systems a clearer source identity and reduces avoidable ambiguity.' },
      { q: 'Is this a full knowledge graph audit?', a: 'No. This free tool checks page-level identity signals. Site-wide entity reconciliation remains a deeper workflow in BlogPilot.' },
    ],
  },
  'ai-content-structure': {
    eyebrow: 'GEO / Content',
    title: 'AI Content Structure Analyzer',
    accent: 'text-amber-600 dark:text-amber-300',
    description: 'Inspect headings, answer-oriented sections, visible text, schema, links, and other page structures that affect extractability and answerability',
    cta: 'Analyze Content Structure',
    icon: ListTree,
    faq: [
      { q: 'What makes a page easier to extract?', a: 'Clear headings, sufficient visible text in the delivered HTML, direct definitions or answers, structured lists or tables, and useful schema all provide stronger machine-readable structure.' },
      { q: 'Should I write only for AI systems?', a: 'No. Optimize for people first. Clear, well-structured content usually helps both human readers and machine systems understand the page.' },
      { q: 'Does this replace an SEO audit?', a: 'No. It complements traditional SEO by focusing on machine-readable answer and evidence signals.' },
    ],
  },
  'geo-score': {
    eyebrow: 'GEO / Score',
    title: 'GEO Score Calculator',
    accent: 'text-sky-600 dark:text-sky-300',
    description: 'Calculate a transparent BlogPilot GEO score from technical health, AI-search readiness, and citation readiness for any public page',
    cta: 'Calculate GEO Score',
    icon: Gauge,
    faq: [
      { q: 'How is the GEO score calculated?', a: 'The composite combines 25% technical health, 45% AI-search readiness, and 30% citation readiness. The weights are BlogPilot diagnostics, not an industry-standard ranking formula.' },
      { q: 'Is this an official Google or OpenAI score?', a: 'No. It is a BlogPilot diagnostic score built from observable page signals.' },
      { q: 'Can a high score still receive no citations?', a: 'Yes. A strong score means the page has better observable readiness signals, not that another system is required to retrieve or cite it.' },
    ],
  },
};

function ScoreRing({ score, label }: { score: number; label: string }) {
  const safeScore = Math.max(0, Math.min(100, Math.round(score)));
  const stroke = safeScore >= 80 ? '#1F6B43' : safeScore >= 60 ? '#2F6B4C' : safeScore >= 40 ? '#C98A2E' : '#B03A46';
  return (
    <div className="relative flex h-32 w-32 items-center justify-center">
      <svg viewBox="0 0 120 120" className="h-32 w-32 -rotate-90" aria-hidden>
        <circle cx="60" cy="60" r="50" fill="none" strokeWidth="9" className="stroke-muted/30" />
        <circle cx="60" cy="60" r="50" fill="none" strokeWidth="9" strokeLinecap="round" stroke={stroke} strokeDasharray={`${(safeScore / 100) * 314} 314`} />
      </svg>
      <div className="absolute text-center">
        <div className="text-3xl font-black tabular-nums">{safeScore}</div>
        <div className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{label}</div>
      </div>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const pass = status === 'allowed' || status === 'pass';
  const blocked = status === 'blocked' || status === 'fail';
  const className = pass
    ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
    : blocked
      ? 'border-rose-500/20 bg-rose-500/10 text-rose-700 dark:text-rose-300'
      : 'border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-300';
  return <span className={`rounded-full border px-2 py-1 text-[10px] font-bold uppercase tracking-wide ${className}`}>{status}</span>;
}

function FactorList({ factors }: { factors: AuditFactor[] }) {
  return (
    <div className="space-y-3">
      {factors.map((factor) => {
        const pct = factor.max ? Math.round((factor.score / factor.max) * 100) : 0;
        return (
          <div key={factor.name} className="rounded-xl border border-border bg-muted/20 p-4">
            <div className="flex items-center justify-between gap-4 text-sm">
              <span className="font-medium text-foreground">{factor.name}</span>
              <span className="font-bold tabular-nums text-muted-foreground">{factor.score}/{factor.max}</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
            </div>
            {factor.evidence.length > 0 && (
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{factor.evidence.slice(0, 2).join(' ')}</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

function AuditIssueList({ issues }: { issues: AuditIssue[] }) {
  return (
    <div className="space-y-3">
      {issues.slice(0, 10).map((issue) => (
        <div key={issue.id} className="rounded-xl border border-border bg-muted/20 p-4">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 rounded-lg bg-amber-500/10 p-1.5 text-amber-700 dark:text-amber-300">
              <CircleAlert className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-foreground">{issue.title}</h3>
                <StatusPill status={issue.severity} />
              </div>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{issue.evidence}</p>
              <p className="mt-2 text-xs font-medium text-foreground">{issue.fix}</p>
            </div>
          </div>
        </div>
      ))}
      {issues.length === 0 && (
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-5 text-sm text-emerald-700 dark:text-emerald-300">
          No prioritized issues were detected in the current checks
        </div>
      )}
    </div>
  );
}

function ToolSpecificResult({ tool, result }: { tool: GeoToolSlug; result: GeoAuditResult }) {
  const overall = useMemo(
    () => Math.round(result.scores.technicalHealth * 0.25 + result.scores.aiSearchReadiness * 0.45 + result.scores.citationReadiness * 0.30),
    [result],
  );

  if (tool === 'geo-score') {
    return (
      <div className="space-y-6">
        <section className="rounded-2xl border border-border bg-card/50 p-6">
          <div className="flex flex-col items-center gap-6 md:flex-row md:justify-center">
            <ScoreRing score={overall} label="GEO score" />
            <div className="max-w-xl text-center md:text-left">
              <p className="text-sm text-muted-foreground">Transparent BlogPilot diagnostic</p>
              <h2 className="mt-1 text-2xl font-bold">A practical readiness score, not a ranking guarantee</h2>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">25% technical health + 45% AI-search readiness + 30% citation readiness</p>
            </div>
          </div>
        </section>
        <div className="grid gap-4 md:grid-cols-3">
          <section className="rounded-2xl border border-border bg-card/50 p-5 text-center"><ScoreRing score={result.scores.technicalHealth} label="Technical" /></section>
          <section className="rounded-2xl border border-border bg-card/50 p-5 text-center"><ScoreRing score={result.scores.aiSearchReadiness} label="AI search" /></section>
          <section className="rounded-2xl border border-border bg-card/50 p-5 text-center"><ScoreRing score={result.scores.citationReadiness} label="Citations" /></section>
        </div>
      </div>
    );
  }

  if (tool === 'ai-crawler-checker') {
    return (
      <div className="space-y-6">
        <section className="rounded-2xl border border-border bg-card/50 p-6">
          <div className="flex items-center gap-2"><Bot className="h-5 w-5 text-emerald-500" /><h2 className="text-lg font-semibold">AI crawler policy</h2></div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {result.crawl.robots.aiBots.map((bot) => (
              <div key={bot.token} className="rounded-xl border border-border bg-muted/20 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div><h3 className="text-sm font-semibold">{bot.label}</h3><p className="mt-1 text-[11px] text-muted-foreground">{bot.token}</p></div>
                  <StatusPill status={bot.status} />
                </div>
                <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{bot.evidence}</p>
              </div>
            ))}
          </div>
        </section>
        <div className="grid gap-4 md:grid-cols-2">
          <section className="rounded-2xl border border-border bg-card/50 p-5">
            <h3 className="font-semibold">Robots & indexability</h3>
            <p className="mt-2 text-sm text-muted-foreground">{result.crawl.robots.found ? `robots.txt: HTTP ${result.crawl.robots.status}` : 'robots.txt was not reachable.'}</p>
            <div className="mt-3 flex items-center gap-2 text-sm">{result.crawl.indexability.noindex ? <X className="h-4 w-4 text-rose-500" /> : <Check className="h-4 w-4 text-emerald-500" />} {result.crawl.indexability.noindex ? 'Noindex detected' : 'Noindex not detected'}</div>
          </section>
          <section className="rounded-2xl border border-border bg-card/50 p-5">
            <h3 className="font-semibold">Sitemap discovery</h3>
            <p className="mt-2 break-all text-sm text-muted-foreground">{result.crawl.sitemap.found ? result.crawl.sitemap.url : 'No valid XML sitemap discovered.'}</p>
          </section>
        </div>
      </div>
    );
  }

  if (tool === 'entity-consistency') {
    return (
      <div className="space-y-6">
        <section className={`rounded-2xl border p-6 ${result.entity.consistent && result.entity.names.length > 0 ? 'border-emerald-500/20 bg-emerald-500/5' : 'border-amber-500/20 bg-amber-500/5'}`}>
          <div className="flex items-start gap-3">
            {result.entity.consistent && result.entity.names.length > 0 ? <ShieldCheck className="mt-0.5 h-6 w-6 text-emerald-500" /> : <AlertCircle className="mt-0.5 h-6 w-6 text-amber-500" />}
            <div><h2 className="text-lg font-semibold">{result.entity.consistent ? 'Entity signals are consistent' : 'Entity signals need attention'}</h2><p className="mt-1 text-sm text-muted-foreground">{result.entity.names.length ? result.entity.names.join(' · ') : 'No explicit identity name was detected.'}</p></div>
          </div>
        </section>
        <section className="rounded-2xl border border-border bg-card/50 p-6">
          <h2 className="text-lg font-semibold">Observed identity evidence</h2>
          <ul className="mt-4 space-y-2">{result.entity.evidence.map((item, i) => <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground"><Check className="mt-0.5 h-4 w-4 text-primary" />{item}</li>)}</ul>
        </section>
      </div>
    );
  }

  if (tool === 'ai-content-structure') {
    const answerability = result.factors.citation.find((f) => f.name === 'Answerability');
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['Visible words', result.extraction.visibleWords.toLocaleString()],
            ['H1', String(result.extraction.headings.h1.length)],
            ['H2', String(result.extraction.headings.h2.length)],
            ['JSON-LD blocks', String(result.extraction.jsonLdBlocks)],
          ].map(([label, value]) => <div key={label} className="rounded-2xl border border-border bg-card/50 p-5 text-center"><div className="text-2xl font-black tabular-nums">{value}</div><div className="mt-1 text-xs text-muted-foreground">{label}</div></div>)}
        </div>
        <section className="rounded-2xl border border-border bg-card/50 p-6">
          <h2 className="text-lg font-semibold">Content structure signals</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2"><FactorList factors={result.factors.aiSearch} /><FactorList factors={answerability ? [answerability] : []} /></div>
        </section>
        <section className="rounded-2xl border border-border bg-muted/10 p-6">
          <h2 className="text-lg font-semibold">Headings</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {([
              ['H1', result.extraction.headings.h1],
              ['H2', result.extraction.headings.h2],
              ['H3', result.extraction.headings.h3],
            ] as const).map(([level, values]) => (
              <div key={level} className="rounded-xl border border-border bg-card/50 p-4"><h3 className="text-sm font-semibold">{level}</h3><ul className="mt-2 space-y-1">{values.slice(0, 8).map((value, i) => <li key={i} className="text-xs text-muted-foreground">{value}</li>)}</ul></div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  if (tool === 'ai-citation-readiness') {
    return (
      <div className="space-y-6">
        <section className="rounded-2xl border border-border bg-card/50 p-6">
          <div className="flex flex-col items-center gap-5 md:flex-row">
            <ScoreRing score={result.scores.citationReadiness} label="Readiness" />
            <div><h2 className="text-xl font-bold">Citation readiness</h2><p className="mt-2 text-sm leading-relaxed text-muted-foreground">Higher means more of the observable evidence, structure, freshness, and entity signals used by this diagnostic are present</p></div>
          </div>
        </section>
        <section className="rounded-2xl border border-border bg-card/50 p-6"><FactorList factors={result.factors.citation} /></section>
        <section className="rounded-2xl border border-border bg-card/50 p-6"><h2 className="text-lg font-semibold">Evidence snapshot</h2><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[['External references', result.evidence.externalReferences], ['Author signal', result.evidence.hasAuthor ? 'Present' : 'Missing'], ['Dates', result.evidence.hasPublishedDate || result.evidence.hasModifiedDate ? 'Present' : 'Missing'], ['Numbers detected', result.evidence.hasNumbers ? 'Yes' : 'No']].map(([label, value]) => <div key={String(label)} className="rounded-xl border border-border bg-muted/20 p-4"><div className="text-sm font-bold">{String(value)}</div><div className="mt-1 text-xs text-muted-foreground">{String(label)}</div></div>)}</div></section>
      </div>
    );
  }

  if (tool === 'citation-source-checker') {
    return (
      <div className="space-y-6">
        <section className="rounded-2xl border border-border bg-card/50 p-6">
          <div className="flex flex-col items-center gap-5 md:flex-row">
            <ScoreRing score={result.scores.citationReadiness} label="Sources" />
            <div className="min-w-0">
              <h2 className="text-xl font-bold">Source &amp; evidence snapshot</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Observable evidence signals found in the fetched page. This does not score source authority or predict third-party citation decisions</p>
            </div>
          </div>
        </section>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            ['External references', String(result.evidence.externalReferences)],
            ['Citation signals', result.evidence.hasCitations ? 'Present' : 'Missing'],
            ['Author', result.evidence.hasAuthor ? 'Present' : 'Missing'],
            ['Dates', result.evidence.hasPublishedDate || result.evidence.hasModifiedDate ? 'Present' : 'Missing'],
            ['Numbers', result.evidence.hasNumbers ? 'Detected' : 'Not detected'],
          ].map(([label, value]) => (
            <div key={label} className="rounded-2xl border border-border bg-card/50 p-5 text-center">
              <div className="text-lg font-bold">{value}</div>
              <div className="mt-1 text-xs text-muted-foreground">{label}</div>
            </div>
          ))}
        </div>
        <section className="rounded-2xl border border-border bg-card/50 p-6">
          <h2 className="text-lg font-semibold">Evidence factors</h2>
          <div className="mt-4"><FactorList factors={result.factors.citation} /></div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border bg-card/50 p-6">
        <div className="flex flex-col items-center gap-6 md:flex-row">
          <ScoreRing score={overall} label="GEO" />
          <div className="min-w-0 flex-1 text-center md:text-left">
            <p className="break-all text-xs text-muted-foreground"><a href={result.finalUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-foreground">{result.finalUrl}<ExternalLink className="h-3 w-3" /></a></p>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <ScoreRing score={result.scores.technicalHealth} label="Technical" />
              <ScoreRing score={result.scores.aiSearchReadiness} label="AI search" />
              <ScoreRing score={result.scores.citationReadiness} label="Citations" />
            </div>
          </div>
        </div>
      </section>
      <section className="rounded-2xl border border-border bg-card/50 p-6"><div className="flex items-center gap-2"><CircleAlert className="h-5 w-5 text-primary" /><h2 className="text-lg font-semibold">Priority actions</h2></div><div className="mt-4"><AuditIssueList issues={result.actions} /></div></section>
      <section className="rounded-2xl border border-border bg-card/50 p-6"><h2 className="text-lg font-semibold">Page snapshot</h2><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[['HTTP', String(result.http.status)], ['Visible words', result.extraction.visibleWords.toLocaleString()], ['External references', String(result.evidence.externalReferences)], ['Schema blocks', String(result.extraction.jsonLdBlocks)]].map(([label, value]) => <div key={String(label)} className="rounded-xl border border-border bg-muted/20 p-4"><div className="text-lg font-bold">{String(value)}</div><div className="mt-1 text-xs text-muted-foreground">{String(label)}</div></div>)}</div></section>
    </div>
  );
}

export function GeoFreeToolPage({ tool }: { tool: GeoToolSlug }) {
  const config = TOOL_CONFIG[tool];
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<GeoAuditResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { trackToolEvent(tool, 'tool_view'); }, [tool]);

  async function handleSubmit(e?: React.FormEvent) {
    e?.preventDefault();
    const nextUrl = url.trim();
    setError(null);
    setResult(null);
    if (!nextUrl) { setError('Please enter a public page URL.'); return; }

    trackToolEvent(tool, 'tool_run');
    setLoading(true);
    try {
      const res = await fetch('/api/free-tools/geo-tools', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: nextUrl, tool }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data?.error || 'The audit could not be completed.'); return; }
      setResult(data.result);
      trackToolEvent(tool, 'result_generated');
    } catch (err) {
      setError(getErrorMessage(err, 'Network error. Please try again.'));
    } finally { setLoading(false); }
  }

  return (
    <FreeToolLayout>
      <div className="space-y-8">
        <section className="text-center">
          <p className={`text-xs font-medium uppercase tracking-widest ${config.accent}`}>{config.eyebrow}</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">{config.title}</h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">{config.description}</p>
        </section>

        <section className="rounded-2xl border border-border bg-card/50 p-6 backdrop-blur-sm">
          <form onSubmit={handleSubmit} className="space-y-4">
            <label htmlFor={`geo-url-${tool}`} className="text-sm font-medium text-foreground">Public page URL</label>
            <div className="relative">
              <Globe className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input id={`geo-url-${tool}`} type="url" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://yourwebsite.com/page" className="w-full rounded-xl border border-border bg-muted/50 py-3 pl-11 pr-4 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus:border-primary/50 focus:ring-1 focus:ring-primary/20" />
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-muted-foreground">Free public check · no signup required · no claim of guaranteed AI citations</p>
              <button type="submit" disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#123527] px-6 py-3 text-sm font-semibold text-white shadow-lg transition hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-60">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {loading ? 'Analyzing…' : config.cta}
              </button>
            </div>
          </form>
          {error && <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-500/20 bg-rose-500/5 px-4 py-3 text-sm text-rose-600 dark:text-rose-300"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{error}</span></div>}
        </section>

        {loading && !result && <div className="space-y-3">{[1, 2, 3].map((i) => <div key={i} className="shimmer h-20 rounded-2xl border border-border bg-card/50" />)}</div>}
        {result && <ToolSpecificResult tool={tool} result={result} />}
        {result && <ToolResultCTA tool={tool} resultSummary={`BlogPilot diagnostic for ${result.finalUrl}: technical health ${result.scores.technicalHealth}/100, AI-search readiness ${result.scores.aiSearchReadiness}/100, citation readiness ${result.scores.citationReadiness}/100.`} />}
        <ToolFaq faqs={config.faq} />
      </div>
    </FreeToolLayout>
  );
}
