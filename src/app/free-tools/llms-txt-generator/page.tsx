'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Download,
  FileCode,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { FreeToolLayout } from '@/components/free-tools/free-tool-layout';
import {
  generateLlmsTxt,
  validateLlmsTxt,
  type LlmsTxtSection,
  type LlmsTxtValidationResult,
} from '@/lib/free-tools/llms-txt';
import { trackToolEvent } from '@/lib/free-tools/tracking';

type LinkDraft = {
  id: number;
  title: string;
  url: string;
  description: string;
};

type SectionDraft = Omit<LlmsTxtSection, 'links'> & { id: number; links: LinkDraft[] };

const fieldClass =
  'w-full rounded-xl border border-border bg-muted/40 px-3 py-2.5 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus:border-primary/50 focus:ring-1 focus:ring-primary/20';
const labelClass = 'mb-1.5 block text-xs font-medium text-muted-foreground';

export default function LlmsTxtGeneratorPage() {
  const [mode, setMode] = useState<'generate' | 'validate'>('generate');
  const [siteName, setSiteName] = useState('');
  const [description, setDescription] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [details, setDetails] = useState('');
  const [sections, setSections] = useState<SectionDraft[]>([
    {
      id: 1,
      title: 'Key pages',
      description: 'The most useful pages to understand this website.',
      links: [{ id: 1, title: 'Homepage', url: '/', description: 'Main website and overview.' }],
    },
  ]);
  const [nextSectionId, setNextSectionId] = useState(2);
  const [nextLinkId, setNextLinkId] = useState(2);
  const [output, setOutput] = useState('');
  const [generateError, setGenerateError] = useState('');
  const [copyState, setCopyState] = useState('');
  const [validationText, setValidationText] = useState('');
  const [validation, setValidation] = useState<LlmsTxtValidationResult | null>(null);

  function updateSection(sectionId: number, field: 'title' | 'description', value: string) {
    setSections((current) =>
      current.map((section) => section.id === sectionId ? { ...section, [field]: value } : section),
    );
  }

  function updateLink(
    sectionId: number,
    linkId: number,
    field: keyof Omit<LinkDraft, 'id'>,
    value: string,
  ) {
    setSections((current) =>
      current.map((section) => section.id === sectionId
        ? {
            ...section,
            links: section.links.map((link) => link.id === linkId ? { ...link, [field]: value } : link),
          }
        : section),
    );
  }

  function addSection() {
    setSections((current) => [...current, {
      id: nextSectionId,
      title: '',
      description: '',
      links: [],
    }]);
    setNextSectionId((value) => value + 1);
  }

  function removeSection(sectionId: number) {
    setSections((current) => current.filter((section) => section.id !== sectionId));
  }

  function addLink(sectionId: number) {
    setSections((current) =>
      current.map((section) => section.id === sectionId
        ? { ...section, links: [...section.links, { id: nextLinkId, title: '', url: '', description: '' }] }
        : section),
    );
    setNextLinkId((value) => value + 1);
  }

  function removeLink(sectionId: number, linkId: number) {
    setSections((current) =>
      current.map((section) => section.id === sectionId
        ? { ...section, links: section.links.filter((link) => link.id !== linkId) }
        : section),
    );
  }

  function handleGenerate() {
    setGenerateError('');
    setCopyState('');
    try {
      const markdown = generateLlmsTxt({
        siteName,
        description,
        baseUrl,
        details,
        sections: sections.map(({ title, description: sectionDescription, links }) => ({
          title,
          description: sectionDescription,
          links: links.map(({ title: linkTitle, url, description: linkDescription }) => ({
            title: linkTitle,
            url,
            description: linkDescription,
          })),
        })),
      });
      setOutput(markdown);
      trackToolEvent('llms-txt-generator', 'tool_run');
    } catch (error) {
      setOutput('');
      setGenerateError(error instanceof Error ? error.message : 'Could not generate the file. Check the fields and try again.');
    }
  }

  async function handleCopy() {
    if (!output) return;
    try {
      await navigator.clipboard.writeText(output);
      setCopyState('Copied to clipboard');
    } catch {
      setCopyState('Clipboard access was blocked. Select and copy the text manually.');
    }
  }

  function handleDownload() {
    if (!output) return;
    const file = new Blob([output], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(file);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'llms.txt';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  function handleValidate() {
    setValidation(validateLlmsTxt(validationText));
    trackToolEvent('llms-txt-generator', 'tool_run');
  }

  return (
    <FreeToolLayout>
      <div className="space-y-8">
        <section className="text-center">
          <p className="text-xs font-medium uppercase tracking-widest text-cyan-600 dark:text-cyan-300">
            GEO / AI Agent Discovery
          </p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
            llms.txt <span className="text-gradient">Generator &amp; Validator</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Create a concise Markdown overview of your website for AI agents, or check an existing llms.txt file for common format issues.
          </p>
        </section>

        <section className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-300" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">An optional discovery file — not a ranking switch</p>
              <p className="text-sm leading-relaxed text-muted-foreground">
                llms.txt is a proposed format that some tools may choose to read. Google says it does not affect Google Search rankings or AI features. This tool creates and checks Markdown only; it does not crawl your website or guarantee citations.
                {' '}
                <a
                  href="https://developers.google.com/search/docs/appearance/ai-features"
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-primary underline underline-offset-2"
                >
                  Read Google&apos;s guidance
                </a>
                .
              </p>
            </div>
          </div>
        </section>

        <div className="flex flex-wrap gap-2 rounded-xl border border-border bg-muted/20 p-1.5">
          <button
            type="button"
            aria-pressed={mode === 'generate'}
            onClick={() => setMode('generate')}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition ${mode === 'generate' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
          >
            Generate a file
          </button>
          <button
            type="button"
            aria-pressed={mode === 'validate'}
            onClick={() => setMode('validate')}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition ${mode === 'validate' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
          >
            Validate a file
          </button>
        </div>

        {mode === 'generate' ? (
          <section className="space-y-6 rounded-2xl border border-border bg-card/50 p-5 sm:p-6">
            <div>
              <h2 className="text-lg font-semibold text-foreground">Website overview</h2>
              <p className="mt-1 text-sm text-muted-foreground">Start with a clear identity and a short description of what the site contains.</p>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label htmlFor="llms-site-name" className={labelClass}>Website or project name *</label>
                <input id="llms-site-name" value={siteName} onChange={(event) => setSiteName(event.target.value)} placeholder="Example: Acme Developer Docs" className={fieldClass} />
              </div>
              <div>
                <label htmlFor="llms-base-url" className={labelClass}>Base URL (recommended)</label>
                <input id="llms-base-url" type="url" value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} placeholder="https://example.com" className={fieldClass} />
              </div>
            </div>
            <div>
              <label htmlFor="llms-summary" className={labelClass}>Short summary</label>
              <textarea id="llms-summary" rows={2} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What is this website and who is it for?" className={fieldClass} />
              <p className="mt-1 text-xs text-muted-foreground">This becomes the blockquote summary below the H1.</p>
            </div>
            <div>
              <label htmlFor="llms-details" className={labelClass}>Additional context (optional)</label>
              <textarea id="llms-details" rows={3} value={details} onChange={(event) => setDetails(event.target.value)} placeholder="Describe the main products, documentation areas, audience, or content scope." className={fieldClass} />
            </div>

            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-foreground">Content sections</h2>
                  <p className="mt-1 text-sm text-muted-foreground">Group important pages under descriptive H2 headings.</p>
                </div>
                <button type="button" onClick={addSection} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium text-foreground transition hover:bg-muted/50">
                  <Plus className="h-4 w-4" /> Add section
                </button>
              </div>

              {sections.map((section, index) => (
                <div key={section.id} className="space-y-4 rounded-xl border border-border bg-muted/15 p-4">
                  <div className="flex items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <label htmlFor={`llms-section-${section.id}`} className={labelClass}>Section {index + 1}</label>
                      <input id={`llms-section-${section.id}`} value={section.title} onChange={(event) => updateSection(section.id, 'title', event.target.value)} placeholder="Key pages, Documentation, Products..." className={fieldClass} />
                    </div>
                    <button type="button" onClick={() => removeSection(section.id)} title="Remove section" aria-label="Remove section" className="mt-5 rounded-lg border border-border p-2 text-muted-foreground transition hover:border-rose-500/40 hover:text-rose-500">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div>
                    <label htmlFor={`llms-section-description-${section.id}`} className={labelClass}>Section note (optional)</label>
                    <input id={`llms-section-description-${section.id}`} value={section.description ?? ''} onChange={(event) => updateSection(section.id, 'description', event.target.value)} placeholder="What can readers find in this section?" className={fieldClass} />
                  </div>

                  <div className="space-y-3">
                    {section.links.map((link, linkIndex) => (
                      <div key={link.id} className="grid gap-2 rounded-lg border border-border/70 bg-card/60 p-3 md:grid-cols-3">
                        <div>
                          <label htmlFor={`llms-link-title-${link.id}`} className={labelClass}>Link title</label>
                          <input id={`llms-link-title-${link.id}`} value={link.title} onChange={(event) => updateLink(section.id, link.id, 'title', event.target.value)} placeholder="Getting started" className={fieldClass} />
                        </div>
                        <div>
                          <label htmlFor={`llms-link-url-${link.id}`} className={labelClass}>URL or path</label>
                          <input id={`llms-link-url-${link.id}`} value={link.url} onChange={(event) => updateLink(section.id, link.id, 'url', event.target.value)} placeholder="/docs/getting-started" className={fieldClass} />
                        </div>
                        <div className="flex items-end gap-2">
                          <div className="min-w-0 flex-1">
                            <label htmlFor={`llms-link-note-${link.id}`} className={labelClass}>Short note (optional)</label>
                            <input id={`llms-link-note-${link.id}`} value={link.description} onChange={(event) => updateLink(section.id, link.id, 'description', event.target.value)} placeholder="Setup instructions and first steps" className={fieldClass} />
                          </div>
                          <button type="button" onClick={() => removeLink(section.id, link.id)} title={`Remove link ${linkIndex + 1}`} aria-label={`Remove link ${linkIndex + 1}`} className="mb-0.5 rounded-lg border border-border p-2 text-muted-foreground transition hover:border-rose-500/40 hover:text-rose-500">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                    <button type="button" onClick={() => addLink(section.id)} className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline">
                      <Plus className="h-4 w-4" /> Add link to this section
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {generateError && (
              <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-500/25 bg-rose-500/5 p-3 text-sm text-rose-600 dark:text-rose-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {generateError}
              </div>
            )}

            <button type="button" onClick={handleGenerate} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#123527] px-6 py-3 text-sm font-semibold text-white shadow-lg transition hover:shadow-xl">
              <FileCode className="h-4 w-4" /> Generate llms.txt
            </button>

            {output && (
              <div className="space-y-3 rounded-xl border border-border bg-muted/15 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-foreground">Your llms.txt file</h3>
                    <p className="text-xs text-muted-foreground">Review the Markdown, then copy it or download it as llms.txt.</p>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={handleCopy} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium transition hover:bg-muted/50">
                      <Copy className="h-4 w-4" /> Copy
                    </button>
                    <button type="button" onClick={handleDownload} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium transition hover:bg-muted/50">
                      <Download className="h-4 w-4" /> Download
                    </button>
                  </div>
                </div>
                {copyState && <p role="status" className="text-xs text-muted-foreground">{copyState}</p>}
                <pre className="max-h-[520px] overflow-auto rounded-lg border border-border bg-background p-4 text-xs leading-relaxed text-foreground sm:text-sm"><code>{output}</code></pre>
                <p className="text-xs text-muted-foreground">If you publish it, place the file at the website root (for example, https://example.com/llms.txt). Keep the destinations accurate and current.</p>
              </div>
            )}
          </section>
        ) : (
          <section className="space-y-4 rounded-2xl border border-border bg-card/50 p-5 sm:p-6">
            <div>
              <h2 className="text-lg font-semibold text-foreground">Check an existing file</h2>
              <p className="mt-1 text-sm text-muted-foreground">Paste the Markdown content. The validator checks structure, links, and common formatting issues locally.</p>
            </div>
            <label htmlFor="llms-validate-input" className={labelClass}>llms.txt content</label>
            <textarea id="llms-validate-input" rows={14} value={validationText} onChange={(event) => setValidationText(event.target.value)} placeholder={'# Example Site\n\n> A concise site summary.\n\nBase URL: https://example.com/\n\n## Key pages\n- [Homepage](https://example.com/): Main website.'} className={`${fieldClass} font-mono text-xs leading-relaxed sm:text-sm`} />
            <button type="button" onClick={handleValidate} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#123527] px-6 py-3 text-sm font-semibold text-white shadow-lg transition hover:shadow-xl">
              <ShieldCheck className="h-4 w-4" /> Validate llms.txt
            </button>

            {validation && (
              <div className="space-y-4 rounded-xl border border-border bg-muted/15 p-4">
                <div className="flex items-center gap-2">
                  {validation.valid
                    ? <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                    : <AlertCircle className="h-5 w-5 text-rose-600 dark:text-rose-400" />}
                  <h3 className="font-semibold text-foreground">{validation.valid ? 'No blocking format errors found' : 'Format issues found'}</h3>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-border bg-card p-3"><p className="text-xl font-bold tabular-nums">{validation.linkCount}</p><p className="text-xs text-muted-foreground">Links detected</p></div>
                  <div className="rounded-lg border border-border bg-card p-3"><p className="text-xl font-bold tabular-nums">{validation.sectionCount}</p><p className="text-xs text-muted-foreground">H2 sections</p></div>
                  <div className="rounded-lg border border-border bg-card p-3"><p className="truncate text-sm font-semibold">{validation.siteName ?? 'Not found'}</p><p className="text-xs text-muted-foreground">Site name</p></div>
                </div>
                {validation.errors.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-sm font-semibold text-rose-600 dark:text-rose-400">Errors</h4>
                    {validation.errors.map((item, index) => <p key={index} className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-3 text-sm">{item}</p>)}
                  </div>
                )}
                {validation.warnings.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-sm font-semibold text-amber-600 dark:text-amber-400">Suggestions</h4>
                    {validation.warnings.map((item, index) => <p key={index} className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-sm">{item}</p>)}
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </div>
    </FreeToolLayout>
  );
}
