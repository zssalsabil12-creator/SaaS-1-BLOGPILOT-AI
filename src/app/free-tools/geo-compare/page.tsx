'use client';

import { useState } from 'react';
import { BarChart3, Loader2, Scale } from 'lucide-react';
import { FreeToolLayout } from '@/components/free-tools/free-tool-layout';
import { ToolFaq, ToolResultCTA } from '@/components/free-tools/tool-result-cta';
import { compareGeoAudits, type GeoComparisonResult } from '@/lib/free-tools/geo-compare';
import type { AiSearchAudit } from '@/lib/ai-search/auditor';
import { trackToolEvent } from '@/lib/free-tools/tracking';

export default function GeoComparePage() {
  const [urlA, setUrlA] = useState('');
  const [urlB, setUrlB] = useState('');
  const [result, setResult] = useState<GeoComparisonResult | null>(null);
  const [audits, setAudits] = useState<{ a: AiSearchAudit; b: AiSearchAudit } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function compare() {
    setError('');
    setResult(null);
    setAudits(null);
    const urls = [urlA.trim(), urlB.trim()];
    if (!urls[0] || !urls[1]) {
      setError('Enter two public URLs.');
      return;
    }
    if (!urls.every((url) => /^https?:\/\//i.test(url))) {
      setError('Both URLs must start with http:// or https://.');
      return;
    }
    if (urls[0] === urls[1]) {
      setError('Use two different URLs so the comparison is meaningful.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/free-tools/geo-compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
        pageA?: AiSearchAudit;
        pageB?: AiSearchAudit;
      };
      if (!response.ok || !payload.ok || !payload.pageA || !payload.pageB) {
        throw new Error(payload.error || 'The comparison could not be completed.');
      }
      setAudits({ a: payload.pageA, b: payload.pageB });
      setResult(compareGeoAudits(payload.pageA, payload.pageB));
      trackToolEvent('geo-compare', 'tool_run');
    } catch (err) {
      setError(err instanceof Error ? err.message: 'The comparison could not be completed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <FreeToolLayout>
      <div className="space-y-8">
        <section className="text-center">
          <p className="text-xs font-medium uppercase tracking-widest text-cyan-600 dark:text-cyan-300">GEO / Page Comparison</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">GEO Page Comparison</h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Compare two public pages across technical health, AI-search readiness, citation readiness, and observable evidence signals
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card/50 p-6">
          <div className="grid gap-4 md:grid-cols-2">
            <UrlField label="Page A" value={urlA} onChange={setUrlA} placeholder="https://example.com/your-page" />
            <UrlField label="Page B" value={urlB} onChange={setUrlB} placeholder="https://example.com/other-page" />
          </div>
          {error && <p className="mt-4 rounded-xl border border-rose-500/20 bg-rose-500/5 px-4 py-3 text-sm text-rose-600 dark:text-rose-300">{error}</p>}
          <button
            type="button"
            onClick={compare}
            disabled={loading}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#123527] px-6 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Scale className="h-4 w-4" />}
            {loading ? 'Comparing pages...' : 'Compare GEO signals'}
          </button>
          <p className="mt-3 text-xs text-muted-foreground">Both URLs use the same deterministic BlogPilot audit engine and existing SSRF protections</p>
        </section>

        {result && audits && (
          <div className="space-y-6">
            <section className="rounded-2xl border border-border bg-card/50 p-6">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-primary" />
                <h2 className="text-lg font-semibold">Score comparison</h2>
              </div>
              <div className="mt-5 grid gap-4 md:grid-cols-3">
                {result.overall.map((item) => (
                  <ScoreCard key={item.name} title={item.name} a={item.scoreA} b={item.scoreB} />
                ))}
              </div>
              <div className="mt-5 rounded-xl border border-border bg-muted/20 p-4 text-sm">
                {result.summary.map((line) => <p key={line} className="mt-1 first:mt-0 text-muted-foreground">{line}</p>)}
              </div>
            </section>

            <section className="rounded-2xl border border-border bg-card/50 p-6">
              <h2 className="text-lg font-semibold">Page snapshots</h2>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <PageSnapshot label="Page A" audit={audits.a} />
                <PageSnapshot label="Page B" audit={audits.b} />
              </div>
            </section>

            <section className="rounded-2xl border border-border bg-card/50 p-6">
              <h2 className="text-lg font-semibold">Highest-priority observable gaps</h2>
              <div className="mt-4 space-y-3">
                {result.differentiators.map((item) => (
                  <div key={item.page + item.area + item.title} className="rounded-xl border border-border bg-muted/20 p-4">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      <span>Page {item.page}</span>
                      <span>·</span>
                      <span>{item.area}</span>
                      <span className="ml-auto rounded-full border border-border px-2 py-0.5">{item.severity}</span>
                    </div>
                    <h3 className="mt-2 text-sm font-semibold">{item.title}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{item.fix}</p>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-cyan-500/20 bg-cyan-500/5 p-5 text-sm">
              <p className="font-semibold text-foreground">Use the comparison as a gap map</p>
              <p className="mt-1 text-muted-foreground">A stronger diagnostic profile does not guarantee better rankings or AI citations. Improve the underlying signals instead of copying another publisher</p>
            </section>

            <ToolResultCTA
              tool="geo-compare"
              resultSummary={'Page A ' + result.scoreAverages.a + '/100 vs Page B ' + result.scoreAverages.b + '/100 on BlogPilot weighted GEO readiness.'}
            />
          </div>
        )}

        <ToolFaq faqs={[
          { q: 'Can I compare my page with a competitor?', a: 'Yes, when the other page is publicly fetchable. The comparison uses observable page signals and does not access private ranking data.' },
          { q: 'Does the higher score mean that page will be cited?', a: 'No. The comparison is diagnostic only. Retrieval and citation decisions depend on systems and signals that this tool does not observe.' },
          { q: 'Should I copy the stronger page?', a: 'No. Use the gaps as a checklist for improving your own answers, structure, entities, and evidence.' },
        ]} />
      </div>
    </FreeToolLayout>
  );
}

function UrlField({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (value: string) => void; placeholder: string }) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        inputMode="url"
        className="mt-2 w-full rounded-xl border border-border bg-background px-3 py-3 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/20"
      />
    </label>
  );
}

function ScoreCard({ title, a, b }: { title: string; a: number; b: number }) {
  return (
    <div className="rounded-xl border border-border bg-muted/20 p-4">
      <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <MiniScore label="A" score={a} />
        <MiniScore label="B" score={b} />
      </div>
    </div>
  );
}

function MiniScore({ label, score }: { label: string; score: number }) {
  return (
    <div className="rounded-lg border border-border bg-background p-3 text-center">
      <div className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Page {label}</div>
      <div className="mt-1 text-2xl font-black tabular-nums">{score}</div>
    </div>
  );
}

function PageSnapshot({ label, audit }: { label: string; audit: AiSearchAudit }) {
  const facts = [
    ['Title', audit.extraction.title || 'Not detected'],
    ['Visible words', audit.extraction.visibleWords.toLocaleString()],
    ['Schema blocks', String(audit.extraction.jsonLdBlocks)],
    ['External references', String(audit.evidence.externalReferences)],
    ['Entity consistent', audit.entity.consistent ? 'Yes' : 'Review'],
  ];
  return (
    <div className="rounded-xl border border-border bg-muted/20 p-4">
      <h3 className="text-sm font-semibold">{label}</h3>
      <a href={audit.finalUrl} target="_blank" rel="noreferrer" className="mt-2 block truncate text-xs text-primary hover:underline">{audit.finalUrl}</a>
      <dl className="mt-4 space-y-2">
        {facts.map(([name, value]) => (
          <div key={name} className="flex items-center justify-between gap-3 text-xs">
            <dt className="text-muted-foreground">{name}</dt>
            <dd className="max-w-[70%] truncate text-right font-medium text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
