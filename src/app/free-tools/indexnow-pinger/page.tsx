'use client';

import React, { useState } from 'react';
import { FreeToolLayout } from '@/components/free-tools/free-tool-layout';
import { ToolResultCTA } from '@/components/free-tools/tool-result-cta';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';
import {
  Megaphone,
  Loader2,
  AlertTriangle,
  RotateCcw,
  Send,
  KeyRound,
  FileText,
  CircleCheck,
  AlertCircle,
  Globe,
  Copy,
  Check,
} from 'lucide-react';

interface IndexNowResult {
  url: string;
  host: string;
  key: string;
  keyLocation: string;
  keyVerified: boolean;
  submitted: boolean;
  httpStatus: number | null;
  message: string;
  keyFileContent: string;
  urlList: string[];
  recommendations: string[];
}

export default function IndexNowPingerPage() {
  const [url, setUrl] = useState('');
  const [key, setKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<IndexNowResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleSubmit(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setError(null);
    setResult(null);
    if (!url.trim()) { setError('Please enter a URL to ping.'); return; }
    setLoading(true);
    try {
      const res = await fetch('/api/free-tools/indexnow-pinger', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(key.trim() ? { url: url.trim(), key: key.trim() } : { url: url.trim() }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data?.error || 'Ping failed.'); return; }
      setResult(data.result);
    } catch (err) {
      setError(getErrorMessage(err, 'Network error. Please try again.'));
    } finally { setLoading(false); }
  }

  function reset() { setUrl(''); setKey(''); setResult(null); setError(null); }

  async function copyKey() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.keyFileContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* ignore */ }
  }

  const statusColor = result?.submitted ? 'text-emerald-400' : result?.keyVerified ? 'text-amber-400' : 'text-sky-400';

  return (
    <FreeToolLayout>
      <div className="space-y-8">
        <section className="text-center">
          <p className="text-xs font-medium uppercase tracking-widest text-blue-400">Technical SEO</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
            IndexNow URL <span className="text-gradient">Submitter &amp; Pinger</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Submit URL updates to search engines that support IndexNow. A successful submission sends a notification; it does not guarantee crawling, indexing, or a fixed response time.
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card/50 p-6 backdrop-blur-sm">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="inp-url" className="text-sm font-medium text-foreground">URL to Submit</label>
              <div className="relative mt-2">
                <Globe className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="inp-url"
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://yourwebsite.com/new-article"
                  className="w-full rounded-xl border border-border bg-muted/50 py-3 pl-11 pr-4 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus:border-blue-400/50 focus:ring-1 focus:ring-blue-400/30"
                />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">A fresh key is generated automatically if you do not have one</p>
            </div>
            <div>
              <label htmlFor="inp-key" className="text-sm font-medium text-foreground">Existing IndexNow Key (optional)</label>
              <div className="relative mt-2">
                <KeyRound className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="inp-key"
                  type="text"
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                  placeholder="Paste your key if you already host one (e.g. from a plugin)"
                  className="w-full rounded-xl border border-border bg-muted/50 py-3 pl-11 pr-4 text-sm text-foreground placeholder:text-muted-foreground outline-none transition focus:border-blue-400/50 focus:ring-1 focus:ring-blue-400/30"
                />
              </div>
            </div>
            <div className="flex items-center justify-between">
              <button type="submit" disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#123527] px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-brand/25 transition hover:shadow-brand/45 disabled:cursor-not-allowed disabled:opacity-60">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {loading ? 'Submitting…' : 'Ping IndexNow'}
              </button>
              {result && (
                <button type="button" onClick={reset} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
                  <RotateCcw className="h-3.5 w-3.5" /> New ping
                </button>
              )}
            </div>
          </form>

          {error && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-500/20 bg-rose-500/5 px-4 py-3 text-sm text-rose-600 dark:text-rose-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </section>

        {loading && !result && (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => <div key={i} className="shimmer h-20 rounded-2xl border border-border bg-card/50" />)}
          </div>
        )}

        {result && (
          <div className="space-y-6">
            <section className="rounded-2xl border border-border bg-card/50 p-6">
              <div className="flex items-start gap-3">
                {result.submitted ? <CircleCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" /> : <AlertCircle className={`mt-0.5 h-5 w-5 shrink-0 ${statusColor}`} />}
                <div className="min-w-0 flex-1">
                  <p className={`text-lg font-semibold ${statusColor}`}>{result.message}</p>
                  <p className="mt-1 break-all text-xs text-muted-foreground">{result.keyLocation}</p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  ['Host', result.host],
                  ['Key verified', result.keyVerified ? 'Yes' : 'No'],
                  ['Submitted', result.submitted ? 'Yes' : 'No'],
                  ['HTTP', result.httpStatus !== null ? String(result.httpStatus) : '—'],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-xl border border-border bg-muted/20 p-2.5 text-center">
                    <p className="text-lg font-bold tabular-nums text-foreground">{v}</p>
                    <p className="text-[10px] text-muted-foreground">{k}</p>
                  </div>
                ))}
              </div>
            </section>

            {!result.submitted && (
              <section className="rounded-2xl border border-sky-400/20 bg-sky-400/5 p-6">
                <div className="flex items-center gap-2">
                  <FileText className="h-5 w-5 text-sky-300" />
                  <h2 className="text-lg font-semibold text-foreground">Your key file (host this file)</h2>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Upload this file so it loads at the key location URL above. The file content must be exactly the key — nothing else, not even a newline
                </p>
                <div className="mt-4 flex items-center justify-between rounded-xl border border-border bg-muted/30 px-4 py-3">
                  <code className="select-all text-sm font-mono text-cyan-300">{result.keyFileContent}</code>
                  <button type="button" onClick={copyKey} className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground">
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  Re-run this tool after hosting the file — with your key pasted into the field above — and the URL will be submitted in one click
                </p>
              </section>
            )}

            <section className="rounded-2xl border border-blue-400/20 bg-blue-400/5 p-6">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-blue-300" />
                <h2 className="text-lg font-semibold text-foreground">Next steps</h2>
              </div>
              <ul className="mt-4 space-y-2">
                {result.recommendations.map((r, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" />
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </div>

      {result && (
        <ToolResultCTA tool="indexnow-pinger" resultSummary={`Your IndexNow Pinger result is ready — review the breakdown above, then take the next step.`} />
      )}
    </FreeToolLayout>
  );
}