'use client';

import { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Loader2, Send, Sparkles } from 'lucide-react';
import { useAppStore, type DashboardTab } from '@/lib/store';
import { isDashboardTab } from '@/lib/deep-links';
import { PageHeader, InlineError, IntelligenceLoopBreadCrumb } from './dashboard-primitives';

const SUGGESTIONS = [
  'What should I do today?',
  'Which keywords can make the most money?',
  'Which articles should I update?',
  'Why did my traffic drop?',
  'Which competitor should I attack first?',
  'Where am I missing monetization?',
  'Where am I losing AI visibility?',
];

interface AskResult {
  answer: string;
  actions: Array<{ label: string; tab: string; target?: string }>;
  note?: string;
}

export function AskEnginePage() {
  const navigateDeep = useAppStore((s) => s.navigateDeep);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AskResult | null>(null);

  const ask = async (question: string) => {
    if (!question.trim() || loading) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch('/api/growth/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: question.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Failed to answer');
      setResult(json.data as AskResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to answer');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        title="Ask your growth engine"
        description="Answers use your real workspace data and end with an action — never generic chat."
        icon={Sparkles}
      />
      <IntelligenceLoopBreadCrumb activeStep="decide" />

      <div className="flex flex-wrap justify-center gap-2">
        {SUGGESTIONS.map((s) => (
          <button key={s} onClick={() => { setQ(s); ask(s); }} className="rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground">
            {s}
          </button>
        ))}
      </div>

      <Card>
        <CardContent className="space-y-3 p-4">
          <Textarea value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Which articles need affiliate optimization?" rows={3} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) ask(q); }} />
          <div className="flex justify-end">
            <Button size="sm" disabled={loading || q.trim().length < 3} onClick={() => ask(q)}>
              {loading ? <Loader2 className="mr-1 size-4 animate-spin" /> : <Send className="mr-1 size-4" />} Ask
            </Button>
          </div>
        </CardContent>
      </Card>

      {error && <InlineError message={error} onRetry={() => ask(q)} />}
      {result && (
        <Card className="border-foreground/15">
          <CardContent className="space-y-4 p-5">
            <p className="text-sm leading-relaxed">{result.answer}</p>
            <div className="flex flex-wrap gap-2">
              {result.actions.map((a) => (
                <TakeActionButton key={a.label} action={a} />
              ))}
            </div>
            {result.note && <p className="text-[11px] text-muted-foreground">{result.note}</p>}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

/** Take Action: deep-links into the exact row/article/keyword — never a bare tab. */
function TakeActionButton({ action }: { action: { label: string; tab: string; target?: string } }) {
  const navigateDeep = useAppStore((s) => s.navigateDeep);
  const setDashboardTab = useAppStore((s) => s.setDashboardTab);
  const go = () => {
    if (!isDashboardTab(action.tab)) return;
    const tab = action.tab as DashboardTab;
    const target = action.target?.trim();
    if (target) {
      if (tab === 'opportunities') {
        navigateDeep({ tab, opportunity: target });
        return;
      }
      if ((tab === 'decay' || tab === 'monetization' || tab === 'ai-visibility') && /^[A-Za-z0-9_-]{1,64}$/.test(target)) {
        navigateDeep({ tab, article: target });
        return;
      }
      if (tab === 'competitors') {
        navigateDeep({ tab, competitor: target });
        return;
      }
      if (tab === 'keywords' || tab === 'generate-article') {
        navigateDeep({ tab, keyword: target.slice(0, 200) });
        return;
      }
    }
    setDashboardTab(tab);
  };
  return (
    <Button size="sm" variant="outline" onClick={go}>
      Take action: {action.label}
    </Button>
  );
}
