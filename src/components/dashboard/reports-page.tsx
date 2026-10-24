'use client';

/**
 * Client growth reports (Phase 11 §22–26). Deterministic metrics from
 * stored rows with trust labels — reproducible, client-safe (no secrets,
 * no foreign data). Printable via the browser (print stylesheet keeps the
 * report clean on paper).
 */

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, Printer, FileText } from 'lucide-react';
import { EmptyState, InlineError, ListSkeleton, PageHeader, IntelligenceLoopBreadCrumb } from './dashboard-primitives';

interface Report {
  generatedAt: string;
  windowDays: number;
  scope: { workspaceName: string; brandName: string | null; clientName: string | null; sites: Array<{ id: string; name: string; url: string }> };
  executiveSummary: string[];
  sections: Array<{ title: string; lines: string[]; trust: string }>;
  nextActions: Array<{ title: string; why: string; tab: string }>;
}

interface Workspace { id: string; name: string }
interface Client { id: string; name: string }

export function ReportsPage() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspaceId, setWorkspaceId] = useState('');
  const [clients, setClients] = useState<Client[]>([]);
  const [clientId, setClientId] = useState('all');
  const [windowDays, setWindowDays] = useState('28');
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const c = new AbortController();
    (async () => {
      setLoading(true);
      try {
        const res = await fetch('/api/agency/workspaces', { signal: c.signal });
        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error(json?.error || 'Failed to load workspaces');
        const list = (json.data.workspaces as Workspace[]) ?? [];
        setWorkspaces(list);
        setWorkspaceId(list[0]?.id ?? '');
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Failed to load');
      } finally {
        setLoading(false);
      }
    })();
    return () => c.abort();
  }, []);

  useEffect(() => {
    if (!workspaceId) return;
    const c = new AbortController();
    (async () => {
      try {
        const res = await fetch(`/api/agency/clients?workspaceId=${workspaceId}`, { signal: c.signal });
        const json = await res.json();
        if (res.ok && json.ok) setClients(json.data.clients as Client[]);
      } catch { /* keep previous */ }
    })();
    return () => c.abort();
  }, [workspaceId]);

  const generate = useCallback(async () => {
    if (!workspaceId) return;
    setGenerating(true);
    setError(null);
    try {
      const q = new URLSearchParams({ workspaceId, windowDays });
      if (clientId !== 'all') q.set('clientId', clientId);
      const res = await fetch(`/api/agency/reports/client?${q.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Report failed');
      setReport(json.data.report as Report);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Report failed');
    } finally {
      setGenerating(false);
    }
  }, [workspaceId, clientId, windowDays]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Client reports"
        description="Branded growth reports from real workspace data — verified, estimated and signal metrics stay labeled."
        action={
          report ? (
            <Button size="sm" variant="outline" onClick={() => window.print()}>
              <Printer className="mr-1.5 size-3.5" /> Print / save PDF
            </Button>
          ) : undefined
        }
      />
      <IntelligenceLoopBreadCrumb activeStep="measure" />

      {loading ? (
        <ListSkeleton rows={2} />
      ) : error && workspaces.length === 0 ? (
        <InlineError message={error} onRetry={() => window.location.reload()} />
      ) : workspaces.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="Reports live in a workspace."
          description="Create an agency workspace first (Agency plan), assign client sites, then generate branded reports here."
        />
      ) : (
        <>
          <Card>
            <CardContent className="flex flex-wrap items-end gap-3 p-4">
              <label className="text-xs">Workspace
                <Select value={workspaceId} onValueChange={(v) => { setWorkspaceId(v); setClientId('all'); setReport(null); }}>
                  <SelectTrigger className="mt-1 w-56"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {workspaces.map((w) => <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </label>
              <label className="text-xs">Client
                <Select value={clientId} onValueChange={(v) => { setClientId(v); setReport(null); }}>
                  <SelectTrigger className="mt-1 w-56"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Whole workspace</SelectItem>
                    {clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </label>
              <label className="text-xs">Window
                <Select value={windowDays} onValueChange={(v) => { setWindowDays(v); setReport(null); }}>
                  <SelectTrigger className="mt-1 w-32"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="7">7 days</SelectItem>
                    <SelectItem value="28">28 days</SelectItem>
                    <SelectItem value="90">90 days</SelectItem>
                  </SelectContent>
                </Select>
              </label>
              <Button size="sm" disabled={generating || !workspaceId} onClick={generate}>
                {generating ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : null} Generate report
              </Button>
            </CardContent>
          </Card>

          {error && <InlineError message={error} onRetry={generate} />}

          {report && (
            <Card className="print:border-none print:shadow-none">
              <CardHeader className="border-b border-border/60 pb-4">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-lg">
                    {report.scope.brandName ?? report.scope.workspaceName} — Growth report
                  </CardTitle>
                  {report.scope.clientName && <Badge variant="secondary">{report.scope.clientName}</Badge>}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {report.scope.sites.length} site(s) · {report.windowDays}-day window · generated {new Date(report.generatedAt).toLocaleString()}
                </p>
              </CardHeader>
              <CardContent className="space-y-5 p-5">
                <section>
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Executive summary</p>
                  <ul className="space-y-1">
                    {report.executiveSummary.map((line, i) => <li key={i} className="text-sm leading-relaxed">· {line}</li>)}
                  </ul>
                </section>
                {report.sections.map((s) => (
                  <section key={s.title}>
                    <div className="flex flex-wrap items-baseline gap-2">
                      <p className="text-sm font-semibold">{s.title}</p>
                      <span className="text-[10px] text-muted-foreground">{s.trust}</span>
                    </div>
                    <ul className="mt-1 space-y-0.5">
                      {s.lines.map((line, i) => <li key={i} className="text-xs leading-relaxed text-muted-foreground">· {line}</li>)}
                    </ul>
                  </section>
                ))}
                {report.nextActions.length > 0 && (
                  <section>
                    <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Next recommended actions</p>
                    <ol className="space-y-1.5">
                      {report.nextActions.map((a, i) => (
                        <li key={i} className="text-xs leading-relaxed">
                          <span className="font-semibold">{i + 1}. {a.title}</span>
                          <span className="text-muted-foreground"> — {a.why}</span>
                        </li>
                      ))}
                    </ol>
                  </section>
                )}
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
