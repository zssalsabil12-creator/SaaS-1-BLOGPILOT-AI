'use client';

import { useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, Link2, LoaderCircle, RotateCcw, ShieldCheck } from 'lucide-react';
import { FreeToolLayout } from '@/components/free-tools/free-tool-layout';
import { trackToolEvent } from '@/lib/free-tools/tracking';
import {
  getAffiliateLinkSignals,
  MAX_AFFILIATE_LINKS,
  parseAffiliateLinkInput,
} from '@/lib/free-tools/affiliate-link-checker';

interface RedirectHop {
  url: string;
  status: number;
  location?: string;
  type: string;
}
interface RedirectResponse {
  chain: RedirectHop[];
  finalUrl: string;
  totalHops: number;
  hasRedirect: boolean;
}
interface LinkCheck {
  originalUrl: string;
  checking: boolean;
  redirect?: RedirectResponse;
  error?: string;
}
const fieldClass = 'mt-2 w-full rounded-2xl border border-border bg-background px-4 py-3 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus:border-primary/50 focus:ring-2 focus:ring-primary/15';

function isReachable(result: RedirectResponse): boolean {
  const finalStatus = result.chain[result.chain.length - 1]?.status ?? 0;
  return finalStatus >= 200 && finalStatus < 400;
}
function hostLabel(value: string): string {
  try { return new URL(value).hostname; } catch { return value; }
}
function statusLabel(result: RedirectResponse | undefined): string {
  return String(result?.chain[result.chain.length - 1]?.status ?? '—');
}

export function AffiliateLinkChecker() {
  const [rawLinks, setRawLinks] = useState('');
  const [checks, setChecks] = useState<LinkCheck[]>([]);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [acknowledgeTestClick, setAcknowledgeTestClick] = useState(false);

  async function runCheck(url: string): Promise<RedirectResponse> {
    const response = await fetch('/api/free-tools/redirect-checker', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
    const data = await response.json() as RedirectResponse & { error?: string; ok?: boolean };
    if (!response.ok || data.ok === false) {
      throw new Error(data.error || `The server could not check this URL (HTTP ${response.status}).`);
    }
    if (!Array.isArray(data.chain) || data.chain.length === 0 || typeof data.finalUrl !== 'string') {
      throw new Error('The redirect checker returned an incomplete response.');
    }
    return data;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setChecks([]);
    setProgress(0);
    if (!acknowledgeTestClick) {
      setError('Please confirm that test requests may be recorded as affiliate clicks before continuing.');
      return;
    }
    const parsed = parseAffiliateLinkInput(rawLinks);
    if (parsed.invalid.length > 0) {
      setError(`Please correct ${parsed.invalid.length} invalid or unsupported URL line(s) before checking.`);
      return;
    }
    if (parsed.overflow > 0) {
      setError(`This tool checks up to ${MAX_AFFILIATE_LINKS} unique URLs at a time. Remove ${parsed.overflow} extra URL(s) or run another batch.`);
      return;
    }
    if (parsed.urls.length === 0) {
      setError('Paste at least one affiliate URL, with one link per line.');
      return;
    }

    setLoading(true);
    setChecks(parsed.urls.map((originalUrl) => ({ originalUrl, checking: true })));
    let cursor = 0;
    const workers = Array.from({ length: Math.min(2, parsed.urls.length) }, async () => {
      while (cursor < parsed.urls.length) {
        const index = cursor++;
        try {
          const redirect = await runCheck(parsed.urls[index]);
          setChecks((current) => current.map((item, itemIndex) =>
            itemIndex === index ? { ...item, checking: false, redirect } : item,
          ));
        } catch (caught) {
          setChecks((current) => current.map((item, itemIndex) =>
            itemIndex === index ? {
              ...item,
              checking: false,
              error: caught instanceof Error ? caught.message : 'Unable to check this URL.',
            } : item,
          ));
        } finally {
          setProgress((current) => current + 1);
        }
      }
    });

    try {
      await Promise.all(workers);
      trackToolEvent('affiliate-link-checker', 'tool_run');
    } finally {
      setLoading(false);
    }
  }

  function reset() {
    setRawLinks('');
    setChecks([]);
    setError('');
    setProgress(0);
    setAcknowledgeTestClick(false);
    setLoading(false);
  }

  const completed = checks.filter((item) => !item.checking && item.redirect);
  const reachable = completed.filter((item) => item.redirect && isReachable(item.redirect)).length;
  const issues = completed.length - reachable;

  return (
    <FreeToolLayout>
      <div className="space-y-8">
        <header className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">Free Affiliate Marketing Tool</p>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-balance sm:text-4xl md:text-5xl">
            Affiliate Link <span className="text-gradient">Checker</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Check affiliate URLs in batches. Trace redirect chains, inspect final destinations, review HTTPS, and spot common tracking parameters before publishing.
          </p>
        </header>

        <section className="rounded-3xl border border-border bg-card/60 p-5 shadow-sm sm:p-7">
          <div className="mb-5 flex items-center gap-3">
            <div className="rounded-xl bg-primary/10 p-3 text-primary"><Link2 className="h-5 w-5" /></div>
            <div>
              <h2 className="text-lg font-bold text-foreground">Affiliate URLs to check</h2>
              <p className="text-sm text-muted-foreground">Paste up to {MAX_AFFILIATE_LINKS} links, one per line.</p>
            </div>
          </div>
          <form onSubmit={handleSubmit} className="space-y-4">
            <label className="block text-sm font-medium text-foreground" htmlFor="affiliate-link-list">Links</label>
            <textarea
              id="affiliate-link-list"
              value={rawLinks}
              onChange={(event) => setRawLinks(event.target.value)}
              rows={6}
              maxLength={16000}
              placeholder={'https://tracking.example/click?aff_id=123\nhttps://example.com/ref/your-code'}
              className={fieldClass + ' min-h-36 resize-y font-mono text-xs leading-6'}
              disabled={loading}
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs leading-5 text-muted-foreground">Duplicate links are removed. URLs without http:// or https:// are treated as HTTPS.</p>
              <p className="text-xs text-muted-foreground">{rawLinks.length.toLocaleString()} / 16,000 characters</p>
            </div>
            {error && <p role="alert" className="rounded-xl border border-rose-500/20 bg-rose-500/5 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">{error}</p>}
            <label className="flex items-start gap-3 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-xs leading-5 text-muted-foreground">
              <input
                type="checkbox"
                checked={acknowledgeTestClick}
                onChange={(event) => setAcknowledgeTestClick(event.target.checked)}
                disabled={loading}
                className="mt-0.5 h-4 w-4 shrink-0 accent-amber-600"
              />
              <span>
                I understand that checking an affiliate tracking URL sends a real request. Some networks or merchants may record it as a test click or affect attribution/cookie data. I will use test links or accept that possibility before continuing.
              </span>
            </label>
            <div className="flex flex-wrap gap-3">
              <button type="submit" disabled={loading || !rawLinks.trim() || !acknowledgeTestClick} className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-sm transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50">
                {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                {loading ? `Checking ${progress} of ${checks.length}…` : 'Check affiliate links'}
              </button>
              <button type="button" onClick={reset} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-border px-5 py-3 text-sm font-medium text-foreground transition hover:bg-muted disabled:opacity-50">
                <RotateCcw className="h-4 w-4" /> Reset
              </button>
            </div>
          </form>
          <p className="mt-5 rounded-xl border border-blue-500/15 bg-blue-500/5 px-4 py-3 text-xs leading-6 text-muted-foreground">
            Checks use BlogPilot's existing redirect-checking endpoint. URLs are requested only after your confirmation; results are shown in this session and are not saved to your account.
          </p>
        </section>

        {checks.length > 0 && (
          <section className="space-y-4" aria-live="polite">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-border bg-card/60 p-4"><p className="text-xs text-muted-foreground">Links checked</p><p className="mt-1 text-2xl font-bold text-foreground">{completed.length} / {checks.length}</p></div>
              <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4"><p className="text-xs text-muted-foreground">Reachable</p><p className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-300">{reachable}</p></div>
              <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-4"><p className="text-xs text-muted-foreground">Needs review</p><p className="mt-1 text-2xl font-bold text-amber-700 dark:text-amber-300">{issues + checks.filter((item) => item.error).length}</p></div>
            </div>

            <div className="space-y-3">
              {checks.map((item, index) => {
                const result = item.redirect;
                const lastHop = result?.chain[result.chain.length - 1];
                const signals = result ? getAffiliateLinkSignals(item.originalUrl, result.finalUrl, result.chain.map((hop) => hop.url)) : null;
                const warnings: string[] = [];
                if (signals && !signals.originalUsesHttps) warnings.push('The supplied affiliate URL uses HTTP, not HTTPS.');
                if (signals && !signals.finalUsesHttps) warnings.push('The final destination does not use HTTPS.');
                if (signals?.destinationHostChanged) warnings.push('The redirect ends on a different host. Confirm this is the intended merchant destination.');
                if (result && result.totalHops > 3) warnings.push(`Long redirect chain: ${result.totalHops} hops.`);
                if (lastHop && (lastHop.status < 200 || lastHop.status >= 400)) warnings.push(`Final response status ${lastHop.status} needs investigation.`);
                if (signals && !signals.hasCommonTrackingParameter) warnings.push('No common affiliate query parameter was detected. Some programs encode tracking in the URL path or use cookies.');

                return (
                  <article key={item.originalUrl} className="rounded-2xl border border-border bg-card/60 p-4 sm:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-muted-foreground">Link {index + 1}</p>
                        <p className="mt-1 break-all text-sm font-semibold text-foreground">{item.originalUrl}</p>
                      </div>
                      {item.checking ? (
                        <span className="inline-flex items-center gap-2 rounded-full bg-blue-500/10 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300"><LoaderCircle className="h-3.5 w-3.5 animate-spin" /> Checking</span>
                      ) : item.error ? (
                        <span className="inline-flex items-center gap-2 rounded-full bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300"><AlertTriangle className="h-3.5 w-3.5" /> Could not verify</span>
                      ) : result && isReachable(result) ? (
                        <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300"><CheckCircle2 className="h-3.5 w-3.5" /> Reachable · HTTP {statusLabel(result)}</span>
                      ) : (
                        <span className="inline-flex items-center gap-2 rounded-full bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300"><AlertTriangle className="h-3.5 w-3.5" /> Needs review · HTTP {statusLabel(result)}</span>
                      )}
                    </div>

                    {item.error && <p role="alert" className="mt-3 text-sm text-rose-700 dark:text-rose-300">{item.error}</p>}
                    {result && (
                      <div className="mt-4 space-y-3">
                        <div className="rounded-xl bg-muted/50 p-3">
                          <p className="text-xs font-medium text-muted-foreground">Final destination</p>
                          <a href={result.finalUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex max-w-full items-center gap-2 break-all text-sm font-medium text-primary hover:underline">
                            {hostLabel(result.finalUrl)} <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                          </a>
                          <p className="mt-1 break-all text-xs text-muted-foreground">{result.finalUrl}</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <span className="rounded-lg border border-border px-2.5 py-1 text-xs text-muted-foreground">{result.totalHops} redirect hop(s)</span>
                          <span className="rounded-lg border border-border px-2.5 py-1 text-xs text-muted-foreground">{signals?.hasCommonTrackingParameter ? 'Common tracking key found' : 'No common tracking key found'}</span>
                          <span className="rounded-lg border border-border px-2.5 py-1 text-xs text-muted-foreground">{signals?.finalUsesHttps ? 'Final HTTPS' : 'Final HTTP'}</span>
                        </div>
                        {warnings.length > 0 ? (
                          <ul className="space-y-1 text-xs leading-5 text-amber-700 dark:text-amber-300">{warnings.map((warning) => <li key={warning}>• {warning}</li>)}</ul>
                        ) : (
                          <p className="text-xs text-emerald-700 dark:text-emerald-300">No basic reachability or HTTPS warnings were detected. Confirm attribution in your affiliate dashboard.</p>
                        )}
                        {result.chain.length > 1 && (
                          <details className="rounded-xl border border-border px-3 py-2">
                            <summary className="cursor-pointer text-xs font-semibold text-foreground">View redirect chain ({result.chain.length} steps)</summary>
                            <ol className="mt-3 space-y-2">
                              {result.chain.map((hop, hopIndex) => (
                                <li key={`${hop.url}-${hopIndex}`} className="flex min-w-0 gap-3 text-xs">
                                  <span className="shrink-0 rounded-md bg-muted px-2 py-1 font-mono">{hop.status}</span>
                                  <span className="min-w-0 break-all text-muted-foreground">{hop.url}</span>
                                </li>
                              ))}
                            </ol>
                          </details>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        )}

        <section className="rounded-3xl border border-border bg-card/50 p-5 sm:p-7">
          <h2 className="text-lg font-bold text-foreground">What this affiliate link check can tell you</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div><h3 className="text-sm font-semibold text-foreground">Useful checks</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">Whether the URL responds, which redirects it follows, the final host, HTTP status, HTTPS use, and common attribution-style query keys.</p></div>
            <div><h3 className="text-sm font-semibold text-foreground">What it cannot prove</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">It cannot verify cookies, affiliate account status, commissions, geographic eligibility, conversion attribution, or whether a merchant will approve a sale.</p></div>
          </div>
        </section>
      </div>
    </FreeToolLayout>
  );
}
