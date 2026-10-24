'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Loader2, Bot, ShieldCheck, Play, FlaskConical, Pause, Check, X, Sparkles, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { AUTOPILOT_LEVEL_LABEL } from '@/lib/growth/types';
import { useAppStore } from '@/lib/store';
import { EmptyState, InlineError, ListSkeleton, PageHeader, IntelligenceLoopBreadCrumb } from './dashboard-primitives';

interface SiteRow { id: string; name: string; url: string; automationLevel: string }
interface StatusData {
  policy: {
    siteId: string; siteName: string; level: number; mode: string; paused: boolean;
    pauseReason: string | null; allowCategories: string[]; blockedActions: string[];
    autoActions: string[]; requireApproval: string[];
    dailyActionLimit: number; maxActionsPerRun: number; maxContentModsPerRun: number;
    maxAiCallsPerRun: number; quietHours: { start: string; end: string } | null;
  };
  circuit: { open: boolean; consecutiveFailures: number; threshold: number };
  today: { automaticActions: number; limit: number };
  pendingApprovals: Array<{
    id: string; action: string; targetLabel: string | null; reason: string | null;
    createdAt: string; payload: Record<string, unknown>; executionId: string;
  }>;
  recent: Array<{ id: string; action: string; status: string; targetLabel: string | null; reason: string | null; createdAt: string; error: string | null }>;
  topActions: Array<{ action: string; risk: string; success: number; partial: number; failed: number; total: number }>;
  guardrails: string[];
}

interface Decision {
  opportunityId: string; opportunityTitle: string; category: string; action: string;
  risk: string; verdict: string; blockReason: string | null; evidence: string[];
  expectedObjective: string; effort: string; rollback: string; effectivePriority: number;
}

interface RunReportData {
  headline: string;
  counts: Record<string, number>;
  executed: Array<{ opportunityId: string; action: string; status: string; detail: string }>;
  queued: Array<{ opportunityId: string; action: string; preview: string | null }>;
  deferred: Array<{ opportunityId: string; action: string; verdict: string }>;
  decisions: Decision[];
  next: string[];
  locked: boolean;
  quiet: boolean;
  circuitOpen: boolean;
}

const CATEGORIES = ['seo', 'content', 'monetization', 'competitor', 'ai-visibility', 'technical', 'recovery'];
const GRANTABLE_MEDIUM = ['apply-cta', 'apply-comparison', 'apply-product-box'];
const ALL_TOGGLES = ['apply-metadata', 'add-faq', 'add-takeaways', 'add-internal-link', 'disable-broken-affiliate', ...GRANTABLE_MEDIUM, 'refresh-article', 'republish', 'publish', 'delete-content'];

function verdictTone(v: string): string {
  if (v === 'auto') return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400';
  if (v === 'approval') return 'bg-sky-500/10 text-sky-600 dark:text-sky-400';
  if (v === 'skip') return 'bg-muted text-muted-foreground';
  return 'bg-amber-500/10 text-amber-600 dark:text-amber-400';
}

export function AutopilotPage() {
  const [sites, setSites] = useState<SiteRow[]>([]);
  const [siteId, setSiteId] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [dry, setDry] = useState<RunReportData | null>(null);
  const [lastRun, setLastRun] = useState<RunReportData | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [explaining, setExplaining] = useState<string | null>(null);
  const [explanations, setExplanations] = useState<Record<string, { text: string; ai: boolean }>>({});
  // Guardrail editor state (initialized from status).
  const [cats, setCats] = useState<string[]>([]);
  const [blocked, setBlocked] = useState<string[]>([]);
  const [grants, setGrants] = useState<string[]>([]);
  const [forceApproval, setForceApproval] = useState<string[]>([]);
  const [dailyLimit, setDailyLimit] = useState(10);
  const [growth, setGrowth] = useState(false);
  const setDashboardTab = useAppStore((s) => s.setDashboardTab);

  const loadSites = useCallback(async (signal?: AbortSignal) => {
    const res = await fetch('/api/growth/autopilot', { signal });
    const json = await res.json();
    if (!res.ok || !json.ok) throw new Error(json?.error || 'Failed to load autopilot');
    const rows = json.data.sites as SiteRow[];
    setSites(rows);
    setSiteId((prev) => prev ?? rows[0]?.id ?? null);
  }, []);

  const loadStatus = useCallback(async (id: string, signal?: AbortSignal) => {
    const res = await fetch(`/api/growth/autopilot/status?siteId=${id}`, { signal });
    const json = await res.json();
    if (!res.ok || !json.ok) throw new Error(json?.error || 'Failed to load status');
    const s = json.data as StatusData;
    setStatus(s);
    setCats(s.policy.allowCategories);
    setBlocked(s.policy.blockedActions);
    setGrants(s.policy.autoActions);
    setForceApproval(s.policy.requireApproval);
    setDailyLimit(s.policy.dailyActionLimit);
  }, []);

  const refresh = useCallback(async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      await loadSites();
      await loadStatus(id);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [loadSites, loadStatus]);

  useEffect(() => {
    const c = new AbortController();
    (async () => {
      setLoading(true);
      try {
        await loadSites(c.signal);
      } catch (err) {
        if (!(err instanceof DOMException && err.name === 'AbortError')) {
          setError(err instanceof Error ? err.message : 'Failed to load');
        }
      } finally {
        setLoading(false);
      }
    })();
    return () => c.abort();
  }, [loadSites]);

  useEffect(() => {
    if (!siteId) return;
    const c = new AbortController();
    loadStatus(siteId, c.signal).catch((err) => {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setError(err instanceof Error ? err.message : 'Failed to load status');
      }
    });
    return () => c.abort();
  }, [siteId, loadStatus]);

  const call = useCallback(async (key: string, fn: () => Promise<string | null>) => {
    setBusy(key);
    setMsg(null);
    try {
      const m = await fn();
      if (m) setMsg(m);
      if (siteId) await loadStatus(siteId);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusy(null);
    }
  }, [siteId, loadStatus]);

  const post = useCallback(async (path: string, body: Record<string, unknown>) => {
    const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const json = await res.json();
    if (!res.ok || !json.ok) throw new Error(json?.error || 'Request failed');
    return json.data;
  }, []);

  const toggleList = (list: string[], v: string, set: (x: string[]) => void) => {
    set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  };

  const explain = useCallback(async (activityId: string) => {
    setExplaining(activityId);
    try {
      const data = await post('/api/growth/autopilot/explain', { activityId });
      setExplanations((prev) => ({ ...prev, [activityId]: { text: data.summary ?? data.why ?? '', ai: !!data.aiPowered } }));
    } catch (err) {
      setExplanations((prev) => ({ ...prev, [activityId]: { text: err instanceof Error ? err.message : 'Failed', ai: false } }));
    } finally {
      setExplaining(null);
    }
  }, [post]);

  return (
    <div className="space-y-5">
      <PageHeader
        kicker="Operate · 07 Publish"
        title="Autopilot, operating"
        description="Detect → decide → execute safely → verify → measure. You control every boundary."
        action={
          sites.length > 1 ? (
            <Select value={siteId ?? ''} onValueChange={setSiteId}>
              <SelectTrigger className="w-56"><SelectValue placeholder="Select site" /></SelectTrigger>
              <SelectContent>
                {sites.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          ) : undefined
        }
      />
      <IntelligenceLoopBreadCrumb activeStep="publish" />

      <div className="grid gap-2 sm:grid-cols-4" role="group" aria-label="Autonomy level">
        {([0, 1, 2, 3] as const).map((v) => (
          <Card key={v} className={cn(status?.policy.level === v && 'border-brand')}><CardContent className="p-3">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-brand">0{v}</p>
            <p className="mt-0.5 text-xs font-bold">Level {v}</p>
            <p className="text-[11px] text-muted-foreground">{AUTOPILOT_LEVEL_LABEL[v]}</p>
          </CardContent></Card>
        ))}
      </div>

      {loading ? (
        <ListSkeleton rows={3} />
      ) : error ? (
        <InlineError message={error} onRetry={siteId ? () => refresh(siteId) : undefined} />
      ) : !status ? (
        <EmptyState
          icon={Bot}
          title="No site attached yet"
          description="Autopilot policies attach to a connected site. Connect your website first, then come back to set guardrails and run safely."
          actionLabel="Connect a site"
          onAction={() => setDashboardTab('connected-sites')}
        />
      ) : (
        <>
          {/* Status + controls */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex flex-wrap items-center gap-2 text-sm">
                <Bot className="size-4 text-muted-foreground" /> {status.policy.siteName}
                <Badge variant="secondary" className={cn(status.policy.paused ? 'bg-red-500/10 text-red-600 dark:text-red-400' : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400')}>
                  {status.policy.paused ? `PAUSED${status.policy.pauseReason ? ` · ${status.policy.pauseReason}` : ''}` : `ON · ${status.policy.mode}`}
                </Badge>
                {status.circuit.open && <Badge variant="secondary" className="bg-amber-500/10 text-amber-600 dark:text-amber-400">circuit open · {status.circuit.consecutiveFailures} failures</Badge>}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 p-5 pt-0">
              <div className="grid gap-2 text-center sm:grid-cols-4">
                {[
                  ['Auto today', `${status.today.automaticActions}/${status.today.limit}`],
                  ['Awaiting approval', String(status.pendingApprovals.length)],
                  ['Circuit failures', `${status.circuit.consecutiveFailures}/${status.circuit.threshold}`],
                  ['Top action wins', status.topActions[0] ? `${status.topActions[0].action} (${status.topActions[0].success}/${status.topActions[0].total})` : '—'],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-xl border border-border/60 px-2 py-2.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{k}</p>
                    <p className="mt-0.5 truncate text-sm font-bold tabular-nums">{v}</p>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" disabled={busy !== null} onClick={() => call('run', async () => {
                  const data = await post('/api/growth/autopilot/run', { siteId: status.policy.siteId });
                  setLastRun(data as RunReportData);
                  setDry(null);
                  return (data as RunReportData).headline;
                })}>
                  {busy === 'run' ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <Play className="mr-1.5 size-3.5" />} Run now
                </Button>
                <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => call('dry', async () => {
                  const data = await post('/api/growth/autopilot/dry-run', { siteId: status.policy.siteId });
                  setDry(data as RunReportData);
                  setLastRun(null);
                  return 'Dry run complete — nothing was changed.';
                })}>
                  {busy === 'dry' ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <FlaskConical className="mr-1.5 size-3.5" />} Dry run
                </Button>
                {status.policy.paused ? (
                  <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => call('resume', async () => {
                    await post('/api/growth/autopilot/resume', { siteId: status.policy.siteId });
                    return 'Autopilot resumed.';
                  })}>Resume</Button>
                ) : (
                  <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => call('pause', async () => {
                    await post('/api/growth/autopilot/pause', { siteId: status.policy.siteId, reason: 'paused by user' });
                    return 'Autopilot paused — detection still works.';
                  })}>
                    {busy === 'pause' ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <Pause className="mr-1.5 size-3.5" />} Pause
                  </Button>
                )}
                <Select
                  value={sites.find((s) => s.id === status.policy.siteId)?.automationLevel ?? 'review'}
                  onValueChange={(v) => call(`level:${v}`, async () => {
                    await post('/api/growth/autopilot', { siteId: status.policy.siteId, automationLevel: v });
                    await refresh(status.policy.siteId);
                    return `Level set to ${v}.`;
                  })}
                >
                  <SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="assist">Level 0 — Manual</SelectItem>
                    <SelectItem value="review">Level 1 — Assisted</SelectItem>
                    <SelectItem value="autopilot">Level 2 — Smart</SelectItem>
                  </SelectContent>
                </Select>
                <label className="flex items-center gap-2 rounded-lg border border-border/60 px-3 py-1.5 text-xs">
                  <Switch checked={growth} onCheckedChange={(v) => {
                    setGrowth(v);
                    call('growth', async () => {
                      await post('/api/growth/autopilot', { siteId: status.policy.siteId, automationLevel: 'autopilot', permissions: { growth: v } });
                      await refresh(status.policy.siteId);
                      return v ? 'Growth autopilot (L3) enabled — scheduled runs allowed.' : 'Back to Smart (L2).';
                    });
                  }} />
                  L3 continuous
                </label>
              </div>
              {msg && <p className="text-xs text-muted-foreground">{msg}</p>}
            </CardContent>
          </Card>

          {/* Run / dry-run report */}
          {(dry ?? lastRun) && (
            <ReportCard
              title={dry ? 'Dry run — what would happen (nothing changed)' : 'Last run report'}
              report={(dry ?? lastRun) as RunReportData}
            />
          )}

          {/* Pending approvals */}
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Awaiting approval ({status.pendingApprovals.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2 p-5 pt-0">
              {status.pendingApprovals.length === 0 && <p className="text-xs text-muted-foreground">Nothing waiting — proposals from assisted runs land here with evidence and rollback.</p>}
              {status.pendingApprovals.map((a) => {
                const p = a.payload ?? {};
                return (
                  <div key={a.id} className="rounded-xl border border-border/60 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="min-w-0 flex-1 truncate text-xs font-semibold">{a.targetLabel}</p>
                      <Badge variant="secondary" className="text-[10px]">{String(p['risk'] ?? '')}</Badge>
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">{a.reason}</p>
                    {typeof p['preview'] === 'string' && p['preview'] && (
                      <pre className="mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg bg-muted/50 p-2 text-[11px] leading-relaxed">{String(p['preview'])}</pre>
                    )}
                    {typeof p['rollback'] === 'string' && <p className="mt-1 text-[11px] text-muted-foreground">Rollback: {String(p['rollback'])}</p>}
                    {typeof p['proposalOnly'] === 'boolean' && p['proposalOnly'] && (
                      <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">Approval records your decision — perform via {String(p['manualNext'] ?? 'the linked flow')} (never auto-applied).</p>
                    )}
                    <div className="mt-2 flex gap-2">
                      <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => call(`approve:${a.id}`, async () => {
                        const data = await post(`/api/activity/${a.id}/approve`, {});
                        await loadStatus(status.policy.siteId);
                        return typeof data?.detail === 'string' ? data.detail : (data?.approved ? `Approved — continue in ${String(data?.manualNext ?? 'the app')}.` : 'Approved.');
                      })}>
                        {busy === `approve:${a.id}` ? <Loader2 className="mr-1 size-3 animate-spin" /> : <Check className="mr-1 size-3" />} Approve
                      </Button>
                      <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => call(`reject:${a.id}`, async () => {
                        await post(`/api/activity/${a.id}/reject`, {});
                        return 'Rejected.';
                      })}>
                        <X className="mr-1 size-3" /> Reject
                      </Button>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          {/* Guardrails */}
          <Card>
            <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-sm"><ShieldCheck className="size-4 text-muted-foreground" /> Guardrails — what may change automatically</CardTitle></CardHeader>
            <CardContent className="space-y-4 p-5 pt-0">
              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Allowed categories</p>
                <div className="flex flex-wrap gap-2">
                  {CATEGORIES.map((c) => (
                    <label key={c} className="flex items-center gap-1.5 rounded-lg border border-border/60 px-2.5 py-1.5 text-xs capitalize">
                      <Checkbox checked={cats.includes(c)} onCheckedChange={() => toggleList(cats, c, setCats)} /> {c.replace('-', ' ')}
                    </label>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Auto-grant MEDIUM actions (L3 only, explicit)</p>
                <div className="flex flex-wrap gap-2">
                  {GRANTABLE_MEDIUM.map((a) => (
                    <label key={a} className="flex items-center gap-1.5 rounded-lg border border-border/60 px-2.5 py-1.5 font-mono text-[11px]">
                      <Checkbox checked={grants.includes(a)} onCheckedChange={() => toggleList(grants, a, setGrants)} /> {a}
                    </label>
                  ))}
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">Publish and delete-content can never be granted — hardcoded, not configurable.</p>
              </div>
              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Always require approval</p>
                <div className="flex flex-wrap gap-2">
                  {ALL_TOGGLES.map((a) => (
                    <label key={a} className="flex items-center gap-1.5 rounded-lg border border-border/60 px-2.5 py-1.5 font-mono text-[11px]">
                      <Checkbox checked={forceApproval.includes(a)} onCheckedChange={() => toggleList(forceApproval, a, setForceApproval)} /> {a}
                    </label>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Blocked actions</p>
                <div className="flex flex-wrap gap-2">
                  {ALL_TOGGLES.map((a) => (
                    <label key={a} className="flex items-center gap-1.5 rounded-lg border border-border/60 px-2.5 py-1.5 font-mono text-[11px]">
                      <Checkbox checked={blocked.includes(a)} onCheckedChange={() => toggleList(blocked, a, setBlocked)} /> {a}
                    </label>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <label className="text-xs">Daily auto limit
                  <Input type="number" min={0} max={200} className="mt-1 w-24" value={dailyLimit} onChange={(e) => setDailyLimit(Number(e.target.value))} />
                </label>
                <Button size="sm" disabled={busy !== null} onClick={() => call('guardrails', async () => {
                  await post('/api/growth/autopilot', {
                    siteId: status.policy.siteId,
                    permissions: { allowCategories: cats, blockedActions: blocked, autoActions: grants, requireApproval: forceApproval, dailyActionLimit: dailyLimit },
                  });
                  return 'Guardrails saved — enforced server-side on every run.';
                })}>
                  {busy === 'guardrails' ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : null} Save guardrails
                </Button>
              </div>
              <ul className="space-y-0.5">
                {status.guardrails.map((g) => <li key={g} className="text-[11px] text-muted-foreground">· {g}</li>)}
              </ul>
            </CardContent>
          </Card>

          {/* Recent log */}
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Recent execution log</CardTitle></CardHeader>
            <CardContent className="space-y-1.5 p-5 pt-0">
              {status.recent.length === 0 && <p className="text-xs text-muted-foreground">No autopilot activity yet — run a dry run first.</p>}
              {status.recent.map((e) => (
                <div key={e.id} className="rounded-lg border border-border/60 px-2.5 py-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge variant="secondary" className="text-[10px] capitalize">{e.status.replace('_', ' ')}</Badge>
                    <span className="min-w-0 flex-1 truncate text-muted-foreground">
                      {new Date(e.createdAt).toLocaleString()} — {e.action.replace(/-/g, ' ')}{e.targetLabel ? ` · ${e.targetLabel.slice(0, 70)}` : ''}
                    </span>
                    {(e.action.startsWith('autopilot-exec:') || e.action.startsWith('autopilot-proposal:')) && (
                      <Button size="sm" variant="ghost" className="h-6 px-2 text-[11px]" disabled={explaining === e.id} onClick={() => explain(e.id)}>
                        {explaining === e.id ? <Loader2 className="mr-1 size-3 animate-spin" /> : <Sparkles className="mr-1 size-3" />} Why?
                      </Button>
                    )}
                  </div>
                  {e.error && <p className="mt-1 text-[11px] text-red-500 dark:text-red-400">{e.error}</p>}
                  {explanations[e.id] && (
                    <p className="mt-1 text-[11px] text-muted-foreground">{explanations[e.id].text} <span className="text-muted-foreground">({explanations[e.id].ai ? 'AI-worded' : 'deterministic'})</span></p>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Top actions */}
          {status.topActions.length > 0 && (
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">Top actions (90d outcomes)</CardTitle></CardHeader>
              <CardContent className="p-5 pt-0">
                <div className="flex flex-wrap gap-2">
                  {status.topActions.map((t) => (
                    <Badge key={`${t.action}:${t.risk}`} variant="secondary" className="gap-1.5 text-[10px]">
                      {t.action} · {t.risk}
                      <span className="inline-flex items-center gap-1 font-mono" title={`${t.success} succeeded, ${t.partial} partial, ${t.failed} failed`}>
                        <Check className="size-3 text-emerald-500" aria-label="succeeded" />{t.success}
                        <Clock className="size-3 text-amber-500" aria-label="partial" />{t.partial}
                        <X className="size-3 text-rose-500" aria-label="failed" />{t.failed}
                      </span>
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

function ReportCard({ title, report }: { title: string; report: RunReportData }) {
  const c = report.counts;
  return (
    <Card className="border-sky-500/30">
      <CardHeader className="pb-2"><CardTitle className="text-sm">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-3 p-5 pt-0">
        <p className="text-xs text-muted-foreground">{report.headline}</p>
        <div className="grid grid-cols-3 gap-2 text-center sm:grid-cols-6">
          {[
            ['Evaluated', c['evaluated'] ?? 0], ['Executed', (c['succeeded'] ?? 0) + (c['partial'] ?? 0)],
            ['Approval', c['awaitingApproval'] ?? 0], ['Skipped', c['skipped'] ?? 0],
            ['Blocked', c['blocked'] ?? 0], ['Failed', c['failed'] ?? 0],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl border border-border/60 px-2 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{k}</p>
              <p className="text-lg font-bold tabular-nums">{v}</p>
            </div>
          ))}
        </div>
        {report.executed.length > 0 && (
          <div>
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Executed</p>
            <ul className="space-y-1">{report.executed.map((e, i) => (
              <li key={i} className="text-xs text-muted-foreground">[{e.status}] {e.action} — {e.detail.slice(0, 120)}</li>
            ))}</ul>
          </div>
        )}
        {report.queued.length > 0 && (
          <div>
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Queued for approval</p>
            <ul className="space-y-1">{report.queued.map((q, i) => (
              <li key={i} className="text-xs text-muted-foreground">{q.action} — {q.opportunityId.slice(0, 8)}…</li>
            ))}</ul>
          </div>
        )}
        <div>
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Proposed actions (by priority)</p>
          <div className="max-h-64 space-y-1.5 overflow-y-auto">
            {report.decisions.filter((d) => d.verdict === 'auto' || d.verdict === 'approval').slice(0, 15).map((d) => (
              <div key={`${d.opportunityId}:${d.action}`} className="rounded-lg border border-border/60 px-2.5 py-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge variant="secondary" className={cn('text-[10px]', verdictTone(d.verdict))}>{d.verdict}</Badge>
                  <Badge variant="secondary" className="font-mono text-[10px]">{d.action} · {d.risk}</Badge>
                  <span className="min-w-0 flex-1 truncate font-medium">{d.opportunityTitle}</span>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">{d.evidence[0] ?? ''}</p>
                <p className="text-[11px] text-muted-foreground">Objective: {d.expectedObjective.slice(0, 140)} · Rollback: {d.rollback.slice(0, 100)}</p>
              </div>
            ))}
          </div>
        </div>
        {report.next.length > 0 && (
          <p className="text-[11px] text-muted-foreground">Next: {report.next.slice(0, 3).join(' · ')}</p>
        )}
      </CardContent>
    </Card>
  );
}
