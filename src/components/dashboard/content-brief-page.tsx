'use client';

/**
 * Content Pipeline — one-page wizard:
 *   Keyword → AI Brief (SERP + competitor data) → Review/Edit → Generate
 *   → Affiliate links → Schedule/Publish.
 *
 * Reuses existing endpoints only: /api/content-brief, /api/generate,
 * /api/articles, /api/affiliate/insert, /api/articles/[id]/publish.
 */

import { useEffect, useMemo, useState } from 'react';
import { toast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import {
  KeyRound, ListChecks, Wand2, Megaphone, CalendarClock, Loader2, Check,
  Plus, Trash2, Copy, Save, PenLine, Globe, Lightbulb, Users, Target,
  AlertTriangle, ExternalLink, RefreshCw, X,
} from 'lucide-react';
import { PageHeader, SectionCard, InlineError, EmptyState, IntelligenceLoopBreadCrumb } from './dashboard-primitives';
import { useAppStore } from '@/lib/store';
import { getErrorMessage } from '@/lib/catch-unknown';
import { generateArticleWithPolling } from '@/lib/generate-article-client';
import type { ContentBrief, BriefOutlineItem, AffiliateMatch } from '@/lib/content-brief';
import type { BrandVoice } from './brand-voice-dialog';

const COUNTRIES = ['US', 'GB', 'DE', 'FR', 'ES', 'AE', 'SA', 'EG', 'IN', 'BR'];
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

const STEPS = [
  { label: 'Keyword', icon: KeyRound },
  { label: 'AI Brief', icon: ListChecks },
  { label: 'Generate', icon: Wand2 },
  { label: 'Affiliate', icon: Megaphone },
  { label: 'Schedule', icon: CalendarClock },
] as const;

interface OutlineRow extends BriefOutlineItem {
  include: boolean;
}

interface SiteDto {
  id: string;
  name: string;
  url: string;
  platform: string;
  isActive: boolean;
}

interface InsertResult {
  campaignId: string;
  ok: boolean;
  applied?: boolean;
  anchor?: string;
  error?: string;
}

interface GateReport {
  warnings?: string[];
  errors?: string[];
}

/** Pure: flatten the approved brief into writer instructions for /api/generate. */
function buildInstructions(
  brief: ContentBrief,
  rows: OutlineRow[],
  includedGaps: string[],
  extra: string,
): string {
  const lines: string[] = [];
  lines.push(`Target audience: ${brief.audience}`);
  lines.push(`Article angle: ${brief.angle}`);
  const headings = rows.filter((r) => r.include).map((r) => r.heading);
  if (headings.length) {
    lines.push('Include these sections in this order:');
    for (const h of headings) lines.push(`- ${h}`);
  }
  if (brief.competitorStrengths.length) lines.push(`Competitor coverage to match or exceed: ${brief.competitorStrengths.join('; ')}`);
  if (includedGaps.length) lines.push(`Cover these gaps competitors miss: ${includedGaps.join('; ')}`);
  if (brief.faqs.length) lines.push(`Answer these FAQs (add a FAQ section): ${brief.faqs.join(' | ')}`);
  for (const req of brief.seoRequirements.slice(0, 6)) lines.push(`SEO: ${req}`);
  lines.push(`Target length: approximately ${brief.depthTargetWords} words.`);
  if (extra.trim()) lines.push(`Additional instructions: ${extra.trim()}`);
  lines.push('Do NOT invent product links or affiliate URLs — the platform inserts tracked links.');
  return lines.join('\n');
}

function mapLength(words: number): 'short' | 'medium' | 'long' {
  if (words < 800) return 'short';
  if (words < 1500) return 'medium';
  return 'long';
}

export default function ContentBriefPage() {
  const setDashboardTab = useAppStore((s) => s.setDashboardTab);
  const credits = useAppStore((s) => s.user?.credits ?? 0);
  const openEditor = useAppStore((s) => s.openEditor);

  const [step, setStep] = useState(0);

  // Step 1 — keyword
  const [keyword, setKeyword] = useState('');
  const [language, setLanguage] = useState('en');
  const [briefLoading, setBriefLoading] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);

  // Brand Voice (fetched once, passed to generator)
  const [brandVoice, setBrandVoice] = useState<BrandVoice | null>(null);

  // Step 2 — editable brief
  const [brief, setBrief] = useState<ContentBrief | null>(null);
  const [rows, setRows] = useState<OutlineRow[]>([]);
  const [gaps, setGaps] = useState<Array<{ text: string; include: boolean }>>([]);
  const [extraInstructions, setExtraInstructions] = useState('');

  // Step 3 — generation
  const [article, setArticle] = useState('');
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [articleId, setArticleId] = useState<string | null>(null);
  const [savedSlug, setSavedSlug] = useState<string | null>(null);

  // Step 4 — affiliate
  const [selectedCampaigns, setSelectedCampaigns] = useState<Set<string>>(new Set());
  const [inserting, setInserting] = useState(false);
  const [insertResults, setInsertResults] = useState<InsertResult[] | null>(null);

  // Step 5 — schedule / publish
  const [sites, setSites] = useState<SiteDto[]>([]);
  const [siteId, setSiteId] = useState<string>('');
  const [when, setWhen] = useState('');
  const [scheduling, setScheduling] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [gateReport, setGateReport] = useState<GateReport | null>(null);
  const [publishUrl, setPublishUrl] = useState<string | null>(null);
  const [scheduleDone, setScheduleDone] = useState(false);

  // Deep links: ?tab=content-brief&keyword=… or sessionStorage handoff from Keywords.
  useEffect(() => {
    try {
      const fromLink = useAppStore.getState().consumeParams().keyword;
      if (fromLink) setKeyword(fromLink);
      else {
        const pending = sessionStorage.getItem('pendingBriefKeyword');
        if (pending) {
          sessionStorage.removeItem('pendingBriefKeyword');
          setKeyword(pending);
        }
      }
    } catch { /* params unavailable */ }
  }, []);

  // Load Brand Voice once so generation respects the user's voice settings.
  useEffect(() => {
    fetch('/api/settings/brand-voice')
      .then(r => (r.ok ? r.json() : null))
      .then(j => {
        const bv = j?.data?.brandVoice;
        if (bv && (bv.name || bv.description)) setBrandVoice(bv);
      })
      .catch(() => {});
  }, []);

  const includedHeadings = useMemo(() => rows.filter((r) => r.include).map((r) => r.heading), [rows]);
  const includedGaps = useMemo(() => gaps.filter((g) => g.include).map((g) => g.text), [gaps]);

  async function analyze() {
    if (keyword.trim().length < 2 || briefLoading) return;
    setBriefLoading(true);
    setBriefError(null);
    setBrief(null);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 45_000);
    try {
      const res = await fetch('/api/content-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keyword: keyword.trim(), language }),
        signal: controller.signal,
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json?.error || 'Brief analysis failed');
      const data = json.data.brief as ContentBrief;
      setBrief(data);
      setRows(data.outline.map((o) => ({ ...o, include: true })));
      setGaps(data.contentGaps.map((text) => ({ text, include: true })));
      setSelectedCampaigns(new Set(data.affiliateMatches.filter((m) => m.score >= 2).map((m) => m.campaignId)));
      setStep(1);
    } catch (err) {
      setBriefError(controller.signal.aborted
        ? 'Content brief analysis timed out. Check SERP and AI provider availability, then retry.'
        : getErrorMessage(err, 'Brief analysis failed'));
    } finally {
      window.clearTimeout(timeoutId);
      setBriefLoading(false);
    }
  }

  async function handleGenerate() {
    if (!brief || generating) return;
    setGenerating(true);
    setGenError(null);
    setArticle('');
    try {
      const md = await generateArticleWithPolling({
        title: brief.title,
        query: brief.keyword,
        instructions: buildInstructions(brief, rows, includedGaps, extraInstructions),
        language,
        intent: brief.commercialIntent ? 'commercial' : 'informational',
        tone: 'professional',
        length: mapLength(brief.depthTargetWords),
        brandVoice: brandVoice && (brandVoice.name || brandVoice.description) ? brandVoice : undefined,
        analysis: {
          query: brief.keyword,
          opportunityScore: 0,
          searchIntent: brief.intent,
          competitionLevel: `${brief.format} on SERP`,
          contentGaps: includedGaps,
          missingSubtopics: includedHeadings,
          faqOpportunities: brief.faqs,
        },
      });
      setArticle(md);
      toast.success('Article generated — saving draft…');

      // Auto-save the draft so affiliate insertion and scheduling can attach to it.
      const saveRes = await fetch('/api/articles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: brief.title,
          content: md,
          slug: brief.title.toLowerCase().replace(/\s+/g, '-').replace(/[^\w-]+/g, '').slice(0, 180) || undefined,
          excerpt: md.replace(/[#>*`-]/g, '').trim().slice(0, 200),
          targetKeyword: brief.keyword,
          language,
          intent: brief.commercialIntent ? 'commercial' : 'informational',
          tone: 'professional',
          length: mapLength(brief.depthTargetWords),
        }),
      });
      const saved = await saveRes.json();
      if (saveRes.ok && saved?.data?.article?.id) {
        setArticleId(saved.data.article.id);
        setSavedSlug(brief.title);
        toast.success('Draft saved — affiliate & scheduling unlocked');
      } else {
        toast.error(saved?.error || 'Draft save failed — affiliate & scheduling need a saved article.');
      }
      fetch('/api/auth/me').then((r) => (r.ok ? r.json() : null)).then((j) => { if (j?.user) useAppStore.getState().restoreSession(j.user); }).catch(() => {});
    } catch (err) {
      setGenError(getErrorMessage(err, 'Generation failed'));
    } finally {
      setGenerating(false);
    }
  }

  async function handleInsertAffiliates() {
    if (!articleId || inserting) return;
    setInserting(true);
    setInsertResults(null);
    const ids = [...selectedCampaigns];
    const results: InsertResult[] = [];
    for (const campaignId of ids) {
      try {
        const res = await fetch('/api/affiliate/insert', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ campaignId, articleId }),
        });
        const json = await res.json();
        if (res.ok && json.ok) {
          results.push({ campaignId, ok: true, applied: json.data?.applied, anchor: json.data?.anchor });
        } else {
          results.push({ campaignId, ok: false, error: json?.error || 'Insertion failed' });
        }
      } catch (err) {
        results.push({ campaignId, ok: false, error: getErrorMessage(err, 'Network error') });
      }
    }
    setInsertResults(results);
    setInserting(false);
    if (results.some((r) => r.ok)) toast.success('Affiliate links inserted (with disclosure)');
  }

  async function loadSites() {
    try {
      const res = await fetch('/api/sites?limit=100');
      const json = await res.json();
      if (res.ok && json.ok) {
        const list = (json.data?.sites ?? []) as SiteDto[];
        setSites(list);
        const active = list.find((s) => s.isActive);
        if (active) setSiteId((prev) => prev || active.id);
      }
    } catch { /* non-fatal */ }
  }

  async function handleSchedule() {
    if (!articleId || !when || scheduling) return;
    setScheduling(true);
    try {
      const res = await fetch(`/api/articles/${articleId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'SCHEDULED', scheduledAt: new Date(when).toISOString() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Scheduling failed');
      setScheduleDone(true);
      toast.success('Added to the Content Calendar');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Scheduling failed'));
    } finally {
      setScheduling(false);
    }
  }

  async function handlePublish(force = false) {
    if (!articleId || publishing) return;
    setPublishing(true);
    setGateReport(null);
    try {
      const res = await fetch(`/api/articles/${articleId}/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ siteId: siteId || undefined, force: force || undefined }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setPublishUrl(json.data?.publish?.link || json.data?.article?.publishedUrl || null);
        toast.success('Published!');
      } else if (json?.code === 'quality_gate') {
        setGateReport(json.report || {});
        toast.error('Quality gate blocked publishing — review the report.');
      } else {
        throw new Error(json?.error || 'Publishing failed');
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Publishing failed'));
    } finally {
      setPublishing(false);
    }
  }

  function resetAll() {
    setStep(0);
    setBrief(null);
    setRows([]);
    setGaps([]);
    setArticle('');
    setArticleId(null);
    setInsertResults(null);
    setPublishUrl(null);
    setScheduleDone(false);
    setGateReport(null);
    setExtraInstructions('');
  }

  const canNext = step === 0 ? brief !== null : true;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title="The pipeline, on record"
        description="Keyword → research → gaps → strategy → brief → generate → optimize → monetize → publish. Real state at every step."
        icon={ListChecks}
        kicker="Create · 04 Create"
        action={<Badge className="hidden bg-emerald-500/15 text-emerald-300 border-emerald-500/20 sm:inline-flex"><Wand2 className="mr-1 h-3 w-3" />1 credit per article • {credits} left</Badge>}
      />
      <IntelligenceLoopBreadCrumb activeStep="create" />

      {/* Pipeline state rail — numbered, real state only */}
      <ol className="loop-rail flex items-center gap-1 overflow-x-auto whitespace-nowrap pb-1" aria-label="Pipeline steps">
        {STEPS.map((s, i) => {
          const done = i < step;
          const active = i === step;
          return (
            <li key={s.label} className="flex items-center gap-1 shrink-0">
              <button
                onClick={() => { if (i < step) setStep(i); }}
                disabled={i > step}
                aria-current={active ? 'step' : undefined}
                className={`flex items-center gap-2 rounded-full px-3 py-1.5 font-mono text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  active
                    ? 'bg-foreground text-background'
                    : done
                      ? 'text-brand hover:bg-brand/10 cursor-pointer'
                      : 'text-muted-foreground'
                }`}
              >
                <span className={`tnum flex size-5 items-center justify-center rounded-full text-[10px] font-bold ${
                  active ? 'bg-brand-strong text-white dark:bg-brand dark:text-[#123527]'
                  : done ? 'bg-brand/15 text-brand'
                  : 'bg-muted text-muted-foreground'
                }`} aria-hidden>
                  {done ? <Check className="size-3" /> : i + 1}
                </span>
                {s.label}
              </button>
              {i < STEPS.length - 1 && <span className="h-px w-4 bg-border shrink-0" aria-hidden />}
            </li>
          );
        })}
      </ol>

      {/* ── Step 1: Keyword ── */}
      {step === 0 && (
        <SectionCard title="Start from a keyword" icon={KeyRound} description="Analyze the live SERP and build an AI brief before writing anything.">
          <div className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') analyze(); }}
                placeholder="e.g. best project management software for small teams"
                className="h-10 flex-1"
              />
              <Button onClick={analyze} disabled={briefLoading || keyword.trim().length < 2} className="h-10 rounded-xl btn-brand font-semibold">
                {briefLoading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Lightbulb className="mr-2 size-4" />}
                {briefLoading ? 'Analyzing SERP…' : 'Analyze & Build Brief'}
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Select value={language} onValueChange={setLanguage}>
                <SelectTrigger className="w-36 rounded-xl border-border bg-muted/40"><SelectValue /></SelectTrigger>
                <SelectContent>{LANGUAGES.map((l) => <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>)}</SelectContent>
              </Select>
              <span className="text-xs text-muted-foreground">SERP data is fetched live; the brief merges it with AI strategy and your affiliate campaigns.</span>
            </div>
            {briefError && <InlineError message={briefError} onRetry={analyze} />}
          </div>
        </SectionCard>
      )}

      {/* ── Step 2: Brief review ── */}
      {step === 1 && brief && (
        <div className="space-y-4">
          <SectionCard
            title="AI Content Brief"
            icon={ListChecks}
            description={`${brief.source === 'ai' ? 'AI strategy on live SERP data' : 'Deterministic SERP data'} · intent: ${brief.intent} · format: ${brief.format}`}
            action={
              <Button variant="ghost" size="sm" onClick={() => setStep(0)} className="rounded-xl text-muted-foreground">
                <RefreshCw className="mr-1.5 size-3.5" /> New keyword
              </Button>
            }
          >
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Article title (H1)</label>
                  <Input value={brief.title} onChange={(e) => setBrief({ ...brief, title: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Target audience</label>
                  <Input value={brief.audience} onChange={(e) => setBrief({ ...brief, audience: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Angle</label>
                <Input value={brief.angle} onChange={(e) => setBrief({ ...brief, angle: e.target.value })} />
              </div>

              <div className="grid gap-3 lg:grid-cols-2">
                <div className="rounded-xl border border-border bg-muted/30 p-3">
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-foreground"><Target className="size-3.5 text-brand" />Competitors consistently cover</p>
                  <div className="flex flex-wrap gap-1.5">
                    {brief.competitorStrengths.length
                      ? brief.competitorStrengths.map((c) => <Badge key={c} variant="secondary" className="text-[11px]">{c}</Badge>)
                      : <span className="text-xs text-muted-foreground">No dominant entities detected.</span>}
                  </div>
                  <p className="mt-2 text-[11px] text-muted-foreground">Top results average ~{brief.depthTargetWords} words — depth target set accordingly.</p>
                </div>
                <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300"><AlertTriangle className="size-3.5" />Gaps competitors miss</p>
                  <div className="space-y-1.5">
                    {gaps.map((g, i) => (
                      <label key={i} className="flex cursor-pointer items-start gap-2 text-xs text-foreground">
                        <Checkbox checked={g.include} onCheckedChange={(v) => setGaps(gaps.map((x, j) => j === i ? { ...x, include: v === true } : x))} className="mt-0.5" />
                        <span className={g.include ? '' : 'text-muted-foreground line-through'}>{g.text}</span>
                      </label>
                    ))}
                    {!gaps.length && <span className="text-xs text-muted-foreground">No blind spots detected for this SERP.</span>}
                  </div>
                </div>
              </div>
            </div>
          </SectionCard>

          <SectionCard title="Outline" icon={ListChecks} description="Uncheck or edit anything — the generator follows exactly this structure.">
            <div className="space-y-2">
              {rows.map((row, i) => (
                <div key={i} className="group flex items-start gap-2">
                  <Checkbox
                    checked={row.include}
                    onCheckedChange={(v) => setRows(rows.map((r, j) => j === i ? { ...r, include: v === true } : r))}
                    className="mt-2.5"
                    aria-label={`Include section ${row.heading}`}
                  />
                  <Input
                    value={row.heading}
                    onChange={(e) => setRows(rows.map((r, j) => j === i ? { ...r, heading: e.target.value } : r))}
                    className={`h-9 text-sm ${row.include ? '' : 'opacity-50'}`}
                  />
                  <Button
                    variant="ghost" size="sm"
                    onClick={() => setRows(rows.filter((_, j) => j !== i))}
                    className="mt-0.5 size-9 shrink-0 rounded-xl text-muted-foreground opacity-0 transition-opacity hover:text-red-500 group-hover:opacity-100"
                    aria-label="Remove section"
                  ><Trash2 className="size-3.5" /></Button>
                </div>
              ))}
              <Button
                variant="outline" size="sm"
                onClick={() => setRows([...rows, { heading: 'New section', subheadings: [], include: true }])}
                className="rounded-xl"
              ><Plus className="mr-1.5 size-3.5" />Add section</Button>
            </div>
          </SectionCard>

          <SectionCard title="Writer instructions" icon={PenLine} description="Everything below is compiled into the generation prompt.">
            <div className="space-y-3">
              <div className="rounded-xl border border-cyan-500/15 bg-cyan-500/5 p-3 text-xs leading-relaxed text-muted-foreground">
                <p className="font-semibold text-cyan-700 dark:text-cyan-300">Compiled brief</p>
                <pre className="mt-1.5 whitespace-pre-wrap font-mono text-[11px] leading-5">{buildInstructions(brief, rows, includedGaps, extraInstructions)}</pre>
              </div>
              <Textarea
                value={extraInstructions}
                onChange={(e) => setExtraInstructions(e.target.value)}
                rows={3}
                placeholder="Anything extra: must-include facts, CTA, internal notes…"
                className="resize-none"
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  onClick={() => { setStep(2); handleGenerate(); }}
                  disabled={generating || !brief.title.trim() || includedHeadings.length === 0}
                  className="rounded-xl btn-brand font-semibold"
                >
                  {generating ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Wand2 className="mr-2 size-4" />}
                  Approve &amp; Generate Article
                </Button>
                <Button variant="ghost" onClick={() => setStep(0)} className="rounded-xl text-muted-foreground">Back to keyword</Button>
              </div>
            </div>
          </SectionCard>
        </div>
      )}

      {/* ── Step 3: Generation ── */}
      {step === 2 && (
        <div className="space-y-4">
          {generating && (
            <SectionCard title="Generating…" icon={Wand2} description="Following the approved brief — this takes up to a minute.">
              <div className="space-y-2 py-2">
                {includedHeadings.slice(0, 5).map((h, i) => (
                  <div key={i} className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="size-3.5 animate-spin text-brand" />{h}
                  </div>
                ))}
              </div>
            </SectionCard>
          )}
          {genError && <InlineError message={genError} onRetry={handleGenerate} />}
          {article && (
            <SectionCard
              title={`Generated article · ${article.trim().split(/\s+/).filter(Boolean).length.toLocaleString()} words`}
              icon={Wand2}
              description={articleId ? 'Draft saved — affiliate links and scheduling are unlocked.' : 'Save failed — you can still copy or retry.'}
              action={
                <div className="flex items-center gap-1.5">
                  <Button variant="outline" size="sm" onClick={() => { void navigator.clipboard.writeText(article); toast.success('Copied'); }} className="h-8 rounded-xl"><Copy className="mr-1 size-3.5" />Copy</Button>
                  {articleId && (
                    <>
                      <Button variant="outline" size="sm" onClick={() => openEditor(articleId)} className="h-8 rounded-xl"><PenLine className="mr-1 size-3.5" />Editor</Button>
                      <Button size="sm" onClick={() => setStep(3)} className="h-8 rounded-xl btn-brand font-semibold">Affiliate →</Button>
                    </>
                  )}
                </div>
              }
            >
              <div className="max-h-[520px] overflow-auto rounded-xl border border-border bg-muted/30 p-5">
                <pre className="whitespace-pre-wrap break-words font-mono text-[13px] leading-7 text-foreground">{article}</pre>
              </div>
            </SectionCard>
          )}
          {article && (
            <div className="flex justify-between">
              <Button variant="ghost" onClick={() => setStep(1)} className="rounded-xl text-muted-foreground">← Edit brief</Button>
              {articleId && <Button onClick={() => setStep(3)} className="rounded-xl btn-brand font-semibold">Continue to Affiliate</Button>}
            </div>
          )}
        </div>
      )}

      {/* ── Step 4: Affiliate ── */}
      {step === 3 && brief && (
        <div className="space-y-4">
          <SectionCard
            title="Affiliate opportunities"
            icon={Megaphone}
            description="Matched from your existing campaigns — never invented. Relevance shown per campaign."
          >
            {brief.affiliateMatches.length === 0 ? (
              <EmptyState
                icon={Megaphone}
                title="No matching campaigns"
                description="None of your active campaigns relate to this keyword. Create campaigns for the products you review — matched ones will surface here automatically."
                actionLabel="Open Affiliate Campaigns"
                onAction={() => setDashboardTab('affiliate-campaigns')}
              />
            ) : (
              <div className="space-y-2">
                {brief.affiliateMatches.map((m) => (
                  <AffiliateMatchRow
                    key={m.campaignId}
                    match={m}
                    checked={selectedCampaigns.has(m.campaignId)}
                    result={insertResults?.find((r) => r.campaignId === m.campaignId) ?? null}
                    onToggle={(on) => {
                      const next = new Set(selectedCampaigns);
                      if (on) next.add(m.campaignId); else next.delete(m.campaignId);
                      setSelectedCampaigns(next);
                    }}
                  />
                ))}
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <Button
                    onClick={handleInsertAffiliates}
                    disabled={inserting || selectedCampaigns.size === 0 || !articleId}
                    className="rounded-xl btn-brand font-semibold"
                  >
                    {inserting ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Megaphone className="mr-2 size-4" />}
                    Insert {selectedCampaigns.size || ''} selected link{selectedCampaigns.size === 1 ? '' : 's'}
                  </Button>
                  <p className="text-[11px] text-muted-foreground">Links are placed contextually with a reader-facing disclosure — one per article.</p>
                </div>
              </div>
            )}
          </SectionCard>
          <div className="flex justify-between">
            <Button variant="ghost" onClick={() => setStep(2)} className="rounded-xl text-muted-foreground">← Article</Button>
            <Button onClick={() => { void loadSites(); setStep(4); }} disabled={!articleId} className="rounded-xl btn-brand font-semibold">Continue to Schedule</Button>
          </div>
        </div>
      )}

      {/* ── Step 5: Schedule / Publish ── */}
      {step === 4 && brief && (
        <div className="space-y-4">
          <SectionCard title="Schedule or publish" icon={CalendarClock} description="Scheduled articles appear in the Content Calendar with reschedule and publish actions.">
            {sites.length === 0 ? (
              <EmptyState
                icon={Globe}
                title="No connected site"
                description="Connect a WordPress or webhook site to publish or schedule content."
                actionLabel="Connect a site"
                onAction={() => setDashboardTab('connected-sites')}
              />
            ) : (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Publish to</label>
                    <Select value={siteId} onValueChange={setSiteId}>
                      <SelectTrigger className="w-full rounded-xl bg-muted/40"><SelectValue placeholder="Select a site" /></SelectTrigger>
                      <SelectContent>
                        {sites.map((s) => <SelectItem key={s.id} value={s.id}>{s.name} · {s.platform}{s.isActive ? '' : ' (inactive)'}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Publish date &amp; time</label>
                    <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className="rounded-xl bg-muted/40" />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button onClick={handleSchedule} disabled={!when || scheduling || scheduleDone} variant="outline" className="rounded-xl">
                    {scheduling ? <Loader2 className="mr-2 size-4 animate-spin" /> : <CalendarClock className="mr-2 size-4" />}
                    {scheduleDone ? 'Added to calendar' : 'Add to Content Calendar'}
                  </Button>
                  <Button onClick={() => handlePublish(false)} disabled={publishing || !!publishUrl} className="rounded-xl btn-brand font-semibold">
                    {publishing ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Globe className="mr-2 size-4" />}
                    Publish now
                  </Button>
                  {publishUrl && (
                    <a href={publishUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline">
                      View live post <ExternalLink className="size-3" />
                    </a>
                  )}
                </div>
                {scheduleDone && (
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
                    <Check className="size-4 shrink-0" />
                    Scheduled for {when ? new Date(when).toLocaleString() : ''} — manage it in the Content Calendar.
                    <Button size="sm" variant="ghost" onClick={() => setDashboardTab('calendar')} className="ml-auto rounded-xl text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300">Open calendar</Button>
                  </div>
                )}
                {gateReport && (
                  <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-xs">
                    <p className="font-semibold text-amber-700 dark:text-amber-300">Quality gate blocked this publish</p>
                    <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-muted-foreground">
                      {(gateReport.errors ?? []).map((e, i) => <li key={`e${i}`}>{e}</li>)}
                      {(gateReport.warnings ?? []).map((w, i) => <li key={`w${i}`}>{w}</li>)}
                    </ul>
                    <Button size="sm" variant="outline" onClick={() => handlePublish(true)} disabled={publishing} className="mt-2 rounded-xl">
                      Publish anyway (override)
                    </Button>
                  </div>
                )}
              </div>
            )}
          </SectionCard>
          <div className="flex justify-between">
            <Button variant="ghost" onClick={() => setStep(3)} className="rounded-xl text-muted-foreground">← Affiliate</Button>
            <Button variant="outline" onClick={resetAll} className="rounded-xl"><Plus className="mr-1.5 size-4" />New pipeline run</Button>
          </div>
        </div>
      )}
    </div>
  );
}

function AffiliateMatchRow({
  match, checked, result, onToggle,
}: {
  match: AffiliateMatch;
  checked: boolean;
  result: InsertResult | null;
  onToggle: (on: boolean) => void;
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-border bg-muted/30 px-3 py-2.5">
      <Checkbox checked={checked} onCheckedChange={(v) => onToggle(v === true)} className="mt-0.5" aria-label={`Select campaign ${match.name}`} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">{match.productName}</p>
        <p className="text-[11px] text-muted-foreground">{match.reason}{match.network ? ` · ${match.network}` : ''}</p>
        {result && (
          <p className={`mt-1 text-[11px] ${result.ok && result.applied ? 'text-emerald-600 dark:text-emerald-400' : result.ok ? 'text-muted-foreground' : 'text-red-500'}`}>
            {result.ok
              ? result.applied
                ? `Inserted: “${result.anchor}”`
                : 'Already present — skipped'
              : `Failed: ${result.error}`}
          </p>
        )}
      </div>
      {checked && !result && <Badge variant="secondary" className="shrink-0 text-[10px]">selected</Badge>}
      {result?.ok && result.applied && <Check className="mt-1 size-4 shrink-0 text-emerald-500" />}
      {result && !result.ok && <X className="mt-1 size-4 shrink-0 text-red-500" />}
    </div>
  );
}
