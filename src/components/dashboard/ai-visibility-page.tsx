'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Loader2, Eye, Sparkles, ListPlus, FlaskConical, ExternalLink } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/lib/store';
import { PageHeader, IntelligenceLoopBreadCrumb } from './dashboard-primitives';

interface ReadinessFactor { name: string; value: number; max: number; evidence: string[] }
interface ReadinessItem {
  articleId: string; title: string; score: number; confidence: 'high' | 'medium' | 'low';
  factors: ReadinessFactor[]; limitations: string[]; trustLevel: string; citationCandidates: string[];
}
interface ReferralSource {
  sourceId: string; label: string; clicks: number; articleIds: string[];
  verified: Array<{ currency: string; cents: number }>;
}
interface Referrals {
  hasData: boolean; totalClicks: number; classifiedAiClicks: number;
  missingReferrerClicks: number; bySource: ReferralSource[];
}
interface Summary {
  readiness: { items: ReadinessItem[]; avgScore: number | null; trustLevel: string };
  referrals: Referrals;
  openOpportunities: number;
}
interface Rival { domain: string; keyword: string; position: number | null; title: string | null; url: string; hasFaq: boolean; hasTable: boolean; hasComparison: boolean; wordCount: number | null; freshnessYear: number | null; commercialIntent: string | null; capturedAt: string }
interface ArticleDetail {
  article: { id: string; title: string; status: string; targetKeyword: string | null };
  readiness: ReadinessItem & { score: number };
  evidenceQuality: { score: number; level: string; notes: string[] };
  externalReferences: string[];
  competitors: Rival[];
  revenue: { verifiedCents: number; clicks30d: number };
  referrals: Referrals;
  monetizationHealth: { score: number; needsAttention: boolean };
}

const LIMITATION = 'Readiness is a structural signal from your own content — not a measurement of AI citations, rankings, or traffic. We never scrape AI answers.';

function scoreTone(score: number): string {
  if (score >= 70) return 'bg-emerald-500/10 text-emerald-400';
  if (score >= 55) return 'bg-amber-500/10 text-amber-400';
  return 'bg-red-500/10 text-red-400';
}

function fmtMoney(cents: number, currency: string): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 2 }).format(cents / 100);
}

export function AiVisibilityPage() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<ArticleDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [explanation, setExplanation] = useState<{ summary: string; whatToImprove: string[]; aiPowered: boolean } | null>(null);
  const [explaining, setExplaining] = useState(false);
  const [preview, setPreview] = useState<{ action: string; markdown: string } | null>(null);
  const [applying, setApplying] = useState<string | null>(null);
  const [appliedMsg, setAppliedMsg] = useState<string | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/growth/ai-visibility', { signal });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Failed to assess');
      setSummary(json.data as Summary);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Failed to assess');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const c = new AbortController();
    load(c.signal);
    return () => c.abort();
  }, [load]);

  const openArticle = useCallback(async (articleId: string) => {
    setDetail(null);
    setExplanation(null);
    setPreview(null);
    setAppliedMsg(null);
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/growth/ai-visibility/article/${articleId}`);
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Failed to load article');
      setDetail(json.data as ArticleDetail);
    } catch (err) {
      setDetail(null);
      setAppliedMsg(err instanceof Error ? err.message : 'Failed to load article');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  // Deep link: open one article's detail (?tab=ai-visibility&article=<id>).
  const deepLinked = useRef(false);
  useEffect(() => {
    if (deepLinked.current || loading) return;
    try {
      const articleId = useAppStore.getState().consumeParams().article;
      if (articleId) {
        deepLinked.current = true;
        openArticle(articleId);
      }
    } catch { /* params unavailable */ }
  }, [loading, openArticle]);

  const explain = useCallback(async (articleId: string) => {
    setExplaining(true);
    setExplanation(null);
    try {
      const res = await fetch('/api/growth/ai-visibility/explain', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ kind: 'readiness', articleId }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Explanation failed');
      setExplanation({ summary: json.data.summary, whatToImprove: json.data.whatToImprove ?? [], aiPowered: !!json.data.aiPowered });
    } catch (err) {
      setExplanation({ summary: err instanceof Error ? err.message : 'Explanation failed', whatToImprove: [], aiPowered: false });
    } finally {
      setExplaining(false);
    }
  }, []);

  const requestPreview = useCallback(async (articleId: string, action: 'add-faq' | 'add-takeaways') => {
    setApplying(action);
    setPreview(null);
    setAppliedMsg(null);
    try {
      const res = await fetch('/api/growth/ai-visibility/apply', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ articleId, action, preview: true }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Preview unavailable');
      setPreview({ action, markdown: json.data.preview.markdown as string });
    } catch (err) {
      // 409 = honest refusal (nothing extractable) — surfaced as a message, not a crash.
      setAppliedMsg(err instanceof Error ? err.message : 'Preview unavailable');
    } finally {
      setApplying(null);
    }
  }, []);

  const confirmApply = useCallback(async (articleId: string) => {
    if (!preview) return;
    setApplying(`confirm:${preview.action}`);
    setAppliedMsg(null);
    try {
      const res = await fetch('/api/growth/ai-visibility/apply', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ articleId, action: preview.action }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Apply failed');
      setAppliedMsg(`Applied “${preview.action}” — snapshot v${json.data.version} kept for rollback.`);
      setPreview(null);
      await openArticle(articleId);
      await load();
    } catch (err) {
      setAppliedMsg(err instanceof Error ? err.message : 'Apply failed');
    } finally {
      setApplying(null);
    }
  }, [preview, openArticle, load]);

  const items = summary?.readiness.items ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        kicker="AI Visibility"
        title="AI visibility & citations"
        description="Measure → Explain → Act. Citation readiness from your real content structure."
        action={
          <div className="flex items-center gap-2">
            {summary && summary.openOpportunities > 0 && (
              <Badge variant="secondary" className="bg-sky-500/10 text-sky-400">
                {summary.openOpportunities} open citation {summary.openOpportunities === 1 ? 'gap' : 'gaps'} in Opportunities
              </Badge>
            )}
            <Button variant="outline" size="sm" onClick={() => load()} disabled={loading}>
              {loading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Eye className="mr-2 size-4" />} Re-assess
            </Button>
          </div>
        }
      />
      <IntelligenceLoopBreadCrumb activeStep="optimize" />

      {/* Permanent honesty banner */}
      <Card className="border-dashed"><CardContent className="p-4 text-xs leading-relaxed text-muted-foreground">
        <span className="font-semibold text-foreground/80">How to read this page. </span>{LIMITATION}
        <span className="ml-1 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">trust: READINESS_SIGNAL</span>
      </CardContent></Card>

      {loading ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-32 animate-pulse rounded-2xl border border-border bg-card/40" />)}</div>
      ) : error ? (
        <Card><CardContent className="p-5 text-sm text-red-400">{error}</CardContent></Card>
      ) : !summary ? null : (
        <>
          {/* Summary strip */}
          <div className="grid gap-3 sm:grid-cols-3">
            <Card><CardContent className="p-5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Avg readiness</p>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-3xl font-bold tabular-nums">{summary.readiness.avgScore ?? '—'}</span>
                <span className="text-sm text-muted-foreground">/100 · {items.length} articles</span>
              </div>
            </CardContent></Card>
            <Card><CardContent className="p-5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Observed AI referrals · 90d</p>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-3xl font-bold tabular-nums">{summary.referrals.classifiedAiClicks}</span>
                <span className="text-sm text-muted-foreground">clicks from {summary.referrals.bySource.length} AI sources</span>
              </div>
              {summary.referrals.missingReferrerClicks > 0 && (
                <p className="mt-1 text-[11px] text-muted-foreground">{summary.referrals.missingReferrerClicks} clicks carry no referrer — unattributable, not AI.</p>
              )}
            </CardContent></Card>
            <Card><CardContent className="p-5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Citation gaps</p>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-3xl font-bold tabular-nums">{summary.openOpportunities}</span>
                <span className="text-sm text-muted-foreground">open in the Opportunities queue</span>
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">Gaps persist as queue rows — snooze, dismiss, or execute them there.</p>
            </CardContent></Card>
          </div>

          {/* Referrals */}
          {summary.referrals.hasData && (
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">Where AI-driven clicks landed</CardTitle></CardHeader>
              <CardContent className="space-y-2 p-5 pt-0">
                {summary.referrals.bySource.map((s) => (
                  <div key={s.sourceId} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 px-3 py-2 text-xs">
                    <span className="font-medium">{s.label}</span>
                    <span className="text-muted-foreground">
                      {s.clicks} clicks · {s.articleIds.length} {s.articleIds.length === 1 ? 'article' : 'articles'}
                      {s.verified.map((v) => ` · ${fmtMoney(v.cents, v.currency)} verified (${v.currency})`).join('')}
                    </span>
                  </div>
                ))}
                <p className="text-[11px] text-muted-foreground/70">Only clicks whose referrer host is a known AI assistant are counted. Verified revenue overlaps the same article + campaign — it is attributed, never estimated.</p>
              </CardContent>
            </Card>
          )}

          {/* Article list */}
          {items.length === 0 ? (
            <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">No published articles yet — publish first, then measure citation readiness.</CardContent></Card>
          ) : (
            <div className="space-y-3">
              {items.slice(0, 30).map((a) => {
                const weakest = [...a.factors].sort((x, y) => x.value - y.value)[0];
                return (
                  <Card key={a.articleId}><CardContent className="p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="min-w-0 flex-1 truncate text-sm font-semibold">{a.title}</p>
                      <div className="flex items-center gap-2">
                        <Badge variant="secondary" className="font-mono text-[10px]">READINESS_SIGNAL</Badge>
                        <Badge variant="secondary" className={cn('shrink-0 tabular-nums', scoreTone(a.score))}>{a.score}/100</Badge>
                      </div>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">Weakest: {weakest.name} ({weakest.value}/100) · {a.confidence} confidence</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={() => openArticle(a.articleId)}>Details & actions</Button>
                      <Button size="sm" variant="ghost" onClick={() => { openArticle(a.articleId); explain(a.articleId); }}>
                        <Sparkles className="mr-1.5 size-3.5" /> Explain
                      </Button>
                    </div>
                  </CardContent></Card>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Detail drawer */}
      <Sheet open={detailLoading || detail !== null} onOpenChange={(open) => { if (!open) { setDetail(null); setDetailLoading(false); } }}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {detailLoading && !detail ? (
            <div className="flex items-center gap-2 p-6 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Loading assessment…</div>
          ) : detail ? (
            <div className="space-y-5">
              <SheetHeader className="text-left">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary" className={cn('tabular-nums', scoreTone(detail.readiness.score))}>{detail.readiness.score}/100</Badge>
                  <Badge variant="secondary" className="font-mono text-[10px]">READINESS_SIGNAL</Badge>
                  {detail.article.targetKeyword && <Badge variant="outline" className="text-[10px]">{detail.article.targetKeyword}</Badge>}
                </div>
                <SheetTitle className="mt-2 text-base leading-snug">{detail.article.title}</SheetTitle>
              </SheetHeader>

              {/* Factors */}
              <div>
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Readiness factors</p>
                <div className="space-y-2">
                  {detail.readiness.factors.map((f) => (
                    <div key={f.name} className="rounded-xl border border-border/60 p-3">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium">{f.name}</span>
                        <span className="tabular-nums text-muted-foreground">{f.value}/100 · {f.max} pts</span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted">
                        <div className={cn('h-full rounded-full', f.value >= 70 ? 'bg-emerald-500' : f.value >= 40 ? 'bg-amber-500' : 'bg-red-500')} style={{ width: `${Math.max(0, Math.min(100, f.value))}%` }} />
                      </div>
                      <ul className="mt-1.5 space-y-0.5">{f.evidence.slice(0, 3).map((e, i) => <li key={i} className="text-[11px] text-muted-foreground">· {e}</li>)}</ul>
                    </div>
                  ))}
                </div>
              </div>

              {/* Explanation */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Explanation</p>
                  <Button size="sm" variant="ghost" onClick={() => explain(detail.article.id)} disabled={explaining}>
                    {explaining ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <Sparkles className="mr-1.5 size-3.5" />} {explanation ? 'Regenerate' : 'Generate'}
                  </Button>
                </div>
                {explanation ? (
                  <div className="rounded-xl border border-border/60 p-3 text-xs leading-relaxed">
                    <p>{explanation.summary}</p>
                    {explanation.whatToImprove.length > 0 && (
                      <ul className="mt-2 space-y-1">{explanation.whatToImprove.map((w, i) => <li key={i} className="text-muted-foreground">→ {w}</li>)}</ul>
                    )}
                    <p className="mt-2 text-[10px] text-muted-foreground/70">{explanation.aiPowered ? 'Worded by AI from the computed score (cached 24h).' : 'Deterministic fallback — no model call.'}</p>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">No explanation yet — generate one to narrate the computed score.</p>
                )}
              </div>

              {/* Executable actions (extractive only) */}
              <div>
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Apply to article</p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" disabled={applying !== null} onClick={() => requestPreview(detail.article.id, 'add-faq')}>
                    {applying === 'add-faq' ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <ListPlus className="mr-1.5 size-3.5" />} Preview FAQ block
                  </Button>
                  <Button size="sm" variant="outline" disabled={applying !== null} onClick={() => requestPreview(detail.article.id, 'add-takeaways')}>
                    {applying === 'add-takeaways' ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <ListPlus className="mr-1.5 size-3.5" />} Preview takeaways
                  </Button>
                </div>
                <p className="mt-1.5 text-[11px] text-muted-foreground/70">Only blocks extracted from your own text can be inserted. Anything that would require invention is refused — never written.</p>
                {preview && (
                  <div className="mt-2 rounded-xl border border-sky-500/30 bg-sky-500/5 p-3">
                    <p className="mb-1 text-xs font-medium">Preview — {preview.action}</p>
                    <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap text-[11px] leading-relaxed text-muted-foreground">{preview.markdown}</pre>
                    <div className="mt-2 flex gap-2">
                      <Button size="sm" disabled={applying !== null} onClick={() => confirmApply(detail.article.id)}>
                        {applying === `confirm:${preview.action}` ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : null} Confirm & insert
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setPreview(null)}>Discard</Button>
                    </div>
                  </div>
                )}
                {appliedMsg && <p className="mt-2 text-xs text-muted-foreground">{appliedMsg}</p>}
              </div>

              {/* Evidence & rivals */}
              <div>
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Evidence quality · {detail.evidenceQuality.score}/100 ({detail.evidenceQuality.level})</p>
                <ul className="space-y-0.5">{detail.evidenceQuality.notes.map((n, i) => <li key={i} className="text-xs text-muted-foreground">· {n}</li>)}</ul>
                {detail.externalReferences.length > 0 && (
                  <p className="mt-1 truncate text-[11px] text-muted-foreground/70">{detail.externalReferences.length} external references · {detail.externalReferences[0]}</p>
                )}
              </div>

              {detail.competitors.length > 0 && (
                <div>
                  <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Rivals on “{detail.article.targetKeyword}” ({detail.competitors.length})</p>
                  <div className="space-y-1.5">
                    {detail.competitors.slice(0, 5).map((r) => (
                      <div key={r.url} className="flex items-center justify-between gap-2 rounded-lg border border-border/60 px-2.5 py-1.5 text-[11px]">
                        <span className="min-w-0 truncate font-medium">{r.domain}</span>
                        <span className="flex shrink-0 items-center gap-1.5 text-muted-foreground">
                          {r.hasFaq ? 'FAQ' : 'no-FAQ'} · {r.hasComparison ? 'compare' : 'no-compare'} · {r.freshnessYear ?? 'yr?'}
                          <a href={r.url} target="_blank" rel="noreferrer"><ExternalLink className="size-3" /></a>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Research plan */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Original research plan</p>
                  <ResearchPlanButton articleId={detail.article.id} />
                </div>
                <p className="text-[11px] text-muted-foreground/70">Manual methodology only — surveys, measurements, data you collect yourself. <FlaskConical className="inline size-3" /></p>
              </div>

              <p className="text-[11px] text-muted-foreground/70">{LIMITATION}</p>
            </div>
          ) : appliedMsg ? (
            <div className="p-6 text-sm text-red-400">{appliedMsg}</div>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function ResearchPlanButton({ articleId }: { articleId: string }) {
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<{ studyDesign: string; methodology: string[]; dataFields: string[]; aiPowered: boolean } | null>(null);
  return (
    <div>
      <Button size="sm" variant="ghost" disabled={busy} onClick={async () => {
        setBusy(true);
        try {
          const res = await fetch('/api/growth/ai-visibility/explain', {
            method: 'POST', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ kind: 'research-plan', articleId }),
          });
          const json = await res.json();
          if (res.ok && json.ok) setPlan(json.data);
        } finally {
          setBusy(false);
        }
      }}>
        {busy ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <FlaskConical className="mr-1.5 size-3.5" />} {plan ? 'Regenerate' : 'Generate plan'}
      </Button>
      {plan && (
        <div className="mt-2 rounded-xl border border-border/60 p-3 text-xs leading-relaxed">
          <p>{plan.studyDesign}</p>
          <ul className="mt-2 space-y-1">{plan.methodology.map((m, i) => <li key={i} className="text-muted-foreground">→ {m}</li>)}</ul>
          <p className="mt-2 text-[10px] text-muted-foreground/70">Fields: {plan.dataFields.join(', ')}. {plan.aiPowered ? 'Worded by AI (cached 24h).' : 'Deterministic fallback.'}</p>
        </div>
      )}
    </div>
  );
}
