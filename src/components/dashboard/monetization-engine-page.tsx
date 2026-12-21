'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, DollarSign, Eye, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/lib/store';
import { IntelligenceLoopBreadCrumb, PageHeader } from './dashboard-primitives';
import type { MonetizationOpportunity } from '@/lib/growth/types';
import type { ArticleMonetizationAnalysis } from '@/lib/monetization/analyze';
import type { PlacementKind } from '@/lib/monetization/placements';

interface ArticleOption {
  id: string;
  title: string;
}

type ApplyBlock = 'link' | 'product-box' | 'comparison-table' | 'cta';

export function MonetizationEnginePage() {
  const openEditor = useAppStore((s) => s.openEditor);
  const [tab, setTab] = useState<'matches' | 'analyze'>('matches');

  // ── Matches tab (existing behavior, preserved) ──
  const [opps, setOpps] = useState<MonetizationOpportunity[]>([]);
  const [meta, setMeta] = useState<{ trackedLinks: number; clicks30d: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      let articleId: string | null = null;
      try { articleId = sessionStorage.getItem('monetizeArticle'); sessionStorage.removeItem('monetizeArticle'); } catch { /* noop */ }
      if (!articleId) {
        try {
          articleId = useAppStore.getState().consumeParams().article ?? null;
        } catch { /* params unavailable */ }
      }
      if (articleId) setTab('analyze');
      const res = await fetch(`/api/growth/monetization${articleId ? `?articleId=${encodeURIComponent(articleId)}` : ''}`, { signal });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Failed to match offers');
      setOpps(json.data.opportunities as MonetizationOpportunity[]);
      setMeta({ trackedLinks: json.data.trackedLinks as number, clicks30d: json.data.clicks30d as number });
      if (articleId) setPickedArticle(articleId);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Failed to match');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const c = new AbortController();
    load(c.signal);
    return () => c.abort();
  }, [load]);

  // ── Analyze tab ──
  const [articles, setArticles] = useState<ArticleOption[]>([]);
  const [pickedArticle, setPickedArticle] = useState<string>('');
  const [analysis, setAnalysis] = useState<ArticleMonetizationAnalysis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [aiSummary, setAiSummary] = useState<{ summary: string; nextStep: string; aiPowered: boolean } | null>(null);
  const [explaining, setExplaining] = useState(false);

  const [block, setBlock] = useState<ApplyBlock>('product-box');
  const [matchIdx, setMatchIdx] = useState(0);
  const [placement, setPlacement] = useState<PlacementKind | ''>('');
  const [anchor, setAnchor] = useState('');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [previewMd, setPreviewMd] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const [applyMsg, setApplyMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/articles?limit=100');
        const json = await res.json();
        if (!res.ok || !json.ok) return;
        if (!cancelled) setArticles(((json.data?.articles ?? []) as Array<{ id: string; title: string }>).map((a) => ({ id: a.id, title: a.title })));
      } catch { /* non-fatal */ }
    })();
    return () => { cancelled = true; };
  }, []);

  const analyze = useCallback(async (articleId: string, explain: boolean) => {
    if (!articleId) return;
    if (explain) setExplaining(true);
    else {
      setAnalyzing(true);
      setAnalysis(null);
      setAiSummary(null);
      setPreviewMd(null);
      setApplyMsg(null);
    }
    setAnalysisError(null);
    try {
      const res = await fetch(`/api/growth/monetization/analyze?articleId=${encodeURIComponent(articleId)}&country=US${explain ? '&explain=1' : ''}`);
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Analysis failed');
      setAnalysis(json.data.analysis as ArticleMonetizationAnalysis);
      if (json.data.aiSummary) setAiSummary(json.data.aiSummary);
      setMatchIdx(0);
      setPlacement('');
      setAnchor('');
      setCompareIds([]);
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'Analysis failed');
    } finally {
      setAnalyzing(false);
      setExplaining(false);
    }
  }, []);

  useEffect(() => {
    if (!pickedArticle) return;
    analyze(pickedArticle, false);
  }, [pickedArticle, analyze]);

  const currentMatch = analysis && analysis.matches.length > 0 ? analysis.matches[Math.min(matchIdx, analysis.matches.length - 1)] : null;

  const applyPayload = (preview: boolean) => {
    if (!analysis || !currentMatch) throw new Error('No match selected');
    return {
      articleId: analysis.articleId,
      campaignId: currentMatch.campaignId ?? undefined,
      linkId: !currentMatch.campaignId && currentMatch.linkId ? currentMatch.linkId : undefined,
      block,
      placementKind: placement || undefined,
      anchor: anchor || undefined,
      compareCampaignIds: block === 'comparison-table' ? compareIds : undefined,
      preview,
    };
  };

  const doPreview = async () => {
    if (!analysis || !currentMatch) return;
    setApplying(true);
    setApplyMsg(null);
    try {
      const res = await fetch('/api/growth/monetization/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(applyPayload(true)),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Preview failed');
      setPreviewMd(json.data.preview.markdown as string);
      if (!placement && json.data.preview.placementKind) setPlacement(json.data.preview.placementKind as PlacementKind);
    } catch (err) {
      setApplyMsg(err instanceof Error ? err.message : 'Preview failed');
    } finally {
      setApplying(false);
    }
  };

  const doApply = async () => {
    if (!analysis || !currentMatch || !previewMd) return;
    if (!confirm('Insert this monetization block into the article? A version snapshot is saved first (undoable).')) return;
    setApplying(true);
    setApplyMsg(null);
    try {
      const res = await fetch('/api/growth/monetization/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(applyPayload(false)),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Apply failed');
      setApplyMsg(`Applied at paragraph ${json.data.placementParagraph + 1} — saved as version ${json.data.version ?? 'snapshot'}. Undo from article versions.`);
      setPreviewMd(null);
    } catch (err) {
      setApplyMsg(err instanceof Error ? err.message : 'Apply failed');
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        kicker="Earn · 06 Monetize"
        title="Extract more from every visit"
        description={`Content → offer matching from your real campaigns. ${meta ? `${meta.trackedLinks} tracked links · ${meta.clicks30d} clicks/30d.` : ''}`}
      />
      <IntelligenceLoopBreadCrumb activeStep="monetize" />

      <div className="flex gap-1.5 border-b border-border pb-3">
        {(['matches', 'analyze'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cn('rounded-md px-3 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] capitalize transition-colors', tab === t ? 'bg-brand font-semibold text-white dark:text-[#111614]' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}
          >
            {t === 'matches' ? 'All matches' : 'Article analysis'}
          </button>
        ))}
      </div>

      {tab === 'matches' && (
        loading ? (
          <div className="space-y-3">{[0, 1].map((i) => <div key={i} className="h-32 animate-pulse rounded-2xl border border-border bg-card/40" />)}</div>
        ) : error ? (
          <Card><CardContent className="p-5 text-sm text-red-400">{error}</CardContent></Card>
        ) : opps.length === 0 ? (
          <Card><CardContent className="p-8 text-center">
            <DollarSign className="mx-auto mb-3 size-8 text-muted-foreground" />
            <p className="font-medium">No matches yet</p>
            <p className="mt-1 text-sm text-muted-foreground">Create an affiliate campaign (product + URL) and the engine will match it to commercial articles with placement + anchor + CTA.</p>
          </CardContent></Card>
        ) : (
          <div className="space-y-3">
            {opps.map((o, i) => (
              <Card key={`${o.articleId}-${o.campaignId ?? 'link'}-${i}`}><CardContent className="space-y-3 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold">{o.articleTitle}</p>
                  <Badge variant="secondary" className="tabular-nums">{o.relevance}% match</Badge>
                  {o.productName && <Badge variant="outline" className="text-[11px]">{o.productName}</Badge>}
                </div>
                {o.why.map((w, j) => <p key={j} className="text-xs text-muted-foreground">• {w}</p>)}
                <div className="grid gap-2 sm:grid-cols-3">
                  {o.placements.map((p) => (
                    <div key={p.placement} className="rounded-xl border border-border/60 p-3">
                      <p className="text-[11px] font-semibold capitalize">{p.placement.replace('-', ' ')}</p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">“{p.anchorText}”</p>
                      <p className="mt-1 text-[11px] text-muted-foreground">{p.reason}</p>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted-foreground">CTA: “{o.cta}” · use rel=&quot;sponsored&quot;</span>
                  <Button size="sm" className="ml-auto" onClick={() => openEditor(o.articleId)}>Insert in editor</Button>
                </div>
              </CardContent></Card>
            ))}
          </div>
        )
      )}

      {tab === 'analyze' && (
        <div className="space-y-4">
          <Card><CardContent className="flex flex-col gap-2 p-4 sm:flex-row">
            <Select value={pickedArticle} onValueChange={(v) => setPickedArticle(v)} disabled={articles.length === 0}>
              <SelectTrigger className="flex-1"><SelectValue placeholder="Pick an article to analyze…" /></SelectTrigger>
              <SelectContent>
                {articles.map((a) => <SelectItem key={a.id} value={a.id}>{a.title.slice(0, 70)}</SelectItem>)}
              </SelectContent>
            </Select>
            {articles.length === 0 && (
              <p className="text-xs leading-relaxed text-muted-foreground sm:self-center">
                No articles are available yet. Generate an article or save a draft first, then return here to analyze its monetization opportunities.
              </p>
            )}
            {analysis && (
              <Button size="sm" variant="outline" disabled={explaining} onClick={() => analyze(analysis.articleId, true)}>
                {explaining ? <Loader2 className="mr-1 size-3.5 animate-spin" /> : <Sparkles className="mr-1 size-3.5" />}
                AI summary
              </Button>
            )}
          </CardContent></Card>

          {analyzing && <div className="h-40 animate-pulse rounded-2xl border border-border bg-card/40" />}
          {analysisError && <Card><CardContent className="p-5 text-sm text-red-400">{analysisError}</CardContent></Card>}

          {analysis && (
            <>
              <Card className="border-foreground/10"><CardContent className="space-y-3 p-5">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold">Monetization health</p>
                  <p className="text-2xl font-bold tabular-nums">{analysis.health.score}<span className="text-xs text-muted-foreground">/100</span></p>
                </div>
                {analysis.health.limitedData && (
                  <Badge variant="outline" className="text-[10px]">limited data — score is provisional</Badge>
                )}
                <ul className="space-y-1">
                  {analysis.health.factors.map((f) => (
                    <li key={f.name} className="flex items-start gap-2 text-xs">
                      <span className={cn('mt-1.5 size-1.5 shrink-0 rounded-full', f.status === 'pass' ? 'bg-emerald-400' : f.status === 'attention' ? 'bg-amber-400' : 'bg-red-400')} />
                      <span><span className="font-medium">{f.name}:</span> <span className="text-muted-foreground">{f.detail}</span></span>
                    </li>
                  ))}
                </ul>
                <div className="rounded-xl bg-muted/40 p-3 text-xs">
                  <span className="text-muted-foreground">Opportunity score: </span>
                  <span className="font-bold tabular-nums">{analysis.opportunityScore.score}/100</span>
                  <span className="text-muted-foreground"> ({analysis.opportunityScore.confidence} confidence)</span>
                </div>
                {aiSummary && (
                  <div className="rounded-xl border border-foreground/10 p-3 text-xs">
                    <p>{aiSummary.summary}</p>
                    <p className="mt-1 font-medium">Next: {aiSummary.nextStep}</p>
                    {!aiSummary.aiPowered && <p className="mt-1 text-[10px] text-muted-foreground">Deterministic summary (AI unavailable).</p>}
                  </div>
                )}
              </CardContent></Card>

              {analysis.matches.length === 0 ? (
                <Card><CardContent className="p-6 text-center text-sm text-muted-foreground">
                  No recommendable offers for this article. Create a campaign whose product overlaps the topic, then re-analyze.
                </CardContent></Card>
              ) : (
                <Card><CardContent className="space-y-4 p-5">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <p className="text-sm font-semibold">Offer & placement</p>
                    <Select value={String(matchIdx)} onValueChange={(v) => { setMatchIdx(Number(v)); setPreviewMd(null); }}>
                      <SelectTrigger className="sm:ml-auto sm:w-72"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {analysis.matches.map((m, i) => (
                          <SelectItem key={`${m.campaignId ?? 'link'}-${i}`} value={String(i)}>
                            {m.productName} ({m.relevance}%)
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {currentMatch && (
                    <>
                      <div className="space-y-1">
                        {currentMatch.scoreReasons.map((r, i) => <p key={i} className="text-xs text-muted-foreground">• {r}</p>)}
                        <p className="text-[11px] text-muted-foreground">
                          Market: {currentMatch.compat.status === 'match' ? 'compatible' : 'availability unknown — confirm with network'}
                        </p>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-3">
                        {currentMatch.placementPreview.map((p) => (
                          <button
                            key={p.kind}
                            onClick={() => setPlacement(p.kind)}
                            className={cn('rounded-xl border p-3 text-left transition-colors', placement === p.kind || (!placement && p === currentMatch.placementPreview[0]) ? 'border-foreground/40 bg-muted/40' : 'border-border/60 hover:border-foreground/20')}
                          >
                            <p className="text-[11px] font-semibold capitalize">{p.kind.replace('-', ' ')}</p>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">“{p.anchorText}”</p>
                            <p className="mt-1 text-[11px] text-muted-foreground">{p.rationale} ({p.confidence})</p>
                          </button>
                        ))}
                      </div>

                      <div className="grid gap-2 sm:grid-cols-2">
                        <div>
                          <p className="mb-1 text-[11px] font-medium">Block type</p>
                          <Select value={block} onValueChange={(v) => { setBlock(v as ApplyBlock); setPreviewMd(null); }}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="product-box">Product box</SelectItem>
                              <SelectItem value="link">Inline link</SelectItem>
                              <SelectItem value="comparison-table">Comparison table</SelectItem>
                              <SelectItem value="cta">CTA line</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <p className="mb-1 text-[11px] font-medium">Anchor text (optional override)</p>
                          <Input value={anchor} onChange={(e) => setAnchor(e.target.value)} placeholder={currentMatch.cta.anchor} maxLength={80} />
                        </div>
                      </div>

                      {block === 'comparison-table' && (
                        <div>
                          <p className="mb-1 text-[11px] font-medium">Compare with (other campaigns)</p>
                          <div className="flex flex-wrap gap-2">
                            {analysis.matches.filter((m) => m.campaignId && m.campaignId !== currentMatch.campaignId).map((m) => (
                              <button
                                key={m.campaignId}
                                onClick={() => setCompareIds((ids) => ids.includes(m.campaignId as string) ? ids.filter((x) => x !== m.campaignId) : [...ids, m.campaignId as string])}
                                className={cn('rounded-full border px-3 py-1 text-[11px] transition-colors', compareIds.includes(m.campaignId as string) ? 'border-foreground/40 bg-muted text-foreground' : 'border-border text-muted-foreground')}
                              >
                                {m.productName}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <p className="text-[11px] text-muted-foreground">
                        Suggested CTA ({currentMatch.cta.strength}): “{currentMatch.cta.anchor}” — {currentMatch.cta.why}
                        {' '}· Current closing: {analysis.cta.currentStrength} ({analysis.cta.matches ? 'matches intent' : 'mismatched'}).
                        {analysis.density.flags.length > 0 && <span className="text-amber-400"> Density: {analysis.density.flags.join(' ')}</span>}
                      </p>

                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" disabled={applying} onClick={doPreview}>
                          {applying ? <Loader2 className="mr-1 size-3.5 animate-spin" /> : <Eye className="mr-1 size-3.5" />} Preview
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => openEditor(analysis.articleId)}>Open in editor</Button>
                      </div>

                      {previewMd && (
                        <div className="space-y-2 rounded-xl border border-border/60 p-4">
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Preview — review before applying</p>
                          <pre className="whitespace-pre-wrap text-xs leading-relaxed">{previewMd}</pre>
                          <Button size="sm" disabled={applying} onClick={doApply}>
                            {applying ? <Loader2 className="mr-1 size-3.5 animate-spin" /> : null} Apply to article
                          </Button>
                        </div>
                      )}
                      {applyMsg && <p className="text-xs text-muted-foreground">{applyMsg}</p>}
                    </>
                  )}
                </CardContent></Card>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
