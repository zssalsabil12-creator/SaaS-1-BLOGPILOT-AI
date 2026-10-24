'use client';

import { useState } from 'react';
import { AlertTriangle, CheckCircle2, CircleHelp, ExternalLink, RefreshCw, Search, ShieldCheck, Sparkles } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { AiSearchAudit, AuditFactor, AuditIssue } from '@/lib/ai-search/auditor';
import type { SiteAiSearchAudit } from '@/lib/ai-search/site-auditor';

const severityClass: Record<AuditIssue['severity'], string> = {
  critical: 'bg-red-500/10 text-red-600 dark:text-red-400',
  high: 'bg-orange-500/10 text-orange-600 dark:text-orange-400',
  medium: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  low: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
  info: 'bg-muted text-muted-foreground',
};

function scoreTone(score: number) {
  if (score >= 80) return 'text-emerald-600 dark:text-emerald-400';
  if (score >= 60) return 'text-amber-600 dark:text-amber-400';
  return 'text-red-600 dark:text-red-400';
}

function FactorList({ factors }: { factors: AuditFactor[] }) {
  return (
    <div className="space-y-2">
      {factors.map((factor) => (
        <div key={factor.name} className="rounded-xl border border-border/70 p-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium">{factor.name}</span>
            <span className="font-mono text-xs text-muted-foreground">{factor.score}/{factor.max}</span>
          </div>
          {factor.evidence.length > 0 && (
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{factor.evidence.join(' ')}</p>
          )}
        </div>
      ))}
    </div>
  );
}

function ScoreCard({ label, value, description }: { label: string; value: number; description: string }) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
            <p className={cn('mt-2 text-4xl font-bold tabular-nums', scoreTone(value))}>{value}</p>
          </div>
          <ShieldCheck className="mt-1 size-5 text-muted-foreground/60" aria-hidden />
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{description}</p>
      </CardContent>
    </Card>
  );
}

function IssueCard({ issue, rank }: { issue: AuditIssue; rank?: number }) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {rank ? <Badge variant="secondary" className="font-mono text-[10px]">#{rank}</Badge> : null}
              <Badge variant="secondary" className={cn('capitalize', severityClass[issue.severity])}>{issue.severity}</Badge>
              <span className="text-[11px] uppercase tracking-wider text-muted-foreground">{issue.area}</span>
            </div>
            <h3 className="mt-2 text-sm font-semibold">{issue.title}</h3>
          </div>
          <Badge variant="outline" className="text-[10px]">{issue.confidence} confidence</Badge>
        </div>
        <div className="mt-4 grid gap-3 lg:grid-cols-4">
          <div><p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Evidence</p><p className="mt-1 text-xs leading-relaxed">{issue.evidence}</p></div>
          <div><p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Why</p><p className="mt-1 text-xs leading-relaxed">{issue.why}</p></div>
          <div><p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Impact</p><p className="mt-1 text-xs leading-relaxed">{issue.impact}</p></div>
          <div><p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Fix</p><p className="mt-1 text-xs leading-relaxed font-medium">{issue.fix}</p></div>
        </div>
      </CardContent>
    </Card>
  );
}

export function AiSearchAuditorPage() {
  const [url, setUrl] = useState('');
  const [mode, setMode] = useState<'page' | 'site'>('site');
  const [audit, setAudit] = useState<AiSearchAudit | null>(null);
  const [siteAudit, setSiteAudit] = useState<SiteAiSearchAudit | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [startedIssues, setStartedIssues] = useState<Record<string, boolean>>({});
  const [workingIssue, setWorkingIssue] = useState<string | null>(null);

  function issueUrl(root: string, path: string): string {
    try {
      return new URL(path, root).toString();
    } catch {
      return root;
    }
  }

  async function startIssueFix(opportunityId: string | null | undefined, issueId: string) {
    if (!opportunityId) {
      setError('Connect this site in BlogPilot to track the fix in the Opportunity Ledger.');
      return;
    }
    setWorkingIssue(issueId);
    setError(null);
    try {
      const response = await fetch('/api/growth/opportunities/' + encodeURIComponent(opportunityId) + '/action', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'start' }),
      });
      const json = await response.json();
      if (!response.ok || !json.ok) throw new Error(json?.error || 'Unable to start this fix.');
      setStartedIssues((current) => ({ ...current, [issueId]: true }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start this fix.');
    } finally {
      setWorkingIssue(null);
    }
  }

  async function runAudit(event?: React.FormEvent) {
    event?.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) {
      setError(mode === 'site' ? 'Enter a site root URL to audit.' : 'Enter a page URL to audit.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const endpoint = mode === 'site'
        ? '/api/growth/ai-search/site-audit'
        : '/api/growth/ai-search/audit';
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(mode === 'site' ? { url: trimmed, maxPages: 12 } : { url: trimmed }),
      });
      const json = await response.json();
      if (!response.ok || !json.ok) throw new Error(json?.error || 'Audit failed.');

      if (mode === 'site') {
        setSiteAudit(json.data as SiteAiSearchAudit);
        setAudit(null);
        setUrl(json.data.root);
      } else {
        setAudit(json.data as AiSearchAudit);
        setSiteAudit(null);
        setUrl(json.data.url);
      }
    } catch (err) {
      setAudit(null);
      setSiteAudit(null);
      setError(err instanceof Error ? err.message : 'Audit failed.');
    } finally {
      setLoading(false);
    }
  }

  function switchMode(next: 'page' | 'site') {
    setMode(next);
    setAudit(null);
    setSiteAudit(null);
    setError(null);
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">AI Search</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">AI Search Auditor</h2>
            <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
              Audit a single page or sample the whole site, then turn repeated findings into a prioritized Action Center.
            </p>
          </div>
          {(audit || siteAudit) ? (
            <Button variant="outline" onClick={() => runAudit()} disabled={loading}>
              <RefreshCw className={cn('mr-2 size-4', loading && 'animate-spin')} /> Re-audit
            </Button>
          ) : null}
        </div>
      </div>

      <Card className="border-dashed">
        <CardContent className="p-5">
          <div className="mb-4 inline-flex rounded-xl border border-border bg-muted/40 p-1" role="tablist" aria-label="Audit scope">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'site'}
              onClick={() => switchMode('site')}
              className={cn('rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors', mode === 'site' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}
            >
              Whole site
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'page'}
              onClick={() => switchMode('page')}
              className={cn('rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors', mode === 'page' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}
            >
              Single page
            </button>
          </div>

          <form onSubmit={runAudit} className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                className="pl-9"
                placeholder={mode === 'site' ? 'https://example.com' : 'https://example.com/page'}
                inputMode="url"
                aria-label={mode === 'site' ? 'Site URL' : 'Page URL'}
              />
            </div>
            <Button type="submit" disabled={loading}>
              <Sparkles className={cn('mr-2 size-4', loading && 'animate-pulse')} />
              {loading ? 'Auditing…' : mode === 'site' ? 'Audit site' : 'Audit page'}
            </Button>
          </form>
          <p className="mt-2 text-[11px] text-muted-foreground">
            {mode === 'site'
              ? 'Samples up to 12 discoverable pages using sitemap/crawl signals, then aggregates repeated issues.'
              : 'Audits the exact URL returned by the server, including robots, sitemap, extraction, entity and citation signals.'}
          </p>
          {error ? <p className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p> : null}
        </CardContent>
      </Card>

      {!audit && !siteAudit && !loading ? (
        <Card>
          <CardContent className="grid gap-4 p-8 text-center sm:grid-cols-3">
            <div><ShieldCheck className="mx-auto size-7 text-muted-foreground/60" /><p className="mt-3 text-sm font-semibold">Crawl & access</p><p className="mt-1 text-xs text-muted-foreground">HTTP, HTTPS, noindex, robots.txt and sitemap.</p></div>
            <div><Sparkles className="mx-auto size-7 text-muted-foreground/60" /><p className="mt-3 text-sm font-semibold">AI readiness</p><p className="mt-1 text-xs text-muted-foreground">Extractability, semantics and entity clarity.</p></div>
            <div><CircleHelp className="mx-auto size-7 text-muted-foreground/60" /><p className="mt-3 text-sm font-semibold">Citation readiness</p><p className="mt-1 text-xs text-muted-foreground">Answerability, evidence and source traceability.</p></div>
          </CardContent>
        </Card>
      ) : null}

      {loading ? (
        <div className="space-y-3" role="status" aria-label="Running AI Search audit">
          {[1, 2, 3].map((item) => <div key={item} className="h-32 animate-pulse rounded-2xl border border-border bg-card/50" />)}
        </div>
      ) : null}

      {mode === 'page' && audit ? (
        <>
          <Card className="border-dashed">
            <CardContent className="flex flex-col gap-2 p-4 text-xs leading-relaxed text-muted-foreground sm:flex-row sm:items-start">
              <CircleHelp className="mt-0.5 size-4 shrink-0" aria-hidden />
              <p>
                These are deterministic readiness signals from the page and public crawler policy. <strong className="text-foreground">Observed AI Visibility is not inferred from these scores.</strong> The current audit reports it as unavailable until actual observation data exists.
              </p>
            </CardContent>
          </Card>

          <div className="grid gap-3 md:grid-cols-3">
            <ScoreCard label="Technical health" value={audit.scores.technicalHealth} description="Transport, indexability, canonical, crawl files and extractable HTML." />
            <ScoreCard label="AI Search readiness" value={audit.scores.aiSearchReadiness} description="Crawl access, indexability, extraction, semantic structure and entity clarity." />
            <ScoreCard label="Citation readiness" value={audit.scores.citationReadiness} description="Answerability, evidence, structure, traceability, freshness and entity context." />
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-sm">AI crawler access</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {audit.crawl.robots.aiBots.map((bot) => (
                  <div key={bot.token} className="rounded-xl border border-border/70 p-3">
                    <div className="flex items-center justify-between gap-3">
                      <div><p className="text-sm font-medium">{bot.label}</p><p className="text-[11px] text-muted-foreground">{bot.token}</p></div>
                      <Badge variant="secondary" className={cn(bot.status === 'blocked' ? severityClass.high : bot.status === 'allowed' ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-muted text-muted-foreground')}>{bot.status}</Badge>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{bot.evidence}</p>
                  </div>
                ))}
                <p className="pt-1 text-[11px] text-muted-foreground">Google-Extended is a robots.txt control token rather than a separate crawler user-agent.</p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-sm">HTTP & crawl signals</CardTitle></CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-border/70 p-3"><p className="text-[10px] uppercase tracking-wider text-muted-foreground">Response</p><p className="mt-1 text-lg font-semibold">HTTP {audit.http.status}</p><p className="text-xs text-muted-foreground">{audit.http.ok ? 'Successful response' : 'Unsuccessful response'}</p></div>
                <div className="rounded-xl border border-border/70 p-3"><p className="text-[10px] uppercase tracking-wider text-muted-foreground">Sitemap</p><p className="mt-1 text-lg font-semibold">{audit.crawl.sitemap.found ? 'Found' : 'Missing'}</p><p className="truncate text-xs text-muted-foreground">{audit.crawl.sitemap.url || 'No valid XML sitemap discovered'}</p></div>
                <div className="rounded-xl border border-border/70 p-3"><p className="text-[10px] uppercase tracking-wider text-muted-foreground">Indexability</p><p className="mt-1 flex items-center gap-1 text-sm font-semibold">{audit.crawl.indexability.noindex ? <AlertTriangle className="size-4 text-red-500" /> : <CheckCircle2 className="size-4 text-emerald-500" />}{audit.crawl.indexability.noindex ? 'noindex detected' : 'no noindex detected'}</p></div>
                <div className="rounded-xl border border-border/70 p-3"><p className="text-[10px] uppercase tracking-wider text-muted-foreground">HTML extraction</p><p className="mt-1 text-lg font-semibold">{audit.extraction.visibleWords.toLocaleString()}</p><p className="text-xs text-muted-foreground">visible words</p></div>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-sm">Technical factors</CardTitle></CardHeader>
              <CardContent><FactorList factors={audit.factors.technical} /></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-sm">AI Search factors</CardTitle></CardHeader>
              <CardContent><FactorList factors={audit.factors.aiSearch} /></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-sm">Citation factors</CardTitle></CardHeader>
              <CardContent><FactorList factors={audit.factors.citation} /></CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
              <div><CardTitle className="text-sm">Action Center</CardTitle><p className="mt-1 text-xs text-muted-foreground">What to fix first, using evidence from this audit.</p></div>
              <Badge variant="secondary">{audit.actions.length} prioritized</Badge>
            </CardHeader>
            <CardContent className="space-y-3">
              {audit.actions.length ? audit.actions.map((issue) => <IssueCard key={issue.id} issue={issue} rank={issue.rank} />) : <p className="text-sm text-muted-foreground">No material issues were detected by this audit.</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-sm">Page & entity evidence</CardTitle></CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Page</p>
                <dl className="mt-2 space-y-2 text-xs">
                  <div><dt className="text-muted-foreground">Title</dt><dd className="font-medium">{audit.extraction.title || 'Not detected'}</dd></div>
                  <div><dt className="text-muted-foreground">Canonical</dt><dd className="break-all font-medium">{audit.extraction.canonical || 'Not detected'}</dd></div>
                  <div><dt className="text-muted-foreground">Schema</dt><dd className="font-medium">{audit.extraction.schemaTypes.length ? audit.extraction.schemaTypes.join(', ') : 'None detected'}</dd></div>
                  <div><dt className="text-muted-foreground">External references</dt><dd className="font-medium">{audit.evidence.externalReferences}</dd></div>
                </dl>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Entity identity</p>
                <p className="mt-2 text-sm font-medium">{audit.entity.names.length ? audit.entity.names.join(' · ') : 'Not explicitly identified'}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{audit.entity.evidence.join(' ')}</p>
              </div>
            </CardContent>
          </Card>
        </>
      ) : null}

      {mode === 'site' && siteAudit ? (
        <>
          <Card className="border-dashed">
            <CardContent className="flex flex-col gap-2 p-4 text-xs leading-relaxed text-muted-foreground sm:flex-row sm:items-start">
              <CircleHelp className="mt-0.5 size-4 shrink-0" aria-hidden />
              <p>
                Site scores are averages of the audited sample. They describe technical and citation readiness signals, not observed AI citation or ranking performance. Actual AI referrals remain a separate measured data stream.
              </p>
            </CardContent>
          </Card>

          <div className="grid gap-3 md:grid-cols-3">
            <ScoreCard label="Technical health" value={siteAudit.scores.technicalHealth ?? 0} description="Average across the sampled pages: transport, indexability, canonical, crawl files and extraction." />
            <ScoreCard label="AI Search readiness" value={siteAudit.scores.aiSearchReadiness ?? 0} description="Average crawl access, extractability, semantic structure and entity clarity." />
            <ScoreCard label="Citation readiness" value={siteAudit.scores.citationReadiness ?? 0} description="Average answerability, evidence, structure, source traceability and freshness." />
          </div>

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
              <div>
                <CardTitle className="text-sm">Site health snapshot</CardTitle>
                <p className="mt-1 text-xs text-muted-foreground">{siteAudit.crawl.auditedPages} of {siteAudit.crawl.discoveredPages} discovered pages audited · {siteAudit.crawl.coverage}% coverage · source: {siteAudit.crawl.source}</p>
              </div>
              <Badge variant="secondary">{siteAudit.topActions.length} prioritized actions</Badge>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ['noindex', siteAudit.siteSignals.noindexPages],
                ['missing canonical', siteAudit.siteSignals.missingCanonicalPages],
                ['missing schema', siteAudit.siteSignals.missingSchemaPages],
                ['weak evidence', siteAudit.siteSignals.weakEvidencePages],
                ['thin pages', siteAudit.siteSignals.thinPages],
                ['AI crawler blocks', siteAudit.siteSignals.aiBlockedPages],
              ].map(([label, value]) => (
                <div key={String(label)} className="rounded-xl border border-border/70 p-3">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
                  <p className={cn('mt-1 text-2xl font-bold tabular-nums', Number(value) > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400')}>{value}</p>
                  <p className="text-[11px] text-muted-foreground">affected sampled pages</p>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Site entity identity</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary" className={siteAudit.siteSignals.identityConsistent ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : severityClass.high}>
                  {siteAudit.siteSignals.identityConsistent ? 'consistent' : 'conflict detected'}
                </Badge>
                {siteAudit.siteSignals.identityNames.map((name) => <Badge key={name} variant="outline">{name}</Badge>)}
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {siteAudit.siteSignals.identityNames.length ? 'Entity names observed across the audited sample.' : 'No stable site/entity name was observed in the sampled pages.'}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
              <div>
                <CardTitle className="text-sm">Action Center</CardTitle>
                <p className="mt-1 text-xs text-muted-foreground">Fix starts the existing Opportunity Ledger workflow. Open visits an affected page; Recheck verifies the issue again.</p>
              </div>
              <Badge variant="secondary">{siteAudit.topActions.length} prioritized</Badge>
            </CardHeader>
            <CardContent className="space-y-3">
              {siteAudit.workflow?.resolved.length ? (
                <div className="flex items-start gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <p><strong>{siteAudit.workflow.resolved.length}</strong> issue(s) disappeared on this recheck and were removed from the active site queue.</p>
                </div>
              ) : null}
              {!siteAudit.workflow?.persisted ? (
                <div className="rounded-xl border border-border/70 bg-muted/30 p-3 text-xs leading-relaxed text-muted-foreground">
                  This URL is not matched to a connected site, so the audit stays standalone. Connect the site to track Fix / Recheck state in the Opportunity Ledger.
                </div>
              ) : null}
              {siteAudit.topActions.length
                ? siteAudit.topActions.map((issue) => {
                    const firstPath = issue.paths[0] ?? '/';
                    const target = issueUrl(siteAudit.root, firstPath);
                    const status = issue.opportunityStatus ?? null;
                    const inProgress = startedIssues[issue.id] === true || status === 'IN_PROGRESS';
                    const completed = status === 'COMPLETED';
                    const dismissed = status === 'DISMISSED';
                    const busy = workingIssue === issue.id;
                    const canStart = Boolean(issue.opportunityId) && !inProgress && !completed && !dismissed;
                    return (
                      <Card key={issue.id}>
                        <CardContent className="p-5">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex items-center gap-2">
                              <Badge variant="secondary" className="font-mono text-[10px]">#{issue.rank}</Badge>
                              <Badge variant="secondary" className={severityClass[issue.severity]}>{issue.severity}</Badge>
                              <span className="text-[11px] uppercase tracking-wider text-muted-foreground">{issue.affectedPages} pages</span>
                            </div>
                            <Badge variant="outline" className="text-[10px]">{completed ? 'completed' : dismissed ? 'dismissed' : inProgress ? 'in progress' : issue.confidence + ' confidence'}</Badge>
                          </div>
                          <h3 className="mt-2 text-sm font-semibold">{issue.title}</h3>
                          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{issue.evidence}</p>
                          <div className="mt-3 grid gap-3 sm:grid-cols-2">
                            <div><p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Why</p><p className="mt-1 text-xs leading-relaxed">{issue.why}</p></div>
                            <div><p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Fix</p><p className="mt-1 text-xs leading-relaxed font-medium">{issue.fix}</p></div>
                          </div>
                          {issue.paths.length ? <p className="mt-3 truncate text-[11px] text-muted-foreground">Sample paths: {issue.paths.join(' · ')}</p> : null}
                          <div className="mt-4 flex flex-wrap gap-2">
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => startIssueFix(issue.opportunityId, issue.id)}
                              disabled={busy || !canStart}
                            >
                              {busy ? <RefreshCw className="mr-2 size-3.5 animate-spin" /> : <CheckCircle2 className="mr-2 size-3.5" />}
                              {completed ? 'Completed' : dismissed ? 'Dismissed' : inProgress ? 'Fix in progress' : 'Fix'}
                            </Button>
                            <Button asChild type="button" size="sm" variant="outline">
                              <a href={target} target="_blank" rel="noreferrer">
                                <ExternalLink className="mr-2 size-3.5" /> Open
                              </a>
                            </Button>
                            <Button type="button" size="sm" variant="outline" onClick={() => runAudit()} disabled={loading}>
                              <RefreshCw className="mr-2 size-3.5" /> Recheck
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })
                : <p className="text-sm text-muted-foreground">No recurring material issues were detected in the sampled pages.</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-sm">Audited page ledger</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {siteAudit.pages.map((page) => (
                <div key={page.path} className="grid gap-2 rounded-xl border border-border/70 p-3 sm:grid-cols-[minmax(0,1fr)_110px_110px_110px] sm:items-center">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{page.title || page.path}</p>
                    <p className="truncate text-[11px] text-muted-foreground">{page.path}</p>
                  </div>
                  <div><p className="text-[10px] uppercase tracking-wider text-muted-foreground">Technical</p><p className={cn('text-sm font-semibold', page.technicalHealth === null ? 'text-muted-foreground' : scoreTone(page.technicalHealth))}>{page.technicalHealth ?? '—'}</p></div>
                  <div><p className="text-[10px] uppercase tracking-wider text-muted-foreground">AI Search</p><p className={cn('text-sm font-semibold', page.aiSearchReadiness === null ? 'text-muted-foreground' : scoreTone(page.aiSearchReadiness))}>{page.aiSearchReadiness ?? '—'}</p></div>
                  <div><p className="text-[10px] uppercase tracking-wider text-muted-foreground">Issues</p><p className={cn('text-sm font-semibold', page.issueCount ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400')}>{page.issueCount}</p></div>
                </div>
              ))}
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
