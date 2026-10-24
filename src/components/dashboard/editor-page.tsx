'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useEditor, EditorContent } from '@tiptap/react';
import { ContentRevenuePanel } from './content-revenue-panel';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import TextAlign from '@tiptap/extension-text-align';
import Placeholder from '@tiptap/extension-placeholder';
import {
  Bold, Italic, Underline, Strikethrough, Heading1, Heading2, Heading3, List, ListOrdered,
  Quote, Minus, AlignLeft, AlignCenter, AlignRight, Link2, Image as ImageIcon, Undo2, Redo2,
  Save, Send, Eye, Download, Loader2, Sparkles, Goal, CheckCircle2, XCircle, Wand2, RefreshCw,
  Award, TrendingUp, FileText, AlertTriangle,
} from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { markdownToHtml, htmlToMarkdown } from '@/lib/markdown-utils';
import { sanitizeHtml } from '@/lib/sanitize-html';
import { BrandVoiceDialog, type BrandVoice } from './brand-voice-dialog';
import { getErrorMessage, getErrorStatus } from '@/lib/catch-unknown';

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

interface ContentAnalysis {
  words: number;
  h2: number;
  h3: number;
  paragraphs: number;
  images: number;
  links: number;
  keywordCount: number;
  density: number;
  avgSentence: number;
  score: number;
  targetWords: number;
  checks: { label: string; ok: boolean; hint: string }[];
}

function analyzeContent(html: string, keyword: string, targetWords: number): ContentAnalysis {
  const doc = typeof window === 'undefined'
    ? null
    : new DOMParser().parseFromString(html, 'text/html');
  const body = doc?.body;
  const text = body?.textContent || '';
  const words = (text.trim().match(/\S+/g) || []).length;
  const h2 = body ? body.querySelectorAll('h2').length : 0;
  const h3 = body ? body.querySelectorAll('h3').length : 0;
  const paragraphs = body ? body.querySelectorAll('p').length : 0;
  const images = body ? body.querySelectorAll('img').length : 0;
  const links = body ? body.querySelectorAll('a').length : 0;
  const sentences = Math.max(1, (text.trim().match(/[.!?]+(\s|$)/g) || []).length);
  const avgSentence = words / sentences;
  const kw = (keyword || '').trim().toLowerCase();
  const kwCount = kw ? (text.toLowerCase().match(new RegExp(escapeRegex(kw), 'g')) || []).length : 0;
  const density = words ? (kwCount / words) * 100 : 0;
  const firstWords = text.trim().split(/\s+/).slice(0, 60).join(' ').toLowerCase();
  const introHasKeyword = kw ? firstWords.includes(kw) : true;

  const weightWord = Math.min(1, words / Math.max(300, targetWords));
  const weightH2 = Math.min(1, h2 / 3);
  const weightH3 = h3 >= 2 ? 1 : h3 / 2;
  const weightIntro = introHasKeyword ? 1 : 0;
  const weightDensity = density >= 0.5 && density <= 2.5 ? 1 : density < 0.5 ? density / 0.5 : Math.max(0, 1 - (density - 2.5) / 2.5);
  const weightImages = images >= 1 ? 1 : 0;
  const weightLinks = Math.min(1, links / 2);
  const weightReadability = avgSentence <= 22 ? 1 : Math.max(0, 1 - (avgSentence - 22) / 18);

  const score = Math.round(
    (weightWord * 30 + weightH2 * 12 + weightH3 * 8 + weightIntro * 12 + weightDensity * 12 +
      weightImages * 8 + weightLinks * 10 + weightReadability * 8),
  );

  const checks = [
    { label: `${words.toLocaleString()} words`, ok: words >= Math.min(800, targetWords), hint: `Target ≥ ${Math.min(800, targetWords).toLocaleString()}` },
    { label: `${h2} H2 sections`, ok: h2 >= 3, hint: 'Use at least 3 clear H2s' },
    { label: h3 >= 2 ? `${h3} sub-sections` : 'Sub-sections (H3)', ok: h3 >= 2, hint: 'Break sections into H3s' },
    { label: introHasKeyword ? 'Keyword in intro' : 'Keyword in first 100 words', ok: introHasKeyword, hint: 'Place the keyword early' },
    { label: `Density ${density.toFixed(1)}%`, ok: density >= 0.5 && density <= 2.5, hint: 'Keep between 0.5–2.5%' },
    { label: images >= 1 ? `${images} image(s)` : 'Add an image', ok: images >= 1, hint: 'Visuals improve engagement' },
    { label: links >= 2 ? `${links} links` : 'Add 2+ links', ok: links >= 2, hint: 'Internal + external links' },
    { label: avgSentence <= 22 ? 'Readable sentences' : 'Shorten sentences', ok: avgSentence <= 22, hint: 'Aim for ≤ 22 words/sentence' },
  ];

  return { words, h2, h3, paragraphs, images, links, keywordCount: kwCount, density, avgSentence, score, targetWords, checks };
}

interface SerpData {
  intent?: string;
  avgWordCount?: number;
  avgH2?: number;
  commonEntities: string[];
  questions: string[];
  coveragePct: number | null;
}

export default function EditorPage({ articleId }: { articleId: string | null }) {
  const [title, setTitle] = useState('Untitled article');
  const [keyword, setKeyword] = useState('');
  const [language, setLanguage] = useState('en');
  const [html, setHtml] = useState('');
  const [savedId, setSavedId] = useState<string | null>(articleId || null);
  const [status, setStatus] = useState<'DRAFT' | 'PUBLISHED' | 'SCHEDULED'>('DRAFT');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(Boolean(articleId));
  const [lastSaved, setLastSaved] = useState<Date | null>(null);

  const [serp, setSerp] = useState<SerpData | null>(null);
  const [serpLoading, setSerpLoading] = useState(false);
  const [serpError, setSerpError] = useState<string | null>(null);

  const [brandVoice, setBrandVoice] = useState<BrandVoice | null>(null);

  const [showPreview, setShowPreview] = useState(false);
  const [showPublish, setShowPublish] = useState(false);
  const [showQuality, setShowQuality] = useState(false);

  const setTab = useAppStore(s => s.setDashboardTab);
  const openEditor = useAppStore(s => s.openEditor);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [intelOpen, setIntelOpen] = useState(true);

  const outline = useMemo(() => {
    if (typeof window === 'undefined' || !html) return [] as Array<{ level: number; text: string }>;
    try {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const nodes = Array.from(doc.body.querySelectorAll('h1, h2, h3'));
      return nodes.slice(0, 24).map((n) => ({
        level: n.tagName === 'H1' ? 1 : n.tagName === 'H2' ? 2 : 3,
        text: (n.textContent || '').trim().slice(0, 80) || 'Untitled section',
      }));
    } catch {
      return [];
    }
  }, [html]);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit,
      Image.configure({ inline: false }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Placeholder.configure({ placeholder: 'Start writing, or generate content from the Generate tab…' }),
    ],
    content: '',
    editorProps: {
      attributes: {
        class: 'focus:outline-none px-1',
      },
    },
    onUpdate: ({ editor }) => setHtml(editor.getHTML()),
  });

  // Load existing article
  useEffect(() => {
    if (!articleId || !editor) {
      if (!articleId) setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetch(`/api/articles/${articleId}`)
      .then(r => (r.ok ? r.json() : null))
      .then(j => {
        if (cancelled || !j?.data?.article) return;
        const a = j.data.article;
        setTitle(a.title || 'Untitled article');
        setKeyword(a.targetKeyword || '');
        setLanguage(a.language || 'en');
        setStatus(a.status || 'DRAFT');
        setSavedId(a.id);
        const initialHtml = markdownToHtml(a.content || '');
        editor.commands.setContent(initialHtml, { emitUpdate: false });
        setHtml(initialHtml);
        setLastSaved(a.updatedAt ? new Date(a.updatedAt) : null);
      })
      .catch(() => {})
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [articleId, editor]);

  // Load brand voice for the chip
  useEffect(() => {
    fetch('/api/settings/brand-voice')
      .then(r => (r.ok ? r.json() : null))
      .then(j => {
        const bv = j?.data?.brandVoice;
        if (bv && (bv.name || bv.description)) setBrandVoice(bv);
      })
      .catch(() => {});
  }, []);

  const analysis = useMemo(
    () => analyzeContent(html, keyword, serp?.avgWordCount || 1200),
    [html, keyword, serp],
  );

  // Live entity coverage from SERP common entities
  const entityCoverage = useMemo(() => {
    if (!serp || !serp.commonEntities.length) return null;
    const text = (typeof window !== 'undefined' ? new DOMParser().parseFromString(html, 'text/html').body.textContent : '') || '';
    const lower = text.toLowerCase();
    const covered = serp.commonEntities.filter(e => {
      const re = new RegExp(`\\b${escapeRegex(e.toLowerCase())}\\b`, 'i');
      return re.test(lower);
    });
    return { covered: covered.length, total: serp.commonEntities.length, coveredList: covered };
  }, [serp, html]);

  async function loadSerp() {
    if (!keyword.trim()) {
      setSerpError('Add a target keyword to analyze the SERP.');
      return;
    }
    setSerpLoading(true);
    setSerpError(null);
    try {
      const res = await fetch('/api/serp-gap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keyword: keyword.trim(), articleId: savedId || null, content: htmlToMarkdown(html) }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error || 'SERP analysis failed');
      const d = j.data;
      const competitors: any[] = d.serp.competitors || [];
      const avgH2 = competitors.length
        ? Math.round(competitors.reduce((s: number, c: any) => s + (c.h2Count || 0), 0) / competitors.length)
        : undefined;
      setSerp({
        intent: d.serp.intent,
        avgWordCount: d.serp.avgWordCount,
        avgH2,
        commonEntities: d.serp.commonEntities || [],
        questions: d.serp.questions || [],
        coveragePct: d.gap?.ourCoveragePct ?? null,
      });
    } catch (e) {
      setSerpError(getErrorMessage(e, 'SERP analysis unavailable'));
    } finally {
      setSerpLoading(false);
    }
  }

  // Auto-load SERP once after the article is loaded (if keyword present)
  const serpAutoLoaded = useRef(false);
  useEffect(() => {
    if (serpAutoLoaded.current) return;
    if (!loading && keyword.trim() && !serp && !serpError) {
      serpAutoLoaded.current = true;
      loadSerp();
    }
  }, [loading, keyword, serp, serpError]);

  async function handleSave(showToast = true) {
    if (saving) return;
    setSaving(true);
    const markdown = htmlToMarkdown(html);
    try {
      const payload = {
        title: title.trim() || 'Untitled article',
        content: markdown,
        targetKeyword: keyword.trim() || null,
        excerpt: markdown.slice(0, 200),
        language: language || 'en',
        status: 'DRAFT',
      };
      const res = savedId
        ? await fetch(`/api/articles/${savedId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
        : await fetch('/api/articles', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error || 'Save failed');
      const id = j.data.article?.id || savedId;
      if (id && !savedId) {
        setSavedId(id);
        openEditor(id);
      }
      setLastSaved(new Date());
      if (showToast) toast.success('Draft saved');
    } catch (e) {
      if (showToast) toast.error(getErrorMessage(e, 'Could not save'));
    } finally {
      setSaving(false);
    }
  }

  function insertFaq() {
    if (!serp?.questions?.length) return;
    const items = serp.questions.slice(0, 6).map(q => `<h3>${q}</h3><p>Add a clear, concise answer here.</p>`).join('');
    const block = `<h2>Frequently Asked Questions</h2>${items}`;
    editor?.chain().focus('end').insertContent(block).run();
    toast.success('FAQ section inserted');
  }

  function setLink() {
    const prev = editor?.getAttributes('link').href as string | undefined;
    const url = window.prompt('Link URL', prev || 'https://');
    if (url === null) return;
    if (url === '') {
      editor?.chain().focus().extendMarkRange('link').unsetLink().run();
      return;
    }
    editor?.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
  }

  function addImage() {
    const url = window.prompt('Image URL', 'https://');
    if (url) editor?.chain().focus().setImage({ src: url }).run();
  }

  async function handleExport() {
    const markdown = htmlToMarkdown(html);
    const blob = new Blob([`# ${title}\n\n${markdown}`], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(title || 'article').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32 text-muted-foreground">
        <Loader2 className="size-6 animate-spin" />
      </div>
    );
  }

  const scoreColor = 'text-foreground';

  return (
    <div className="space-y-5">
      {/* Top bar — calm, compact, writing stays the focus */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
            <FileText className="size-3.5" aria-hidden /> <span>Editor</span>
            <span className="opacity-40" aria-hidden>/</span>
            <span className="truncate">Article Intelligence</span>
            {status === 'PUBLISHED' && <Badge className="border-brand/30 bg-brand/10 text-brand">Published</Badge>}
          </div>
          <input
            value={title}
            onChange={e => setTitle(e.target.value)}
            aria-label="Article title"
            className="w-full bg-transparent text-2xl font-bold tracking-tight text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring rounded"
            placeholder="Article title"
          />
          <input
            value={keyword}
            onChange={e => setKeyword(e.target.value)}
            onBlur={loadSerp}
            aria-label="Target keyword"
            className="mt-1 w-full max-w-md bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring rounded"
            placeholder="Target keyword (press enter to analyze SERP)"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {brandVoice?.name ? (
            <Badge className="border-border bg-muted text-muted-foreground"><Sparkles className="mr-1 size-3" aria-hidden />{brandVoice.name}</Badge>
          ) : null}
          <BrandVoiceDialog onSaved={setBrandVoice}>
            <Button variant="outline" size="sm" className="rounded-lg"><Sparkles className="mr-1.5 size-3.5 text-brand" aria-hidden />Brand Voice</Button>
          </BrandVoiceDialog>
          <Button variant="outline" size="sm" onClick={() => handleSave()} disabled={saving} className="rounded-lg">
            {saving ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Save className="mr-1.5 size-3.5" aria-hidden />}Save
          </Button>
          <Button variant="outline" size="sm" onClick={() => setShowPreview(true)} className="rounded-lg"><Eye className="mr-1.5 size-3.5" aria-hidden />Preview</Button>
          <Button variant="outline" size="sm" onClick={handleExport} className="rounded-lg"><Download className="mr-1.5 size-3.5" aria-hidden />Export</Button>
          <Button size="sm" onClick={() => setShowPublish(true)} className="rounded-lg font-semibold">
            <Send className="mr-1.5 size-3.5" aria-hidden />Publish
          </Button>
        </div>
      </div>

      {/* Mobile panel toggles — panels collapse, writing stays visible */}
      <div className="flex gap-2 xl:hidden">
        <Button variant="outline" size="sm" className="rounded-lg" onClick={() => setOutlineOpen((v) => !v)} aria-expanded={outlineOpen}>
          {outlineOpen ? 'Hide outline' : 'Show outline'}
        </Button>
        <Button variant="outline" size="sm" className="rounded-lg" onClick={() => setIntelOpen((v) => !v)} aria-expanded={intelOpen}>
          {intelOpen ? 'Hide intelligence' : 'Show intelligence'}
        </Button>
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[230px_minmax(0,1fr)_340px]">
        {/* Outline — collapsible, quiet */}
        <aside aria-label="Article outline" className={`${outlineOpen ? 'block' : 'hidden'} xl:block lg:sticky lg:top-4`}>
          <div className="card-premium rounded-xl p-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Outline</p>
            {outline.length === 0 ? (
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Headings will appear here as you write — aim for 3+ H2s.</p>
            ) : (
              <ol className="mt-2 space-y-1">
                {outline.map((h, i) => (
                  <li
                    key={i}
                    className="truncate rounded px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    style={{ paddingLeft: `${0.5 + (h.level - 1) * 0.75}rem` }}
                    title={h.text}
                  >
                    {h.text}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </aside>

        {/* Editor column — the visual focus */}
        <div className="min-w-0 space-y-3">
          <div className="card-premium overflow-hidden rounded-xl">
            {/* Toolbar */}
            <div className="editor-toolbar flex flex-wrap items-center gap-0.5 border-b border-border bg-muted/30 px-3 py-2 sticky top-0 z-10 backdrop-blur">
              <button type="button" title="Heading 1" className={editor?.isActive('heading', { level: 1 }) ? 'is-active' : ''} onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}><Heading1 className="size-4" /></button>
              <button type="button" title="Heading 2" className={editor?.isActive('heading', { level: 2 }) ? 'is-active' : ''} onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}><Heading2 className="size-4" /></button>
              <button type="button" title="Heading 3" className={editor?.isActive('heading', { level: 3 }) ? 'is-active' : ''} onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}><Heading3 className="size-4" /></button>
              <span className="divider" />
              <button type="button" title="Bold" className={editor?.isActive('bold') ? 'is-active' : ''} onClick={() => editor?.chain().focus().toggleBold().run()}><Bold className="size-4" /></button>
              <button type="button" title="Italic" className={editor?.isActive('italic') ? 'is-active' : ''} onClick={() => editor?.chain().focus().toggleItalic().run()}><Italic className="size-4" /></button>
              <button type="button" title="Underline" className={editor?.isActive('underline') ? 'is-active' : ''} onClick={() => editor?.chain().focus().toggleUnderline().run()}><Underline className="size-4" /></button>
              <button type="button" title="Strikethrough" className={editor?.isActive('strike') ? 'is-active' : ''} onClick={() => editor?.chain().focus().toggleStrike().run()}><Strikethrough className="size-4" /></button>
              <span className="divider" />
              <button type="button" title="Bullet list" className={editor?.isActive('bulletList') ? 'is-active' : ''} onClick={() => editor?.chain().focus().toggleBulletList().run()}><List className="size-4" /></button>
              <button type="button" title="Numbered list" className={editor?.isActive('orderedList') ? 'is-active' : ''} onClick={() => editor?.chain().focus().toggleOrderedList().run()}><ListOrdered className="size-4" /></button>
              <button type="button" title="Quote" className={editor?.isActive('blockquote') ? 'is-active' : ''} onClick={() => editor?.chain().focus().toggleBlockquote().run()}><Quote className="size-4" /></button>
              <button type="button" title="Divider" onClick={() => editor?.chain().focus().setHorizontalRule().run()}><Minus className="size-4" /></button>
              <span className="divider" />
              <button type="button" title="Align left" className={editor?.isActive({ textAlign: 'left' }) ? 'is-active' : ''} onClick={() => editor?.chain().focus().setTextAlign('left').run()}><AlignLeft className="size-4" /></button>
              <button type="button" title="Align center" className={editor?.isActive({ textAlign: 'center' }) ? 'is-active' : ''} onClick={() => editor?.chain().focus().setTextAlign('center').run()}><AlignCenter className="size-4" /></button>
              <button type="button" title="Align right" className={editor?.isActive({ textAlign: 'right' }) ? 'is-active' : ''} onClick={() => editor?.chain().focus().setTextAlign('right').run()}><AlignRight className="size-4" /></button>
              <span className="divider" />
              <button type="button" title="Link" className={editor?.isActive('link') ? 'is-active' : ''} onClick={setLink}><Link2 className="size-4" /></button>
              <button type="button" title="Image" onClick={addImage}><ImageIcon className="size-4" /></button>
              <span className="divider" />
              <button type="button" title="Undo" onClick={() => editor?.chain().focus().undo().run()}><Undo2 className="size-4" /></button>
              <button type="button" title="Redo" onClick={() => editor?.chain().focus().redo().run()}><Redo2 className="size-4" /></button>
            </div>
            <div className="editor-surface p-6 sm:p-8">
              <EditorContent editor={editor} />
            </div>
          </div>
          <p className="text-xs text-muted-foreground px-1">
            {lastSaved ? `Last saved ${lastSaved.toLocaleTimeString()}` : 'Autosave is off — use Save before publishing.'}
          </p>
        </div>

        {/* Article Intelligence — unified SEO · Revenue · AI Visibility · Quality */}
        <aside aria-label="Article Intelligence" className={`${intelOpen ? 'block' : 'hidden'} min-w-0 space-y-4 xl:block lg:sticky lg:top-4`}>
          <div className="flex items-baseline justify-between gap-2 px-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Article Intelligence</p>
            <p className="tnum text-[11px] text-muted-foreground">{analysis.score}/100</p>
          </div>
          <ContentRevenuePanel articleId={articleId} />
          {/* Content score */}
          <div className="card-premium rounded-xl p-4">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground"><Award className="size-4 text-brand" aria-hidden />Content Score</p>
              <span className="tnum text-2xl font-bold text-foreground">{analysis.score}</span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${analysis.score}%` }} />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <Stat label="Words" value={analysis.words.toLocaleString()} />
              <Stat label="Headings" value={`${analysis.h2} H2 · ${analysis.h3} H3`} />
              <Stat label="Images" value={String(analysis.images)} />
              <Stat label="Links" value={String(analysis.links)} />
            </div>
            <div className="mt-3 space-y-1.5">
              {analysis.checks.map(c => (
                <div key={c.label} className="flex items-start gap-2 text-xs">
                  {c.ok ? <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-brand" aria-hidden /> : <XCircle className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />}
                  <span className="text-muted-foreground"><span className="text-foreground">{c.label}</span> · {c.hint}</span>
                </div>
              ))}
            </div>
          </div>

          {/* SERP brief */}
          <div className="card-premium rounded-xl p-4">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground"><Goal className="size-4 text-brand" aria-hidden />SERP Brief</p>
              <button onClick={loadSerp} disabled={serpLoading} className="inline-flex items-center gap-1 rounded text-xs text-brand hover:underline disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <RefreshCw className={`size-3 ${serpLoading ? 'animate-spin' : ''}`} aria-hidden />Refresh
              </button>
            </div>

            {serpLoading && <div className="flex justify-center py-6 text-muted-foreground"><Loader2 className="size-5 animate-spin" aria-hidden /></div>}

            {!serpLoading && serpError && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-500/25 bg-amber-500/[0.07] p-3 text-xs text-amber-700 dark:text-amber-300">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />{serpError}
              </div>
            )}

            {!serpLoading && !serpError && serp && (
              <div className="mt-3 space-y-3">
                {serp.intent && (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-muted-foreground">Search intent:</span>
                    <Badge variant="secondary" className="border-border bg-muted capitalize text-foreground">{serp.intent}</Badge>
                  </div>
                )}
                {serp.avgWordCount ? (
                  <div>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Word count vs SERP avg</span>
                      <span className="tnum font-medium text-foreground">{analysis.words.toLocaleString()} / {serp.avgWordCount.toLocaleString()}</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${Math.min(100, Math.round((analysis.words / serp.avgWordCount) * 100))}%` }} />
                    </div>
                  </div>
                ) : null}
                {serp.avgH2 ? (
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Competitors avg H2s</span>
                    <span className="text-foreground font-medium">{serp.avgH2}</span>
                  </div>
                ) : null}

                {serp.commonEntities.length > 0 && (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1 text-muted-foreground"><TrendingUp className="size-3.5" aria-hidden />Entity coverage</span>
                      <span className="tnum font-medium text-foreground">{entityCoverage ? `${entityCoverage.covered}/${entityCoverage.total}` : `${serp.coveragePct ?? 0}%`}</span>
                    </div>
                    <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-foreground/70 transition-all" style={{ width: `${entityCoverage ? Math.round((entityCoverage.covered / entityCoverage.total) * 100) : (serp.coveragePct ?? 0)}%` }} />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {serp.commonEntities.slice(0, 12).map(e => {
                        const covered = entityCoverage?.coveredList.includes(e);
                        return (
                          <span key={e} className={`rounded-full border px-2 py-0.5 text-[11px] ${covered ? 'border-brand/30 bg-brand/10 text-brand' : 'border-border bg-muted/40 text-muted-foreground'}`}>{e}</span>
                        );
                      })}
                    </div>
                  </div>
                )}

                {serp.questions.length > 0 && (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-xs text-muted-foreground">{serp.questions.length} FAQ opportunities</span>
                      <button onClick={insertFaq} className="inline-flex items-center gap-1 rounded text-xs text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Wand2 className="size-3" aria-hidden />Insert</button>
                    </div>
                    <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
                      {serp.questions.slice(0, 5).map((q, i) => <li key={i}>{q}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {!serpLoading && !serp && !serpError && (
              <div className="mt-3 text-xs leading-relaxed text-muted-foreground">
                Add a target keyword above, then refresh to pull live SERP targets, entity coverage, and FAQ ideas.
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Preview modal */}
      <Dialog open={showPreview} onOpenChange={setShowPreview}>
        <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-auto bg-card border-border">
          <DialogHeader>
            <DialogTitle className="text-foreground">Preview</DialogTitle>
            <DialogDescription>{title}</DialogDescription>
          </DialogHeader>
          <div className="prose-invert max-w-none text-sm leading-relaxed" dangerouslySetInnerHTML={{ __html: html ? sanitizeHtml(html) : '<p class="text-muted-foreground">Nothing to preview yet.</p>' }} />
        </DialogContent>
      </Dialog>

      {/* Quality gate modal */}
      {showQuality && savedId && (
        <QualityGateModal key={savedId} articleId={savedId} onClose={() => setShowQuality(false)} />
      )}

      {/* Publish modal */}
      {showPublish && (
        <PublishModal
          articleId={savedId}
          title={title}
          keyword={keyword}
          onRequireSave={async () => { if (!savedId) await handleSave(false); }}
          onClose={() => setShowPublish(false)}
          onOpenQuality={() => { setShowPublish(false); setShowQuality(true); }}
          onPublished={() => { setStatus('PUBLISHED'); setTab('analytics'); }}
        />
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border/60 bg-muted/30 px-2.5 py-1.5">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="text-sm font-medium text-foreground truncate">{value}</p>
    </div>
  );
}

function QualityGateModal({ articleId, onClose }: { articleId: string; onClose: () => void }) {
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/articles/${articleId}/quality-gate`, { method: 'POST' })
      .then(r => r.json())
      .then(j => {
        if (!j.ok) throw new Error(j.error || 'Quality gate failed');
        if (!cancelled) setReport(j.data.report);
      })
      .catch(e => { if (!cancelled) setError(e.message) })
      .finally(() => { if (!cancelled) setLoading(false) });
    return () => { cancelled = true };
  }, [articleId]);

  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="border-border bg-card sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-foreground"><CheckCircle2 className="size-4 text-brand" aria-hidden />Quality Gate</DialogTitle>
          <DialogDescription>Pre-publish checks for SEO, E-E-A-T and structure.</DialogDescription>
        </DialogHeader>
        {loading ? (
          <div className="flex justify-center py-10 text-muted-foreground"><Loader2 className="size-5 animate-spin" /></div>
        ) : error ? (
          <p className="text-sm text-rose-400 py-6 text-center">{error}</p>
        ) : (
          <div className="space-y-2 max-h-[55vh] overflow-auto">
            {report?.checks?.map((c: any, i: number) => (
              <div key={i} className="flex items-start gap-2 rounded-xl border border-border/60 bg-muted/30 px-3 py-2">
                {c.passed ? <CheckCircle2 className="size-4 text-emerald-400 mt-0.5 shrink-0" /> : <XCircle className="size-4 text-rose-400 mt-0.5 shrink-0" />}
                <div>
                  <p className="text-sm text-foreground">{c.label}</p>
                  {c.message && <p className="text-xs text-muted-foreground">{c.message}</p>}
                </div>
              </div>
            ))}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} className="rounded-xl">Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PublishModal({
  articleId, title, keyword, onRequireSave, onClose, onOpenQuality, onPublished,
}: {
  articleId: string | null; title: string; keyword: string;
  onRequireSave: () => Promise<void>;
  onClose: () => void; onOpenQuality: () => void; onPublished: () => void;
}) {
  const [sites, setSites] = useState<any[]>([]);
  const [gate, setGate] = useState<any>(null);
  const [siteId, setSiteId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    (async () => {
      if (!articleId) await onRequireSave();
      const id = articleId; // may still be null if save failed; handled below
      try {
        // re-fetch saved id indirectly: we saved in parent; if null, bail
        if (!id) { setError('Save the article before publishing.'); setLoading(false); return; }
        const info = await fetch(`/api/articles/${id}/publish`).then(r => r.ok ? r.json() : null);
        const qg = await fetch(`/api/articles/${id}/quality-gate`, { method: 'POST' }).then(r => r.ok ? r.json() : null);
        if (cancelled) return;
        setSites(info?.data?.sites || []);
        setSiteId(info?.data?.sites?.[0]?.id || '');
        setGate(qg?.data?.report || null);
      } catch {
        setError('Could not load publish options.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [articleId]);

  async function handlePublish() {
    if (!articleId) { setError('Save the article before publishing.'); return; }
    setPublishing(true);
    setError(null);
    try {
      const res = await fetch(`/api/articles/${articleId}/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ siteId: siteId || undefined }),
      });
      const j = await res.json();
      if (!res.ok) {
        if (j?.code === 'quality_gate') { onOpenQuality(); return; }
        throw new Error(j?.error || 'Publish failed');
      }
      toast.success('Published!');
      onPublished();
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setPublishing(false);
    }
  }

  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="border-border bg-card sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-foreground"><Send className="size-4 text-brand" aria-hidden />Publish “{title.slice(0, 40)}”</DialogTitle>
          <DialogDescription>Run the quality gate, then push to a connected site.</DialogDescription>
        </DialogHeader>
        {loading ? (
          <div className="flex justify-center py-10 text-muted-foreground"><Loader2 className="size-5 animate-spin" aria-hidden /></div>
        ) : (
          <div className="space-y-4">
            {gate && (
              <div className="rounded-lg border border-border/60 bg-muted/30 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-foreground">Quality gate</span>
                  <span className={gate.passed ? 'text-sm text-brand' : 'text-sm text-amber-600 dark:text-amber-400'}>{gate.passed ? 'Passed' : 'Issues found'}</span>
                </div>
                {!gate.passed && (
                  <button onClick={onOpenQuality} className="mt-1 rounded text-xs text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">View details</button>
                )}
              </div>
            )}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Destination site</label>
              {sites.length === 0 ? (
                <p className="text-xs text-amber-600 dark:text-amber-300">No connected site. Add one in Connected Sites first.</p>
              ) : (
                <Select value={siteId} onValueChange={setSiteId}>
                  <SelectTrigger className="w-full rounded-lg border-border bg-muted/40"><SelectValue /></SelectTrigger>
                  <SelectContent>{sites.map(s => <SelectItem key={s.id} value={s.id}>{s.name} · {s.platform}</SelectItem>)}</SelectContent>
                </Select>
              )}
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} className="rounded-lg">Cancel</Button>
          <Button onClick={handlePublish} disabled={publishing || loading || sites.length === 0} className="rounded-lg font-semibold">
            {publishing ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />}Publish now
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
