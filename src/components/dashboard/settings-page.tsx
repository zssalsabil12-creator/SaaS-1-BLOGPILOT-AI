'use client';

import { useState, useEffect } from 'react';
import { useAppStore } from '@/lib/store';
import { toast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Settings as SettingsIcon, UserRound, Sparkles, TriangleAlert, Loader2, Trash2, ShieldCheck } from 'lucide-react';
import { PageHeader, SectionCard, InlineNotice, CardSkeleton } from './dashboard-primitives';
import { getErrorMessage } from '@/lib/catch-unknown';
import type { BrandVoice } from './brand-voice-dialog';

function toLines(arr?: string[]) {
  return (arr || []).join('\n');
}
function fromLines(text: string, cap: number): string[] {
  return text.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, cap);
}

const inputCls = 'rounded-lg border-border/80 bg-card/70 transition-colors placeholder:text-muted-foreground/70 focus-visible:border-brand focus-visible:ring-brand/20';

export function SettingsPage() {
  const user = useAppStore((s) => s.user);
  const logout = useAppStore((s) => s.logout);
  const setDashboardTab = useAppStore((s) => s.setDashboardTab);

  const [bvLoading, setBvLoading] = useState(true);
  const [bvSaving, setBvSaving] = useState(false);
  const [bvDirty, setBvDirty] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [audience, setAudience] = useState('');
  const [dos, setDos] = useState('');
  const [donts, setDonts] = useState('');
  const [banned, setBanned] = useState('');
  const [accountName, setAccountName] = useState(user?.name || '');
  const [accountSaving, setAccountSaving] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);

  const [delOpen, setDelOpen] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState('');
  const [password, setPassword] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/settings/brand-voice')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (cancelled) return;
        const bv: BrandVoice | null = j?.data?.brandVoice;
        if (bv) {
          setName(bv.name || '');
          setDescription(bv.description || '');
          setAudience(bv.audience || '');
          setDos(toLines(bv.dos));
          setDonts(toLines(bv.donts));
          setBanned(toLines(bv.bannedWords));
        }
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setBvLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const markDirty = (fn: (v: string) => void) => (v: string) => { fn(v); setBvDirty(true); };

  async function saveBrandVoice() {
    setBvSaving(true);
    try {
      const payload: BrandVoice = {
        name: name.trim() || undefined,
        description: description.trim() || undefined,
        audience: audience.trim() || undefined,
        dos: fromLines(dos, 10),
        donts: fromLines(donts, 10),
        bannedWords: fromLines(banned, 30),
      };
      const res = await fetch('/api/settings/brand-voice', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok) throw new Error(j?.error || 'Save failed');
      setBvDirty(false);
      toast.success('Brand voice saved — new articles will follow it automatically');
    } catch (e) {
      toast.error(getErrorMessage(e, 'Could not save brand voice'));
    } finally {
      setBvSaving(false);
    }
  }

  async function saveAccountName() {
    const trimmed = accountName.trim();
    if (trimmed.length < 2 || trimmed.length > 100) {
      toast.error('Name must be between 2 and 100 characters');
      return;
    }
    setAccountSaving(true);
    try {
      const res = await fetch('/api/settings/account', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: trimmed }),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j?.ok) throw new Error(j?.error || 'Could not update your name');
      useAppStore.getState().setUser(j.user);
      setAccountName(j.user.name || '');
      toast.success('Account name updated');
    } catch (e) {
      toast.error(getErrorMessage(e, 'Could not update your name'));
    } finally {
      setAccountSaving(false);
    }
  }

  async function changePassword() {
    if (newPassword.length < 8) {
      toast.error('New password must be at least 8 characters');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      toast.error('New passwords do not match');
      return;
    }
    setPasswordSaving(true);
    try {
      const res = await fetch('/api/settings/account', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j?.ok) throw new Error(j?.error || 'Could not change password');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      toast.success('Password changed successfully');
    } catch (e) {
      toast.error(getErrorMessage(e, 'Could not change password'));
    } finally {
      setPasswordSaving(false);
    }
  }

  async function deleteAccount() {
    setDeleting(true);
    try {
      const res = await fetch('/api/account', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmEmail: confirmEmail.trim(), password: password || undefined }),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j?.ok) throw new Error(j?.error || 'Deletion failed');
      toast.success('Account deleted');
      try { await fetch('/api/auth/logout', { method: 'POST' }); } catch { /*noop*/ }
      logout();
      window.location.href = '/';
    } catch (e) {
      toast.error(getErrorMessage(e, 'Could not delete account'));
      setDeleting(false);
    }
  }

  const plan = user?.subscription?.plan || 'free';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Account, writing identity, appearance, and danger zone — everything about your workspace in one place."
        icon={SettingsIcon}
        kicker="Workspace"
      />

      <SectionCard title="Identity & security" description="Your public profile, sign-in identity, and account protection." icon={UserRound}>
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Name</dt>
            <dd className="mt-1 truncate text-sm font-semibold text-foreground">{user?.name || '—'}</dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Email</dt>
            <dd className="mt-1 truncate text-sm font-medium">{user?.email || '—'}</dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Plan</dt>
            <dd className="mt-1 text-sm font-medium capitalize">{plan}</dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Credits</dt>
            <dd className="tnum mt-1 text-sm font-medium">{typeof user?.credits === 'number' ? user.credits : '—'}</dd>
          </div>
        </dl>
        <div className="mt-5 grid gap-5 border-t border-border/70 pt-5 lg:grid-cols-[1.05fr_1fr]">
          <div className="space-y-3">
            <div>
              <p className="text-sm font-semibold">Profile name</p>
              <p className="mt-0.5 text-xs text-muted-foreground">This is the name shown across your workspace.</p>
            </div>
            <div className="flex gap-2">
              <Input value={accountName} onChange={(e) => setAccountName(e.target.value)} maxLength={100} placeholder="Your name" autoComplete="name" className={inputCls} />
              <Button size="sm" className="btn-brand shrink-0 rounded-lg" disabled={accountSaving || accountName.trim() === (user?.name || '')} onClick={saveAccountName}>
                {accountSaving && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
                Save name
              </Button>
            </div>
          </div>
          <div className="space-y-3 rounded-xl border border-brand/15 bg-brand/[0.045] p-4 dark:bg-brand/[0.06]">
            <div className="flex items-start gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand"><ShieldCheck className="size-4" /></div>
              <div><p className="text-sm font-semibold">Password</p><p className="mt-0.5 text-xs text-muted-foreground">Use at least 8 characters. Your current password is required.</p></div>
            </div>
            <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
              <Input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder="Current" autoComplete="current-password" className={inputCls} />
              <Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password" autoComplete="new-password" className={inputCls} />
              <Input type="password" value={confirmNewPassword} onChange={(e) => setConfirmNewPassword(e.target.value)} placeholder="Confirm" autoComplete="new-password" className={inputCls} />
            </div>
            <Button size="sm" variant="outline" className="rounded-lg" disabled={passwordSaving || !currentPassword || !newPassword || !confirmNewPassword} onClick={changePassword}>
              {passwordSaving && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
              Change password
            </Button>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" variant="outline" className="rounded-lg" onClick={() => setDashboardTab('billing')}>
            Manage billing
          </Button>
          <Button size="sm" variant="outline" className="rounded-lg" onClick={() => setDashboardTab('usage')}>
            View usage
          </Button>
        </div>
      </SectionCard>

      <SectionCard
        title="Brand voice"
        description="Teach the AI your consistent style. Applied automatically whenever you generate content."
        icon={Sparkles}
        action={
          <Button size="sm" className="btn-brand rounded-lg" disabled={bvLoading || bvSaving || !bvDirty} onClick={saveBrandVoice}>
            {bvSaving && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
            Save changes
          </Button>
        }
      >
        {bvLoading ? (
          <CardSkeleton className="h-48" />
        ) : (
          <div className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="bv-name">Voice name</Label>
                <Input id="bv-name" className={inputCls} placeholder="e.g. Friendly expert" value={name} maxLength={80} onChange={(e) => markDirty(setName)(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bv-audience">Audience</Label>
                <Input id="bv-audience" className={inputCls} placeholder="e.g. Beginner home-baristas" value={audience} maxLength={500} onChange={(e) => markDirty(setAudience)(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bv-desc">Style description</Label>
              <Textarea id="bv-desc" className={inputCls} rows={3} maxLength={1000} placeholder="Short sentences, practical examples, no hype…" value={description} onChange={(e) => markDirty(setDescription)(e.target.value)} />
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="bv-dos">Always do (one per line)</Label>
                <Textarea id="bv-dos" className={inputCls} rows={4} placeholder={'Use second person\nAdd real examples'} value={dos} onChange={(e) => markDirty(setDos)(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bv-donts">Never do (one per line)</Label>
                <Textarea id="bv-donts" className={inputCls} rows={4} placeholder={'No clickbait\nNo fake statistics'} value={donts} onChange={(e) => markDirty(setDonts)(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bv-banned">Banned words (one per line)</Label>
                <Textarea id="bv-banned" className={inputCls} rows={4} placeholder={'revolutionary\ngame-changer'} value={banned} onChange={(e) => markDirty(setBanned)(e.target.value)} />
              </div>
            </div>
            {bvDirty && <InlineNotice tone="warning">You have unsaved changes.</InlineNotice>}
          </div>
        )}
      </SectionCard>

      <SectionCard title="Danger zone" description="Irreversible actions. Read carefully." icon={TriangleAlert} className="border-destructive/30">
        {!delOpen ? (
          <Button size="sm" variant="outline" className="rounded-xl border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setDelOpen(true)}>
            <Trash2 className="mr-1.5 size-3.5" /> Delete my account…
          </Button>
        ) : (
          <div className="space-y-3">
            <InlineNotice tone="warning">
              This permanently deletes your account, sites, articles, and opportunities. Paid subscriptions must be cancelled at your payment provider afterwards — local access is suspended immediately.
            </InlineNotice>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="del-email">Type your email to confirm</Label>
                <Input id="del-email" className={inputCls} placeholder={user?.email || 'you@example.com'} value={confirmEmail} onChange={(e) => setConfirmEmail(e.target.value)} autoComplete="off" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="del-pass">Password (if your account has one)</Label>
                <Input id="del-pass" type="password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="ghost" className="rounded-xl" onClick={() => { setDelOpen(false); setConfirmEmail(''); setPassword(''); }}>
                Cancel
              </Button>
              <Button size="sm" variant="destructive" className="rounded-xl" disabled={deleting || !confirmEmail.trim()} onClick={deleteAccount}>
                {deleting && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
                Permanently delete everything
              </Button>
            </div>
          </div>
        )}
      </SectionCard>

      <Separator className="opacity-60" />
      <p className="text-center font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">BlogPilot AI · workspace data isolation · support@blogpilot.ai</p>
    </div>
  );
}
