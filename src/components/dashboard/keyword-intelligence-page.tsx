'use client';

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, TrendingUp, Target, DollarSign, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/lib/store';
import { InlineError, PageHeader, IntelligenceLoopBreadCrumb } from './dashboard-primitives';
import type { RevenueScoreResult } from '@/lib/growth/types';

interface Metrics {
  volume: number | null;
  difficulty: number | null;
  cpc: number | null;
}

interface ScoreResult extends RevenueScoreResult {
  keyword: string;
  intent: string;
  commercialIntent: { score: number; why: string };
  locale: { country: string; language: string };
  metrics: Metrics | null;
  provider: { id: string; label: string } | null;
  metricsFromCache: boolean;
  disclaimer: string;
}

const COUNTRIES = ['DZ', 'US', 'GB', 'DE', 'FR', 'ES', 'AE', 'SA', 'EG', 'IN', 'BR'];
const LANGUAGES = ['en', 'ar', 'es', 'fr', 'de', 'pt'];

function ScoreRing({ score, size = 96 }: { score: number; size?: number }) {
  const radius = (size - 8) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;
  const color = score >= 70 ? '#2E7D4F' : score >= 40 ? '#C98A2E' : '#A3362A';
  const label = score >= 70 ? 'Strong' : score >= 40 ? 'Moderate' : 'Weak';

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`Opportunity score ${score} out of 100, ${label}`}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={radius} className="progress-ring-track" strokeWidth="5" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.6s cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold tabular-nums" style={{ color }}>{score}</span>
        <span className="text-[9px] font-medium uppercase tracking-wider text-muted-foreground">{label}</span>
      </div>
    </div>
  );
}

function FactorBar({ name, value, max }: { name: string; value: number; max: number }) {
  const pct = max ? (value / max) * 100 : 0;
  const color = pct >= 70 ? 'bg-emerald-500' : pct >= 40 ? 'bg-amber-500' : 'bg-red-400';
  const label = pct >= 70 ? 'Strong' : pct >= 40 ? 'Moderate' : 'Weak';

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-foreground">{name}</span>
        <div className="flex items-center gap-2">
          <span className={cn('text-[10px] font-medium', pct >= 70 ? 'text-emerald-600 dark:text-emerald-400' : pct >= 40 ? 'text-amber-600 dark:text-amber-400' : 'text-red-500 dark:text-red-400')}>{label}</span>
          <span className="tnum text-xs font-semibold text-muted-foreground">{value}/{max}</span>
        </div>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div
          className={cn('h-full rounded-full transition-all duration-500', color)}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function KeywordIntelligencePage() {
  const setDashboardTab = useAppStore((s) => s.setDashboardTab);  const [keyword, setKeyword] = useState('');
  const [country, setCountry] = useState('US');
  const [language, setLanguage] = useState('en');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScoreResult | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsMessage, setSuggestionsMessage] = useState<string | null>(null);

  useEffect(() => {
    try {
      const preset = useAppStore.getState().consumeParams().keyword;
      if (preset) setKeyword(preset);
    } catch { /* params unavailable */ }
  }, []);

  const score = async () => {
    if (keyword.trim().length < 2 || loading) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch('/api/growth/keywords/score', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keyword: keyword.trim(), country, language }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Scoring failed');
      setResult(json.data as ScoreResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Scoring failed');
    } finally {
      setLoading(false);
    }
  };

  const findSuggestions = async () => {
    if (keyword.trim().length < 2 || suggestionsLoading) return;
    setSuggestionsLoading(true);
    setSuggestionsMessage(null);
    setSuggestions([]);
    try {
      const response = await fetch('/api/growth/keywords/suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keyword: keyword.trim(), country, language }),
      });
      const payload: unknown = await response.json();
      const json = payload as { ok?: boolean; data?: { suggestions?: unknown }; error?: string };
      if (!response.ok || !json.ok) {
        throw new Error(typeof json.error === 'string' ? json.error : 'Keyword suggestions failed');
      }
      const items = Array.isArray(json.data?.suggestions)
        ? json.data.suggestions.filter((item): item is string => typeof item === 'string').slice(0, 8)
        : [];
      setSuggestions(items);
      if (items.length === 0) setSuggestionsMessage('No suggestions were returned. Try a broader keyword.');
    } catch {
      setSuggestionsMessage('Keyword ideas are unavailable. Check the Serper server configuration and try again.');
    } finally {
      setSuggestionsLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <PageHeader
        kicker="Keyword Intelligence · 01 Discover"
        title="Which keyword should you pursue?"
        description="Beyond volume and difficulty — intent, monetization potential, ranking feasibility, and AI-visibility opportunity in one transparent score."
      />
      <IntelligenceLoopBreadCrumb activeStep="discover" />

      {/* Discovery console — open ledger, not a card */}
      <section aria-label="Score a keyword" className="border-y-2 border-foreground py-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="e.g. best espresso machine under $500"
            onKeyDown={(e) => { if (e.key === 'Enter') score(); }}
            className="h-11 flex-1 rounded-md text-[15px]"
            aria-label="Keyword to score"
          />
          <Button
            disabled={loading || keyword.trim().length < 2}
            onClick={score}
            className="btn-brand h-11 rounded-md px-5"
          >
            {loading ? <Loader2 className="size-4 animate-spin" /> : 'Score keyword'}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={suggestionsLoading || keyword.trim().length < 2}
            onClick={findSuggestions}
            className="h-11 shrink-0 rounded-md px-4"
          >
            {suggestionsLoading ? <Loader2 className="size-4 animate-spin" /> : 'Find ideas'}
          </Button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Select value={country} onValueChange={setCountry}>
            <SelectTrigger aria-label="Country" className="w-28"><SelectValue /></SelectTrigger>
            <SelectContent>
              {COUNTRIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={language} onValueChange={setLanguage}>
            <SelectTrigger aria-label="Language" className="w-24"><SelectValue /></SelectTrigger>
            <SelectContent>
              {LANGUAGES.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}
            </SelectContent>
          </Select>
          <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">Market applies to provider metrics once connected.</span>
        </div>
      </section>

      {(suggestions.length > 0 || suggestionsMessage) && (
        <section aria-label="Keyword suggestions" className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">Keyword ideas</h2>
            {suggestions.length > 0 && (
              <span className="text-xs text-muted-foreground">Google autocomplete · {suggestions.length} ideas</span>
            )}
          </div>
          {suggestionsMessage && <p role="status" className="text-sm text-muted-foreground">{suggestionsMessage}</p>}
          <div className="flex flex-wrap gap-2">
            {suggestions.map((item) => (
              <button
                type="button"
                key={item}
                onClick={() => {
                  setKeyword(item);
                  setSuggestions([]);
                  setSuggestionsMessage(null);
                  setError(null);
                }}
                className="rounded-full border border-border bg-background px-3 py-1.5 text-left text-sm transition-colors hover:border-brand hover:bg-muted"
              >
                {item}
              </button>
            ))}
          </div>
        </section>
      )}

      {error && <InlineError message={error} onRetry={score} />}

      {/* Verdict first — decision above data */}
      {result && (
        <div className="space-y-8">
          <section aria-label="Verdict" className="border-b-2 border-foreground pb-6">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-brand">
              Verdict · {result.score >= 70 ? 'Pursue' : result.score >= 40 ? 'Pursue with caution' : 'Skip for now'}
            </p>
            <div className="mt-3 flex flex-col gap-5 sm:flex-row sm:items-center">
              <ScoreRing score={result.score} />
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-[26px] font-bold leading-tight tracking-tight sm:text-[30px]">
                  “{result.keyword}”
                </h2>
                <p className="mt-1.5 font-editorial text-[17px] italic leading-snug text-muted-foreground">
                  {result.intent} intent — {result.commercialIntent.why}
                </p>
                <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.1em] text-muted-foreground">
                  {result.provider ? `Source: ${result.provider.label}${result.metricsFromCache ? ' · cached' : ''}` : 'No provider — intent scoring only'} · {result.locale.country} · {result.locale.language}
                </p>
              </div>
              <Button
                size="lg"
                className="btn-brand shrink-0 rounded-md"
                onClick={() => {
                  try { sessionStorage.setItem('pendingBriefKeyword', result.keyword); } catch { /* ignore */ }
                  setDashboardTab('content-brief');
                }}
              >
                Plan content
                <ArrowRight className="ml-1 size-4" />
              </Button>
            </div>
          </section>

          {/* Evidence ledger */}
          <section aria-label="Evidence">
            <div className="section-header mb-4">
              <span className="section-title">Evidence</span>
              <span className="font-mono text-[11px] text-muted-foreground">raw data, secondary to the verdict</span>
            </div>
            <div className="grid gap-x-6 gap-y-5 sm:grid-cols-3">
              <MetricCard
                icon={TrendingUp}
                label="Search volume"
                value={result.metrics?.volume?.toLocaleString() ?? '—'}
                sub={typeof result.metrics?.volume === 'number' ? 'monthly searches' : 'No data'}
              />
              <MetricCard
                icon={Target}
                label="Difficulty"
                value={typeof result.metrics?.difficulty === 'number' ? `${Math.round(result.metrics.difficulty)}/100` : '—'}
                sub={typeof result.metrics?.difficulty === 'number' ? 'competition level' : 'No data'}
              />
              <MetricCard
                icon={DollarSign}
                label="CPC"
                value={typeof result.metrics?.cpc === 'number' ? `$${result.metrics.cpc.toFixed(2)}` : '—'}
                sub={typeof result.metrics?.cpc === 'number' ? 'cost per click' : 'No data'}
              />
            </div>
          </section>

          {!result.provider && (
            <div className="border-l-[3px] border-amber-500 pl-4 text-xs leading-relaxed text-amber-700 dark:text-amber-400">
              Search volume and difficulty data unavailable — connect a keyword-data provider to unlock real metrics. The score above uses transparent intent heuristics only.
            </div>
          )}

          {/* Factor breakdown */}
          <section aria-label="Score breakdown">
            <div className="section-header mb-4">
              <span className="section-title">Score breakdown</span>
            </div>
            <div className="ledger">
              {result.factors.map((f) => (
                <div key={f.name} className="ledger-row">
                  <div className="min-w-0 flex-1">
                    <FactorBar name={f.name} value={f.value} max={f.max} />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Revenue verdict — copper means money */}
          <section aria-label="Revenue verdict" className="verdict-band pl-4">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-brand">Revenue verdict</p>
            <p className="mt-1 font-editorial text-[19px] italic leading-snug">{result.revenueRange ?? 'Too weak to estimate honestly.'}</p>
          </section>

          <p className="font-mono text-[11px] leading-relaxed text-muted-foreground">{result.disclaimer}</p>
        </div>
      )}
    </div>
  );
}

function MetricCard({ icon: Icon, label, value, sub }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string; sub: string }) {
  return (
    <div className="metric-card">
      <span className="metric-icon">
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="mt-2">
        <span className="metric-value">{value}</span>
        <span className="metric-label mt-0.5 block">{label}</span>
        <span className="metric-trust mt-0.5 block">{sub}</span>
      </div>
    </div>
  );
}
