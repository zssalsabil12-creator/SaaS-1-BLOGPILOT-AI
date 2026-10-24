'use client';

import { useEffect, useMemo, useState } from 'react';
import { toast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Copy, Save, Sparkles, Trash2, Wand2, FileText, Goal, BarChart3, Globe, Layers, PenLine, Lightbulb, Check } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { PageHeader, SectionCard, InlineError, IntelligenceLoopBreadCrumb } from './dashboard-primitives';
import { useAppStore } from '@/lib/store';
import { BrandVoiceDialog, type BrandVoice } from './brand-voice-dialog';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';

type OpportunityReport = {
  query: string;
  opportunityScore: number;
  searchIntent: string;
  competitionLevel: string;
  contentGaps: string[];
  missingSubtopics: string[];
  faqOpportunities: string[];
  beatTop10Highlights: string[];
  aiRecommendations?: {
    recommended_h1?: string;
    recommended_h2?: string[];
    recommended_h3?: string[];
    suggested_faqs?: string[];
    top_improvements?: string[];
  };
  serpError?: string;
};

const LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'ar', label: 'العربية' },
  { value: 'es', label: 'Español' },
  { value: 'fr', label: 'Français' },
  { value: 'de', label: 'Deutsch' },
  { value: 'zh', label: '中文' },
  { value: 'ja', label: '日本語' },
  { value: 'pt', label: 'Português' },
  { value: 'ru', label: 'Русский' },
];

const INTENTS = [
  { value: 'informational', label: 'Informational' },
  { value: 'commercial', label: 'Commercial' },
  { value: 'transactional', label: 'Transactional' },
];

const TONES = [
  { value: 'professional', label: 'Professional' },
  { value: 'casual', label: 'Casual' },
  { value: 'persuasive', label: 'Persuasive' },
  { value: 'technical', label: 'Technical' },
  { value: 'conversational', label: 'Conversational' },
];

const LENGTHS = [
  { value: 'short', label: 'Short (~500 words)' },
  { value: 'medium', label: 'Medium (~1,200 words)' },
  { value: 'long', label: 'Long (~2,000+ words)' },
];

export default function GenerateArticle({ opportunityParam }: { opportunityParam?: string | null }) {
  const [analysis, setAnalysis] = useState<OpportunityReport | null>(null);
  const [title, setTitle] = useState('');
  const [customBrief, setCustomBrief] = useState('Please write a well-structured, SEO-optimized article with headings, short paragraphs, and a strong conclusion.');
  const [language, setLanguage] = useState('en');
  const [intent, setIntent] = useState('informational');
  const [tone, setTone] = useState('professional');
  const [length, setLength] = useState('medium');
  const [article, setArticle] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [brandVoice, setBrandVoice] = useState<BrandVoice | null>(null);
  const credits = useAppStore(s => s.user?.credits ?? 0);
  const openEditor = useAppStore(s => s.openEditor);

  useEffect(() => {
    if (opportunityParam) {
      try {
        const decoded = decodeOpportunity(opportunityParam);
        setAnalysis(decoded);
        setTitle(decoded.query || 'New Article');
      } catch {
        setError('Unable to parse opportunity payload.');
      }
      return;
    }
    try {
      const pending = sessionStorage.getItem('pendingOpportunity');
      if (pending) {
        sessionStorage.removeItem('pendingOpportunity');
        setTitle(pending);
      } else {
        // Deep link seed (?tab=generate-article&seed=…) — prefill only.
        try {
          const seed = useAppStore.getState().consumeParams().seed;
          if (seed) setTitle(seed.slice(0, 200));
        } catch { /* params unavailable */ }
      }
    } catch {}
  }, [opportunityParam]);

  useEffect(() => {
    fetch('/api/settings/brand-voice')
      .then(r => (r.ok ? r.json() : null))
      .then(j => {
        const bv = j?.data?.brandVoice;
        if (bv && (bv.name || bv.description)) setBrandVoice(bv);
      })
      .catch(() => {});
  }, []);

  const suggestedHeadings = useMemo(() => {
    if (analysis?.aiRecommendations?.recommended_h2?.length) return analysis.aiRecommendations.recommended_h2;
    return analysis?.missingSubtopics?.slice(0, 6) || [];
  }, [analysis]);

  const wordCount = useMemo(() => article.trim().split(/\s+/).filter(Boolean).length, [article])

  async function handleGenerate() {
    if (!title.trim()) return setError('Please provide an article title.');
    setError(null);
    setLoading(true);
    setArticle('');
    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title.trim(), query: analysis?.query || title, analysis, instructions: customBrief, language, intent, tone, length, brandVoice: brandVoice && (brandVoice.name || brandVoice.description) ? brandVoice : undefined }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload?.error || 'Article generation failed.');
        toast.error(payload?.error || 'Failed');
      } else {
        setArticle(payload.article || payload.data?.article || '');
        toast.success('Article generated!');
        // refresh credits silently
        fetch('/api/auth/me').then(r => r.ok ? r.json() : null).then(j => { if (j?.user) useAppStore.getState().login(j.user) }).catch(()=>{})
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Network error.'));
      toast.error(getErrorMessage(err, 'Network error'));
    } finally {
      setLoading(false);
    }
  }

  async function handleCopy() {
    if (!article) return;
    await navigator.clipboard.writeText(article);
    toast.success('Copied to clipboard!');
  }

  async function handleSaveDraft(openInEditor = false) {
    if (!article) return;
    try {
      const res = await fetch('/api/articles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, content: article, slug: title.toLowerCase().replace(/\s+/g, '-'), excerpt: article.slice(0, 200), targetKeyword: analysis?.query || title, language, intent, tone, length }),
      });
      const payload = await res.json();
      if (!res.ok) toast.error(payload?.error || 'Failed to save.');
      else {
        toast.success('Draft saved!');
        if (openInEditor && payload?.data?.article?.id) openEditor(payload.data.article.id);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to save.'));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Write from intelligence"
        description="Built from keyword intent, competitor gaps, strategy, brand voice, and affiliate openings — not from a bare prompt."
        icon={PenLine}
        kicker="Create · 04 Create"
        action={<Badge className="bg-emerald-500/15 text-emerald-300 border-emerald-500/20 hidden sm:inline-flex"><Sparkles className="mr-1 h-3 w-3" />1 credit per article • {credits} left</Badge>}
      />
      <IntelligenceLoopBreadCrumb activeStep="create" />

      <div className="grid gap-4 lg:grid-cols-[1.7fr_1fr]">
        {/* Main form */}
        <div className="space-y-4">
          <SectionCard title="Article brief" icon={FileText}>
            <div className="space-y-4">
              <div>
                <label htmlFor="article-title" className="block text-xs font-medium text-muted-foreground mb-1.5">Article title *</label>
                <Input id="article-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Best budget espresso machines for beginners" />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">Language</label>
                  <Select value={language} onValueChange={setLanguage}>
                    <SelectTrigger className="w-full bg-muted/40 border-border rounded-xl"><SelectValue /></SelectTrigger>
                    <SelectContent>{LANGUAGES.map(l => <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">Intent</label>
                  <Select value={intent} onValueChange={setIntent}>
                    <SelectTrigger className="w-full bg-muted/40 border-border rounded-xl"><SelectValue /></SelectTrigger>
                    <SelectContent>{INTENTS.map(i => <SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">Tone</label>
                  <Select value={tone} onValueChange={setTone}>
                    <SelectTrigger className="w-full bg-muted/40 border-border rounded-xl"><SelectValue /></SelectTrigger>
                    <SelectContent>{TONES.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">Length</label>
                  <Select value={length} onValueChange={setLength}>
                    <SelectTrigger className="w-full bg-muted/40 border-border rounded-xl"><SelectValue /></SelectTrigger>
                    <SelectContent>{LENGTHS.map(l => <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <label htmlFor="writer-brief" className="block text-xs font-medium text-muted-foreground mb-1.5">Writer brief</label>
                <Textarea id="writer-brief" value={customBrief} onChange={(e) => setCustomBrief(e.target.value)} rows={4} placeholder="Instructions for the AI writer…" />
                <p className="text-[11px] text-muted-foreground mt-1.5">Tip: mention target audience, must-include facts, or CTA.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={handleGenerate} disabled={loading} className="btn-brand rounded-xl font-semibold">
                  {loading ? 'Generating…' : 'Generate article'}<Wand2 className="ml-2 h-4 w-4" />
                </Button>
                <Button variant="outline" onClick={() => { setArticle(''); setError(null) }} className="rounded-xl"><Trash2 className="mr-2 h-4 w-4" />Clear</Button>
                {brandVoice?.name ? (
                  <Badge className="bg-violet-500/15 text-violet-300 border-violet-500/20"><Sparkles className="mr-1 size-3" />{brandVoice.name}</Badge>
                ) : null}
                <BrandVoiceDialog onSaved={setBrandVoice}>
                  <Button variant="ghost" size="sm" className="rounded-xl text-muted-foreground"><Sparkles className="mr-1.5 size-3.5 text-violet-600 dark:text-violet-300" />Brand Voice</Button>
                </BrandVoiceDialog>
                {credits <= 2 && <span className="inline-flex items-center text-xs text-amber-700 dark:text-amber-300 ml-1">Low credits — consider upgrading</span>}
              </div>
              {error && <InlineError message={error} />}
            </div>
          </SectionCard>

          {suggestedHeadings.length > 0 && (
            <SectionCard title="Suggested headings" icon={Layers} description="From SERP analysis — proven to cover gaps">
              <div className="grid gap-2 sm:grid-cols-2">
                {suggestedHeadings.map((h, i) => (
                  <div key={i} className="group flex items-center gap-2 rounded-xl border border-border bg-muted/30 px-3 py-2.5 text-sm text-foreground hover:border-brand/30 hover:bg-brand/5 transition-colors">
                    <span className="size-6 rounded-lg bg-brand/10 text-brand flex items-center justify-center text-xs font-medium shrink-0">{i + 1}</span>
                    <span className="truncate">{h}</span>
                    <button onClick={() => setCustomBrief(prev => prev + `\n- Include section: ${h}`)} className="ml-auto opacity-0 group-hover:opacity-100 text-xs text-brand hover:underline">Add</button>
                  </div>
                ))}
              </div>
            </SectionCard>
          )}
        </div>

        {/* Analysis snapshot */}
        <div className="space-y-4">
          <SectionCard title="Analysis snapshot" icon={BarChart3} description={analysis ? `Based on “${analysis.query}”` : 'Connect from Opportunities'}>
            {analysis ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: 'Query', value: analysis.query, icon: Goal },
                    { label: 'Intent', value: analysis.searchIntent },
                    { label: 'Score', value: `${analysis.opportunityScore}/100` },
                    { label: 'Competition', value: analysis.competitionLevel },
                  ].map((item) => (
                    <div key={item.label} className="rounded-xl border border-border/50 bg-card/40 px-3 py-2.5">
                      <p className="text-[11px] text-muted-foreground">{item.label}</p>
                      <p className="text-sm font-medium text-foreground truncate">{item.value || '—'}</p>
                    </div>
                  ))}
                </div>
                {analysis.aiRecommendations && (
                  <div className="rounded-xl border border-cyan-500/15 bg-cyan-500/5 p-3">
                    <p className="text-xs font-semibold text-cyan-700 dark:text-cyan-300 flex items-center gap-1.5"><Lightbulb className="size-3.5" />AI recommendations</p>
                    <div className="mt-2 space-y-1.5 text-xs text-muted-foreground">
                      {analysis.aiRecommendations.recommended_h1 && <p><span className="text-foreground font-medium">H1:</span> {analysis.aiRecommendations.recommended_h1}</p>}
                      {analysis.aiRecommendations.recommended_h2?.length ? (
                        <ul className="list-disc pl-4 space-y-0.5">{analysis.aiRecommendations.recommended_h2.slice(0, 4).map((h, i) => <li key={i}>{h}</li>)}</ul>
                      ) : null}
                    </div>
                  </div>
                )}
                {analysis.contentGaps?.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-muted-foreground mb-1.5">Content gaps to exploit</p>
                    <div className="flex flex-wrap gap-1.5">{analysis.contentGaps.slice(0, 5).map(g => <Badge key={g} variant="secondary" className="bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20 text-[11px]">{g}</Badge>)}</div>
                  </div>
                )}
              </div>
            ) : (
              <div className="py-6 text-center">
                <div className="size-10 rounded-xl bg-muted flex items-center justify-center mx-auto mb-3"><BarChart3 className="size-5 text-muted-foreground" /></div>
                <p className="text-sm text-muted-foreground">No analysis attached</p>
                <p className="text-xs text-muted-foreground mt-1">Open <span className="font-medium text-brand">SEO Opportunities</span> and click “Build a Better Article” to prefill this page with live data.</p>
              </div>
            )}
          </SectionCard>

          <div className="card-premium rounded-2xl p-4">
            <p className="text-xs font-semibold text-foreground flex items-center gap-1.5"><Globe className="size-3.5 text-cyan-600 dark:text-cyan-400" /> What happens next?</p>
            <ol className="mt-2 space-y-1.5 text-xs text-muted-foreground">
              <li className="flex gap-2"><Check className="size-3.5 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />AI writes a structured, fact-checked draft</li>
              <li className="flex gap-2"><Check className="size-3.5 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />You edit in the Editor and run the quality gate</li>
              <li className="flex gap-2"><Check className="size-3.5 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />One-click publish to your connected site</li>
            </ol>
          </div>
        </div>
      </div>

      {article && (
        <SectionCard
          title={`Generated article · ${wordCount.toLocaleString()} words`}
          icon={FileText}
          action={
            <div className="flex items-center gap-1.5">
              <Button variant="outline" size="sm" onClick={() => handleSaveDraft(false)} className="rounded-xl h-8"><Save className="mr-1 h-3.5 w-3.5" /> Save</Button>
              <Button variant="outline" size="sm" onClick={handleCopy} className="rounded-xl h-8"><Copy className="mr-1 h-3.5 w-3.5" /> Copy</Button>
              <Button size="sm" onClick={() => handleSaveDraft(true)} className="btn-brand rounded-xl h-8"><PenLine className="mr-1 h-3.5 w-3.5" /> Open editor</Button>
            </div>
          }
        >
          <div className="rounded-xl border border-border bg-muted/30 p-5 max-h-[560px] overflow-auto">
            <pre className="whitespace-pre-wrap break-words font-mono text-[13px] leading-7 text-foreground">{article}</pre>
          </div>
        </SectionCard>
      )}
    </div>
  );
}

function decodeOpportunity(value: string) {
  try { return JSON.parse(decodeURIComponent(value)); } catch {
    try { return JSON.parse(atob(value)); } catch { return JSON.parse(atob(decodeURIComponent(value))); }
  }
}
