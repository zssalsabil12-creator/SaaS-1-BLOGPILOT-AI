'use client';

import { useState } from 'react';
import { CheckCircle2, CircleAlert, ExternalLink, Link2, Loader2, RotateCcw, ShieldCheck } from 'lucide-react';
import { FreeToolLayout } from '@/components/free-tools/free-tool-layout';
import { ToolResultCTA } from '@/components/free-tools/tool-result-cta';
import { trackToolEvent } from '@/lib/free-tools/tracking';

type AffiliateLinkResult = {
  inputUrl: string;
  hostname: string | null;
  status: number | null;
  statusText: string;
  ok: boolean;
  finalUrl: string | null;
  finalHostname: string | null;
  redirected: boolean;
  trackingParameterNames: string[];
  destinationTrackingParameterNames: string[];
  trackingSignalFound: boolean;
  error?: string;
};

type CheckerResponse = {
  total: number;
  checked: number;
  healthy: number;
  issues: number;
  trackingSignals: number;
  results: AffiliateLinkResult[];
};

function StatusPill({ result }: { result: AffiliateLinkResult }) {
  if (result.ok) {
    return <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
      <CheckCircle2 className="h-3.5 w-3.5" /> HTTP {result.status}
    </span>;
  }
  return <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/20 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
    <CircleAlert className="h-3.5 w-3.5" /> {result.status === null ? result.statusText : 'HTTP ' + result.status}
  </span>;
}

export function AffiliateLinkChecker() {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<CheckerResponse | null>(null);
  const [error, setError] = useState('');

  async function runCheck(event?: React.FormEvent) {
    event?.preventDefault();
    setError('');
    setResults(null);

    const urls = Array.from(new Set(input.split(/\r?\n/).map((value) => value.trim()).filter(Boolean)));
    if (urls.length === 0) {
      setError('Paste at least one affiliate link to check.');
      return;
    }
    if (urls.length > 5) {
      setError('Check up to five links per scan. Remove the extra lines and try again.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/free-tools/affiliate-link-checker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls }),
      });
      const data = await response.json();
      if (!response.ok || !data?.ok) {
        setError(data?.error || 'The link check could not be completed. Please try again.');
        return;
      }
      setResults(data.result as CheckerResponse);
      trackToolEvent('affiliate-link-checker', 'tool_run');
    } catch {
      setError('A network error interrupted the check. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  function reset() {
    setInput('');
    setResults(null);
    setError('');
  }

  return (
    <FreeToolLayout>
      <div className="space-y-8">
        <header className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">Free Affiliate Marketing Tool</p>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-balance sm:text-4xl md:text-5xl">
            Affiliate Link <span className="text-gradient">Checker</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Check up to five affiliate URLs for HTTP status, redirect destinations, and common tracking-parameter hints. Your links are checked on demand and are not saved.
          </p>
        </header>

        <section className="rounded-3xl border border-border bg-card/60 p-5 shadow-sm sm:p-7">
          <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-foreground">Links to inspect</h2>
              <p className="mt-1 text-sm text-muted-foreground">Paste one complete HTTP or HTTPS link per line. Up to five unique URLs per scan.</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" /> Protected URL fetching
            </span>
          </div>

          <form onSubmit={runCheck} className="space-y-4">
            <label htmlFor="affiliate-link-input" className="text-sm font-medium text-foreground">Affiliate URLs</label>
            <textarea
              id="affiliate-link-input"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              rows={6}
              spellCheck={false}
              placeholder={'https://example.com/product?aff_id=your-id\nhttps://partner.example/your-referral-link'}
              className="w-full resize-y rounded-2xl border border-border bg-background px-4 py-3 font-mono text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus:border-primary/50 focus:ring-2 focus:ring-primary/15"
              aria-describedby="affiliate-link-help"
            />
            <p id="affiliate-link-help" className="text-xs leading-5 text-muted-foreground">
              We report response status and the final URL after safe redirects. Tracking parameter names are hints only; their presence does not confirm that a commission will be attributed.
            </p>

            {error && <p role="alert" className="rounded-xl border border-rose-500/20 bg-rose-500/5 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">{error}</p>}

            <div className="flex flex-wrap gap-3">
              <button type="submit" disabled={loading} className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
                {loading ? 'Checking links…' : 'Check affiliate links'}
              </button>
              <button type="button" onClick={reset} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-border bg-background px-4 py-3 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:opacity-50">
                <RotateCcw className="h-4 w-4" /> Reset
              </button>
            </div>
          </form>
        </section>

        {loading && <div className="rounded-2xl border border-border bg-card/50 p-5 text-sm text-muted-foreground" role="status">Checking each destination and validating redirects…</div>}

        {results && (
          <section className="space-y-4" aria-live="polite">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand">Scan summary</p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight text-foreground">Affiliate link report</h2>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-border bg-card/70 p-4"><p className="text-xs text-muted-foreground">Links submitted</p><p className="mt-2 text-2xl font-bold tabular-nums">{results.total}</p></div>
              <div className="rounded-2xl border border-border bg-card/70 p-4"><p className="text-xs text-muted-foreground">Healthy HTTP responses</p><p className="mt-2 text-2xl font-bold tabular-nums">{results.healthy}</p></div>
              <div className="rounded-2xl border border-border bg-card/70 p-4"><p className="text-xs text-muted-foreground">Issues or no response</p><p className="mt-2 text-2xl font-bold tabular-nums">{results.issues}</p></div>
              <div className="rounded-2xl border border-border bg-card/70 p-4"><p className="text-xs text-muted-foreground">Tracking hints found</p><p className="mt-2 text-2xl font-bold tabular-nums">{results.trackingSignals}</p></div>
            </div>

            <div className="space-y-3">
              {results.results.map((item, index) => (
                <article key={item.inputUrl + index} className="rounded-2xl border border-border bg-card/60 p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Link {index + 1}</p>
                      <p className="mt-1 break-all text-sm font-semibold text-foreground">{item.hostname || item.inputUrl}</p>
                    </div>
                    <StatusPill result={item} />
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="rounded-xl bg-muted/30 p-3">
                      <p className="text-xs font-medium text-muted-foreground">Original link</p>
                      <p className="mt-1 break-all text-xs leading-5 text-foreground">{item.inputUrl}</p>
                    </div>
                    <div className="rounded-xl bg-muted/30 p-3">
                      <p className="text-xs font-medium text-muted-foreground">Final destination</p>
                      {item.finalUrl ? (
                        <a href={item.finalUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-start gap-1 break-all text-xs leading-5 text-primary hover:underline">
                          {item.finalUrl} <ExternalLink className="mt-0.5 h-3 w-3 shrink-0" />
                        </a>
                      ) : <p className="mt-1 text-xs leading-5 text-muted-foreground">{item.error || 'No final destination returned.'}</p>}
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2 text-xs">
                    <span className="rounded-full border border-border px-2.5 py-1 text-muted-foreground">
                      {item.redirected ? 'Redirect detected' : 'No redirect detected'}
                    </span>
                    <span className={`rounded-full border px-2.5 py-1 ${item.trackingSignalFound ? 'border-blue-500/20 bg-blue-500/5 text-blue-700 dark:text-blue-300' : 'border-border text-muted-foreground'}`}>
                      {item.trackingSignalFound ? 'Common tracking parameter found' : 'No common query tracking parameter found'}
                    </span>
                  </div>

                  {(item.trackingParameterNames.length > 0 || item.destinationTrackingParameterNames.length > 0) && (
                    <div className="mt-3 space-y-1 text-xs text-muted-foreground">
                      {item.trackingParameterNames.length > 0 && <p>Input parameter names: {item.trackingParameterNames.join(', ')}</p>}
                      {item.destinationTrackingParameterNames.length > 0 && <p>Destination parameter names: {item.destinationTrackingParameterNames.join(', ')}</p>}
                    </div>
                  )}

                  {item.error && item.status !== null && <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">{item.error}</p>}
                  <p className="mt-3 text-[11px] leading-5 text-muted-foreground">
                    A successful HTTP response confirms reachability only. It does not verify the affiliate network, attribution window, account status, or commission eligibility.
                  </p>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
      {results && <ToolResultCTA tool="affiliate-link-checker" resultSummary="Your affiliate URL reachability and redirect report is ready." />}
    </FreeToolLayout>
  );
}
