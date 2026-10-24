'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Loader2, Users } from 'lucide-react';

/**
 * One-time invitation acceptance (Phase 11 §11). Requires an account first —
 * anonymous visitors are sent to signup and return to this link. The token
 * is single-use and expiring; the server enforces everything.
 */
export default function InvitePage() {
  const params = useParams<{ token: string }>();
  const token = Array.isArray(params.token) ? params.token[0] : params.token;
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const accept = async () => {
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch('/api/agency/invites/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Accept failed');
      setResult({ ok: true, text: `Welcome — you joined as ${json.data.role}. Open your dashboard to switch context.` });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Accept failed';
      const needsAccount = /sign in/i.test(message);
      setResult({
        ok: false,
        text: needsAccount
          ? 'Sign in (or create an account) first, then open this invite link again — it stays valid.'
          : message,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4">
      <div className="mb-4 flex size-11 items-center justify-center rounded-2xl bg-foreground text-background">
        <Users className="size-5" />
      </div>
      <h1 className="text-2xl font-bold tracking-tight">Workspace invitation</h1>
      <p className="mt-1 text-center text-sm text-muted-foreground">
        One-time link, expires in 7 days. Your role is assigned by the inviter — it can never exceed theirs
      </p>
      <Card className="mt-6 w-full">
        <CardContent className="space-y-3 p-5">
          {!result?.ok && (
            <Button className="w-full" disabled={busy} onClick={accept}>
              {busy ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : null} Accept invitation
            </Button>
          )}
          {result && (
            <p className={result.ok ? 'text-sm text-emerald-500' : 'text-sm text-red-400'}>{result.text}</p>
          )}
          <div className="flex justify-center gap-4 text-xs text-muted-foreground">
            <Link href="/signup" className="hover:text-foreground">Create account</Link>
            <Link href="/login" className="hover:text-foreground">Sign in</Link>
            <Link href="/dashboard" className="hover:text-foreground">Dashboard</Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
