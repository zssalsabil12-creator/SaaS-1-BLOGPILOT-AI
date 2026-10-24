'use client';

import { useEffect, useState } from 'react';
import { Activity, ArrowLeft, BarChart3, FileText, Globe, LogOut, Users, Wallet, Zap } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

type Overview = {
  users: number; articles: number; sites: number;
  ai: { operations: number; creditsCharged: number; outputChars: number };
  subscriptions: Array<{ plan: string; count: number }>;
  revenue: { events: number; amountCents: number };
  recentUsers: Array<{ id: string; email: string | null; name: string | null; role: string; credits: number; createdAt: string; subscription: { plan: string; status: string } | null }>;
};

function Metric({ icon: Icon, label, value, detail }: { icon: typeof Users; label: string; value: string | number; detail: string }) {
  return <Card className="rounded-2xl border-border/70 bg-card/80 shadow-sm"><CardContent className="p-5"><div className="flex items-center justify-between"><span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</span><Icon className="size-4 text-brand" /></div><div className="mt-3 text-3xl font-bold tracking-tight">{value}</div><p className="mt-1 text-xs text-muted-foreground">{detail}</p></CardContent></Card>;
}

export default function AdminPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/admin/overview').then(async (res) => {
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Unable to load admin dashboard');
      setData(json.data);
    }).catch((err) => setError(err instanceof Error ? err.message : 'Unable to load admin dashboard'));
  }, []);

  const signOut = async () => { await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {}); window.location.href = '/login'; };
  const money = data ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(data.revenue.amountCents / 100) : '$0.00';

  if (error) return <main className="min-h-screen bg-background p-8"><Card className="mx-auto max-w-xl"><CardContent className="p-8"><h1 className="text-xl font-bold">Admin access</h1><p className="mt-2 text-sm text-destructive">{error}</p><Link href="/dashboard" className="mt-5 inline-flex text-sm underline">Back to workspace</Link></CardContent></Card></main>;
  if (!data) return <main className="min-h-screen bg-background p-8"><div className="mx-auto max-w-7xl animate-pulse"><div className="h-10 w-72 rounded bg-muted" /><div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-32 rounded-2xl bg-muted" />)}</div></div></main>;

  return <main className="blogpilot-admin-shell min-h-screen bg-[#F4F4F1]"><header className="sticky top-0 z-20 border-b border-border/80 bg-background/95 backdrop-blur"><div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4"><div><div className="flex items-center gap-2"><span className="rounded-lg bg-foreground px-2.5 py-1 font-bold text-background">B.</span><span className="font-semibold">BlogPilot Admin</span><Badge variant="outline">Owner</Badge></div><p className="mt-1 text-xs text-muted-foreground">Platform control center</p></div><div className="flex items-center gap-2"><div className="flex items-center gap-2"><Button variant="ghost" size="sm" asChild><Link href="/admin/users"><Users className="mr-2 size-4" />Users</Link></Button><Button variant="ghost" size="sm" asChild><Link href="/dashboard"><ArrowLeft className="mr-2 size-4" />Workspace</Link></Button></div><Button variant="outline" size="sm" onClick={signOut}><LogOut className="mr-2 size-4" />Sign out</Button></div></div></header>

    <div className="mx-auto max-w-7xl px-5 py-8"><section><div className="mb-5"><h1 className="text-2xl font-bold tracking-tight">Platform overview</h1><p className="mt-1 text-sm text-muted-foreground">Live operational data from the BlogPilot database. No synthetic metrics</p></div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><Metric icon={Users} label="Users" value={data.users} detail="Registered accounts" /><Metric icon={FileText} label="Articles" value={data.articles} detail="Across all accounts" /><Metric icon={Globe} label="Connected sites" value={data.sites} detail="Publishing destinations" /><Metric icon={Wallet} label="Recorded revenue" value={money} detail={`${data.revenue.events} verified events`} /></div>
    </section>

    <section className="mt-8 grid gap-5 lg:grid-cols-3"><Card className="lg:col-span-2 rounded-2xl"><CardHeader><CardTitle className="flex items-center gap-2 text-base"><Activity className="size-4 text-brand" />AI operations</CardTitle></CardHeader><CardContent><div className="grid gap-5 sm:grid-cols-3"><div><p className="text-xs text-muted-foreground">Operations</p><p className="mt-1 text-2xl font-bold">{data.ai.operations}</p></div><div><p className="text-xs text-muted-foreground">Credits charged</p><p className="mt-1 text-2xl font-bold">{data.ai.creditsCharged}</p></div><div><p className="text-xs text-muted-foreground">Output characters</p><p className="mt-1 text-2xl font-bold">{data.ai.outputChars.toLocaleString()}</p></div></div></CardContent></Card>
      <Card className="rounded-2xl"><CardHeader><CardTitle className="flex items-center gap-2 text-base"><BarChart3 className="size-4 text-brand" />Plans</CardTitle></CardHeader><CardContent className="space-y-3">{data.subscriptions.length ? data.subscriptions.map((s) => <div key={s.plan} className="flex items-center justify-between text-sm"><span className="capitalize">{s.plan}</span><span className="font-semibold tabular-nums">{s.count}</span></div>) : <p className="text-sm text-muted-foreground">No subscriptions recorded</p>}</CardContent></Card>
    </section>

    <section className="mt-8"><Card className="rounded-2xl"><CardHeader><CardTitle className="flex items-center gap-2 text-base"><Users className="size-4 text-brand" />Recent accounts</CardTitle></CardHeader><CardContent><div className="overflow-x-auto"><table className="w-full min-w-[700px] text-sm"><thead><tr className="border-b text-left text-xs uppercase tracking-wider text-muted-foreground"><th className="px-3 py-3">Account</th><th className="px-3 py-3">Role</th><th className="px-3 py-3">Plan</th><th className="px-3 py-3">Credits</th><th className="px-3 py-3">Created</th></tr></thead><tbody>{data.recentUsers.map((u) => <tr key={u.id} className="border-b last:border-0"><td className="px-3 py-3"><div className="font-medium">{u.name || 'Unnamed'}</div><div className="text-xs text-muted-foreground">{u.email || '—'}</div></td><td className="px-3 py-3 capitalize">{u.role}</td><td className="px-3 py-3 capitalize">{u.subscription?.plan || 'free'}</td><td className="px-3 py-3 tabular-nums">{u.credits}</td><td className="px-3 py-3 text-muted-foreground">{new Date(u.createdAt).toLocaleDateString()}</td></tr>)}</tbody></table></div></CardContent></Card></section>

    <section className="mt-8 grid gap-4 sm:grid-cols-3"><Card><CardContent className="p-5"><Zap className="size-5 text-brand" /><p className="mt-3 font-semibold">AI infrastructure</p><p className="mt-1 text-xs text-muted-foreground">Provider health, quotas and failover controls will live here in Phase 2.</p></CardContent></Card><Card><CardContent className="p-5"><Wallet className="size-5 text-brand" /><p className="mt-3 font-semibold">Billing operations</p><p className="mt-1 text-xs text-muted-foreground">Plans, payments, refunds and reconciliation will be added in Phase 3.</p></CardContent></Card><Card><CardContent className="p-5"><BarChart3 className="size-5 text-brand" /><p className="mt-3 font-semibold">Product analytics</p><p className="mt-1 text-xs text-muted-foreground">Acquisition, tool funnel and retention controls will be added in Phase 4.</p></CardContent></Card></section>
    </div></main>;
}
