'use client';

/**
 * Agency workspace (Phase 11 §7–11): clients, sites, team roles,
 * invitations, white-label brand. Server-enforced RBAC throughout —
 * the UI only renders what the caller's role allows.
 */

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, Plus, Users, Link2, Copy, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { EmptyState, InlineError, ListSkeleton, PageHeader, IntelligenceLoopBreadCrumb } from './dashboard-primitives';

interface Workspace {
  id: string; name: string; role: string; brandName: string | null;
  clientCount: number; siteCount: number;
}
interface ClientRow {
  id: string; name: string; notes: string | null;
  sites: Array<{ id: string; name: string; url: string; isActive: boolean }>;
}
interface MemberRow { id: string; role: string; email: string | null; name: string | null; since: string }

const ROLE_TONE: Record<string, string> = {
  owner: 'bg-violet-500/10 text-violet-400',
  admin: 'bg-sky-500/10 text-sky-400',
  manager: 'bg-emerald-500/10 text-emerald-400',
  viewer: 'bg-muted text-muted-foreground',
};

export function AgencyPage() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  // Detail state
  const [detail, setDetail] = useState<{
    workspace: { id: string; name: string; brandName: string | null; brandLogoUrl: string | null; brandAccent: string | null };
    myRole: string;
    members: MemberRow[];
    clients: ClientRow[];
    unassignedSites: Array<{ id: string; name: string; url: string }>;
  } | null>(null);
  const [clientName, setClientName] = useState('');
  const [inviteRole, setInviteRole] = useState('viewer');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [brand, setBrand] = useState({ brandName: '', brandLogoUrl: '', brandAccent: '#9A3A18' });

  const loadWorkspaces = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/agency/workspaces', { signal });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Failed to load workspaces');
      const list = json.data.workspaces as Workspace[];
      setWorkspaces(list);
      setSelectedId((prev) => prev ?? list[0]?.id ?? null);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (id: string, signal?: AbortSignal) => {
    try {
      const res = await fetch(`/api/agency/workspaces/${id}`, { signal });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Failed to load workspace');
      setDetail(json.data);
      const w = json.data.workspace;
      setBrand({ brandName: w.brandName ?? '', brandLogoUrl: w.brandLogoUrl ?? '', brandAccent: w.brandAccent ?? '#9A3A18' });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Failed to load workspace');
    }
  }, []);

  useEffect(() => {
    const c = new AbortController();
    loadWorkspaces(c.signal);
    return () => c.abort();
  }, [loadWorkspaces]);

  useEffect(() => {
    if (!selectedId) return;
    const c = new AbortController();
    loadDetail(selectedId, c.signal);
    return () => c.abort();
  }, [selectedId, loadDetail]);

  const call = async (key: string, fn: () => Promise<string | null>) => {
    setBusy(key);
    setMsg(null);
    setInviteUrl(null);
    try {
      const m = await fn();
      if (m) setMsg(m);
      await loadWorkspaces();
      if (selectedId) await loadDetail(selectedId);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusy(null);
    }
  };

  const post = async (path: string, body: Record<string, unknown>, method = 'POST') => {
    const res = await fetch(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const json = await res.json();
    if (!res.ok || !json.ok) throw new Error(json?.error || 'Request failed');
    return json.data;
  };

  const canManage = detail && (detail.myRole === 'owner' || detail.myRole === 'admin');
  const canAssign = detail && (detail.myRole === 'owner' || detail.myRole === 'admin' || detail.myRole === 'manager');
  const selected = workspaces.find((w) => w.id === selectedId);

  return (
    <div className="space-y-5">
      <PageHeader
        kicker="Operate · Agency"
        title="One engine, every client"
        description="Agency → client → website → performance → opportunities → actions. Context is always visible."
      />
      <IntelligenceLoopBreadCrumb activeStep="grow" />

      {loading ? (
        <ListSkeleton rows={2} />
      ) : error && workspaces.length === 0 ? (
        <InlineError message={error} onRetry={() => loadWorkspaces()} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={selectedId ?? ''} onValueChange={setSelectedId} disabled={workspaces.length === 0}>
              <SelectTrigger className="w-64"><SelectValue placeholder="Select workspace" /></SelectTrigger>
              <SelectContent>
                {workspaces.map((w) => (
                  <SelectItem key={w.id} value={w.id}>{w.name} · {w.role}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex gap-2">
              <Input aria-label="New workspace name" placeholder="New workspace name" value={newName} onChange={(e) => setNewName(e.target.value)} className="w-52" />
              <Button size="sm" disabled={busy !== null || newName.trim().length < 2} onClick={() => call('create-ws', async () => {
                await post('/api/agency/workspaces', { name: newName.trim() });
                setNewName('');
                return 'Workspace created.';
              })}>
                {busy === 'create-ws' ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <Plus className="mr-1.5 size-3.5" />} Create
              </Button>
            </div>
          </div>

          {workspaces.length === 0 && (
            <EmptyState
              icon={Users}
              title="No workspace yet."
              description="Agency mode needs the Agency plan. Create a workspace above to group client sites, invite your team, and generate branded client reports. Your personal sites keep working exactly as today."
            />
          )}

          {detail && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary" className={cn('capitalize', ROLE_TONE[detail.myRole] ?? '')}>your role: {detail.myRole}</Badge>
                <span className="text-xs text-muted-foreground">{detail.clients.length} clients · {selected?.siteCount ?? 0} sites</span>
              </div>

              {/* Clients */}
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-sm">Clients</CardTitle></CardHeader>
                <CardContent className="space-y-2 p-5 pt-0">
                  {detail.clients.length === 0 && <p className="text-xs text-muted-foreground">No clients yet — create one, then assign workspace sites to it.</p>}
                  {detail.clients.map((c) => (
                    <div key={c.id} className="rounded-xl border border-border/60 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold">{c.name}</p>
                        <span className="text-[11px] text-muted-foreground">{c.sites.length} site{c.sites.length === 1 ? '' : 's'}</span>
                      </div>
                      {c.sites.length > 0 && (
                        <ul className="mt-1.5 space-y-0.5">
                          {c.sites.map((s) => (
                            <li key={s.id} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                              <Link2 className="size-3" /> {s.name}
                              {!s.isActive && <span className="text-[10px]">(inactive)</span>}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                  {canManage && (
                    <div className="flex gap-2 pt-1">
                      <Input aria-label="New client name" placeholder="New client name" value={clientName} onChange={(e) => setClientName(e.target.value)} className="max-w-xs" />
                      <Button size="sm" variant="outline" disabled={busy !== null || clientName.trim().length < 2} onClick={() => call('create-client', async () => {
                        await post('/api/agency/clients', { workspaceId: detail.workspace.id, name: clientName.trim() });
                        setClientName('');
                        return 'Client created — assign your sites below.';
                      })}>
                        {busy === 'create-client' ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <Plus className="mr-1.5 size-3.5" />} Add client
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Site assignment */}
              {canAssign && detail.unassignedSites.length > 0 && (
                <Card>
                  <CardHeader className="pb-2"><CardTitle className="text-sm">Assign sites to clients</CardTitle></CardHeader>
                  <CardContent className="space-y-2 p-5 pt-0">
                    {detail.unassignedSites.map((s) => (
                      <AssignRow
                        key={s.id}
                        site={s}
                        clients={detail.clients}
                        busy={busy !== null}
                        onAssign={(clientId) => call(`assign:${s.id}`, async () => {
                          await post(`/api/agency/clients/${clientId}/sites`, { siteId: s.id });
                          return `“${s.name}” assigned.`;
                        })}
                      />
                    ))}
                    {detail.clients.length === 0 && (
                      <p className="text-[11px] text-muted-foreground/70">Create a client first, then assign sites to it.</p>
                    )}
                  </CardContent>
                </Card>
              )}

              {/* Team */}
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-sm">Team</CardTitle></CardHeader>
                <CardContent className="space-y-2 p-5 pt-0">
                  {detail.members.length === 0 && <p className="text-xs text-muted-foreground">Just you (owner) so far.</p>}
                  {detail.members.map((m) => (
                    <div key={m.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-border/60 px-2.5 py-1.5 text-xs">
                      <span className="font-medium">{m.name ?? m.email ?? 'Member'}</span>
                      <Badge variant="secondary" className={cn('text-[10px] capitalize', ROLE_TONE[m.role] ?? '')}>{m.role}</Badge>
                    </div>
                  ))}
                  {canManage && (
                    <div className="flex flex-wrap items-end gap-2 pt-1">
                      <label htmlFor="invite-email" className="text-xs">Email (optional)
                        <Input id="invite-email" placeholder="teammate@agency.com" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} className="mt-1 w-56" />
                      </label>
                      <label htmlFor="invite-role" className="text-xs">Role
                        <Select value={inviteRole} onValueChange={setInviteRole}>
                          <SelectTrigger id="invite-role" className="mt-1 w-36"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="viewer">Viewer</SelectItem>
                            <SelectItem value="manager">Manager</SelectItem>
                            <SelectItem value="admin">Admin</SelectItem>
                          </SelectContent>
                        </Select>
                      </label>
                      <Button size="sm" disabled={busy !== null} onClick={() => call('invite', async () => {
                        const data = await post('/api/agency/members', {
                          workspaceId: detail.workspace.id, role: inviteRole,
                          ...(inviteEmail.trim() ? { email: inviteEmail.trim() } : {}),
                        });
                        setInviteUrl(data.inviteUrl as string);
                        setInviteEmail('');
                        return 'Invitation created — share the one-time link below.';
                      })}>
                        {busy === 'invite' ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : null} Invite member
                      </Button>
                    </div>
                  )}
                  {inviteUrl && (
                    <div className="flex items-center gap-2 rounded-xl border border-sky-500/30 bg-sky-500/5 p-3">
                      <p className="min-w-0 flex-1 truncate font-mono text-[11px]">{inviteUrl}</p>
                      <Button size="sm" variant="ghost" onClick={() => {
                        try { void navigator.clipboard.writeText(inviteUrl); setCopied(true); } catch { /* noop */ }
                      }}>
                        {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {copied ? 'Copied' : 'Copy'}
                      </Button>
                    </div>
                  )}
                  <p className="text-[11px] text-muted-foreground/70">Links are single-use, expire in 7 days, and can never grant above your own role.</p>
                </CardContent>
              </Card>

              {/* Brand */}
              {canManage && (
                <Card>
                  <CardHeader className="pb-2"><CardTitle className="text-sm">Report brand (white-label foundation)</CardTitle></CardHeader>
                  <CardContent className="space-y-3 p-5 pt-0">
                    <div className="grid gap-3 sm:grid-cols-3">
                      <label htmlFor="brand-name" className="text-xs">Agency / brand name
                        <Input id="brand-name" value={brand.brandName} onChange={(e) => setBrand({ ...brand, brandName: e.target.value })} className="mt-1" placeholder="Acme SEO" />
                      </label>
                      <label htmlFor="brand-logo" className="text-xs">Logo URL (https)
                        <Input id="brand-logo" value={brand.brandLogoUrl} onChange={(e) => setBrand({ ...brand, brandLogoUrl: e.target.value })} className="mt-1" placeholder="https://…" />
                      </label>
                      <label htmlFor="brand-accent" className="text-xs">Accent color
                        <Input id="brand-accent" type="color" value={brand.brandAccent} onChange={(e) => setBrand({ ...brand, brandAccent: e.target.value })} className="mt-1 h-9 w-20 p-1" />
                      </label>
                    </div>
                    <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => call('brand', async () => {
                      const res = await fetch(`/api/agency/workspaces/${detail.workspace.id}`, {
                        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          brandName: brand.brandName.trim() || null,
                          brandLogoUrl: brand.brandLogoUrl.trim() || null,
                          brandAccent: brand.brandAccent,
                        }),
                      });
                      const json = await res.json();
                      if (!res.ok || !json.ok) throw new Error(json?.error || 'Save failed');
                      return 'Brand saved — client reports carry this identity.';
                    })}>
                      {busy === 'brand' ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : null} Save brand
                    </Button>
                  </CardContent>
                </Card>
              )}
            </div>
          )}
          {msg && <p className="text-xs text-muted-foreground">{msg}</p>}
        </>
      )}
    </div>
  );
}

function AssignRow({
  site, clients, busy, onAssign,
}: {
  site: { id: string; name: string; url: string };
  clients: Array<{ id: string; name: string }>;
  busy: boolean;
  onAssign: (clientId: string) => void;
}) {
  const [clientId, setClientId] = useState('');
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/60 px-2.5 py-2">
      <span className="min-w-0 flex-1 truncate text-xs font-medium">{site.name}</span>
      <Select value={clientId} onValueChange={setClientId} disabled={clients.length === 0}>
        <SelectTrigger className="w-44" data-testid={`assign-client-${site.id}`}><SelectValue placeholder="Choose client" /></SelectTrigger>
        <SelectContent>
          {clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
        </SelectContent>
      </Select>
      <Button size="sm" variant="outline" disabled={busy || !clientId} onClick={() => onAssign(clientId)}>
        Assign
      </Button>
    </div>
  );
}
