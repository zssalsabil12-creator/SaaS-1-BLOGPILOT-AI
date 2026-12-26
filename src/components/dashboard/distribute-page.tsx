'use client';

import { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Loader2, Share2 } from 'lucide-react';
import { PageHeader, EmptyState, InlineError, ListSkeleton, IntelligenceLoopBreadCrumb } from './dashboard-primitives';

const CHANNELS = ['linkedin', 'x', 'facebook', 'reddit', 'email', 'video-script'] as const;

export function DistributePage() {
  const [title, setTitle] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [selected, setSelected] = useState<string[]>(['linkedin', 'x']);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [variants, setVariants] = useState<Record<string, string> | null>(null);

  const toggle = (c: string) => setSelected((s) => (s.includes(c) ? s.filter((x) => x !== c) : [...s, c]));

  const run = async () => {
    if (title.trim().length < 5 || selected.length === 0 || loading) return;
    setLoading(true);
    setError(null);
    setVariants(null);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 45_000);
    try {
      const res = await fetch('/api/growth/distribute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title.trim(), excerpt, channels: selected }),
        signal: controller.signal,
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Repurpose failed');
      setVariants(json.data.variants as Record<string, string>);
    } catch (err) {
      setError(controller.signal.aborted
        ? 'AI distribution timed out. Check the AI provider and retry.'
        : err instanceof Error ? err.message : 'Repurpose failed');
    } finally {
      window.clearTimeout(timeoutId);
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        title="Repurpose & distribute"
        description="Secondary to SEO — native variants for each channel. Review before posting."
        icon={Share2}
      />
      <IntelligenceLoopBreadCrumb activeStep="publish" />
      <Card><CardContent className="space-y-3 p-4">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Article title" />
        <Textarea value={excerpt} onChange={(e) => setExcerpt(e.target.value)} placeholder="Paste excerpt or summary…" rows={3} />
        <div className="flex flex-wrap gap-2">
          {CHANNELS.map((c) => (
            <button key={c} onClick={() => toggle(c)} className={`rounded-full border px-3 py-1.5 text-xs capitalize transition-colors ${selected.includes(c) ? 'border-foreground/30 bg-muted text-foreground' : 'border-border text-muted-foreground'}`}>
              {c === 'linkedin' ? 'LinkedIn' : c.replace('-', ' ')}
            </button>
          ))}
        </div>
        <div className="flex justify-end"><Button size="sm" disabled={loading || title.trim().length < 5 || selected.length === 0} onClick={run}>{loading ? <Loader2 className="mr-1 size-4 animate-spin" /> : null} Generate variants</Button></div>
      </CardContent></Card>
      {error && <InlineError message={error} onRetry={() => { void run(); }} />}
      {loading && <ListSkeleton rows={2} />}
      {!loading && !error && !variants && (
        <EmptyState
          icon={Share2}
          title="No variants yet"
          description="Enter an article title, pick at least one channel, and generate native variants to review before posting."
        />
      )}
      {variants && (
        <div className="space-y-3">
          {Object.entries(variants).map(([ch, text]) => (
            <Card key={ch}><CardContent className="p-4">
              <p className="mb-1 text-xs font-semibold">{ch === 'linkedin' ? 'LinkedIn' : ch.replace('-', ' ')}</p>
              <p className="whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">{text}</p>
              <Button size="sm" variant="outline" className="mt-2" onClick={() => { try { navigator.clipboard.writeText(text); } catch { /* noop */ } }}>Copy</Button>
            </CardContent></Card>
          ))}
        </div>
      )}
    </div>
  );
}
