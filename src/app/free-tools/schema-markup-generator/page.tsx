'use client';

import { useState } from 'react';
import { Check, Copy, FileCode, RotateCcw, Sparkles } from 'lucide-react';
import { FreeToolLayout } from '@/components/free-tools/free-tool-layout';
import { ToolFaq, ToolResultCTA } from '@/components/free-tools/tool-result-cta';
import { buildSchemaMarkup, type SchemaKind } from '@/lib/free-tools/geo-layer2';
import { trackToolEvent } from '@/lib/free-tools/tracking';

const KINDS: Array<{ value: SchemaKind; label: string; help: string }> = [
  { value: 'Organization', label: 'Organization', help: 'Brand, company, publisher, or other organization identity.' },
  { value: 'Person', label: 'Person', help: 'Person or creator identity with consistent signals.' },
  { value: 'WebSite', label: 'WebSite', help: 'Site-level identity and machine-readable website metadata.' },
  { value: 'WebPage', label: 'WebPage', help: 'A specific page and its canonical identity.' },
  { value: 'Article', label: 'Article', help: 'Article metadata with author, publisher, and dates.' },
];

export default function SchemaMarkupGeneratorPage() {
  const [kind, setKind] = useState<SchemaKind>('Organization');
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [id, setId] = useState('');
  const [description, setDescription] = useState('');
  const [image, setImage] = useState('');
  const [logo, setLogo] = useState('');
  const [sameAs, setSameAs] = useState('');
  const [inLanguage, setInLanguage] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [publisherName, setPublisherName] = useState('');
  const [datePublished, setDatePublished] = useState('');
  const [dateModified, setDateModified] = useState('');
  const [error, setError] = useState('');
  const [json, setJson] = useState('');
  const [copied, setCopied] = useState(false);

  function generate() {
    setError('');
    if (!name.trim()) {
      setError('Add a name or headline before generating the markup.');
      return;
    }
    const urlFields = [
      ['Canonical URL', url],
      ['Optional @id', id],
      ['Image URL', image],
      ['Logo URL', logo],
      ...sameAs.split(/\n|,/).map((item) => ['sameAs URL', item.trim()] as const).filter(([, value]) => value),
    ] as Array<[string, string]>;
    const invalidUrl = urlFields.find(([, value]) => value && !/^https?:\/\//i.test(value));
    if (invalidUrl) {
      setError(invalidUrl[0] + ' must start with http:// or https://.');
      return;
    }
    if ((datePublished && !/^\d{4}-\d{2}-\d{2}$/.test(datePublished)) || (dateModified && !/^\d{4}-\d{2}-\d{2}$/.test(dateModified))) {
      setError('Dates must use the YYYY-MM-DD format.');
      return;
    }
    const schema = buildSchemaMarkup({
      kind,
      name,
      url,
      id,
      description,
      image,
      logo,
      sameAs: sameAs.split(/\n|,/).map((item) => item.trim()).filter(Boolean),
      inLanguage,
      authorName,
      publisherName,
      datePublished,
      dateModified,
    });
    setJson(JSON.stringify(schema, null, 2));
    trackToolEvent('schema-markup-generator', 'tool_run');
  }

  async function copy(text: string) {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  function reset() {
    setName('');
    setUrl('');
    setId('');
    setDescription('');
    setImage('');
    setLogo('');
    setSameAs('');
    setInLanguage('');
    setAuthorName('');
    setPublisherName('');
    setDatePublished('');
    setDateModified('');
    setJson('');
    setError('');
  }

  const code = json ? '<script type="application/ld+json">\n' + json + '\n</script>' : '';

  return (
    <FreeToolLayout>
      <div className="space-y-8">
        <section className="text-center">
          <p className="text-xs font-medium uppercase tracking-widest text-cyan-600 dark:text-cyan-300">GEO / Structured Data</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">Free <span className="text-gradient">JSON-LD Schema Generator</span></h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Generate clean Schema.org JSON-LD for entity and page identity. Add consistent names, URLs, sameAs links, and article authorship without writing the markup by hand
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card/50 p-6">
          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <label className="text-sm font-medium">Markup type</label>
              <select value={kind} onChange={(e) => setKind(e.target.value as SchemaKind)} className="mt-2 w-full rounded-xl border border-border bg-background px-3 py-3 text-sm text-foreground">
                {KINDS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
              <p className="mt-2 text-xs text-muted-foreground">{KINDS.find((item) => item.value === kind)?.help}</p>
            </div>
            <Field label={kind === 'Article' ? 'Article headline' : 'Name / entity name'} value={name} onChange={setName} placeholder={kind === 'Article' ? 'How to...' : 'Example Brand'} />
            <Field label="Canonical URL" value={url} onChange={setUrl} placeholder="https://example.com/page" />
            <Field label="Optional @id" value={id} onChange={setId} placeholder="https://example.com/#entity" />
            <Field label="Description" value={description} onChange={setDescription} placeholder="A concise description..." area />
            {(kind === 'Organization' || kind === 'Person' || kind === 'WebPage' || kind === 'Article') && (
              <Field label="Image URL" value={image} onChange={setImage} placeholder="https://example.com/image.jpg" />
            )}
            {kind === 'Organization' && (
              <Field label="Logo URL" value={logo} onChange={setLogo} placeholder="https://example.com/logo.png" />
            )}
            {(kind === 'Organization' || kind === 'Person') && (
              <Field label="sameAs URLs" value={sameAs} onChange={setSameAs} placeholder={'https://linkedin.com/...\nhttps://example.com/profile'} area />
            )}
            {(kind === 'WebSite' || kind === 'WebPage' || kind === 'Article') && (
              <Field label="Language" value={inLanguage} onChange={setInLanguage} placeholder="en, fr, ar-DZ" />
            )}
            {kind === 'Article' && (
              <>
                <Field label="Author name" value={authorName} onChange={setAuthorName} placeholder="Author Name" />
                <Field label="Publisher name" value={publisherName} onChange={setPublisherName} placeholder="Publisher / Organization" />
                <Field label="Date published" value={datePublished} onChange={setDatePublished} type="date" />
                <Field label="Date modified" value={dateModified} onChange={setDateModified} type="date" />
              </>
            )}
          </div>

          {error && <p className="mt-4 rounded-xl border border-rose-500/20 bg-rose-500/5 px-4 py-3 text-sm text-rose-600 dark:text-rose-300">{error}</p>}

          <div className="mt-5 flex flex-wrap gap-3">
            <button type="button" onClick={generate} className="inline-flex items-center gap-2 rounded-xl bg-[#123527] px-6 py-3 text-sm font-semibold text-white">
              <Sparkles className="h-4 w-4" /> Generate JSON-LD
            </button>
            <button type="button" onClick={reset} className="inline-flex items-center gap-2 rounded-xl border border-border px-4 py-3 text-sm font-medium text-muted-foreground hover:text-foreground">
              <RotateCcw className="h-4 w-4" /> Reset
            </button>
          </div>
        </section>

        {json && (
          <section className="space-y-4">
            <div className="rounded-2xl border border-border bg-card/50 p-6">
              <div className="flex items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-lg font-semibold"><FileCode className="h-5 w-5 text-primary" /> JSON-LD</h2>
                <button type="button" onClick={() => copy(json)} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground hover:text-foreground">
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}{copied ? 'Copied' : 'Copy JSON'}
                </button>
              </div>
              <pre className="mt-4 overflow-x-auto rounded-xl bg-muted/50 p-4 text-xs leading-relaxed text-foreground">{json}</pre>
            </div>
            <div className="rounded-2xl border border-border bg-card/50 p-6">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold">Script tag</h2>
                <button type="button" onClick={() => copy(code)} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground hover:text-foreground"><Copy className="h-3.5 w-3.5" /> Copy script</button>
              </div>
              <pre className="mt-3 overflow-x-auto rounded-xl bg-muted/50 p-4 text-xs leading-relaxed text-foreground">{code}</pre>
            </div>
            <div className="rounded-2xl border border-cyan-500/20 bg-cyan-500/5 p-5 text-sm text-muted-foreground">
              This generator creates JSON-LD from the fields you provide. Validate the final markup against the page it describes before publishing
            </div>
            <ToolResultCTA tool="schema-markup-generator" resultSummary={'Generated ' + kind + ' JSON-LD for ' + name.trim() + '.'} />
          </section>
        )}

        <ToolFaq faqs={[
          { q: 'Does this guarantee rich results or AI citations?', a: 'No. Structured data is a machine-readable description of a page or entity. Search and AI products use many signals, and the markup does not guarantee a ranking or citation.' },
          { q: 'Why include sameAs links?', a: 'sameAs can connect the entity to relevant external identity profiles you control or trust. Only add URLs that genuinely represent the same entity.' },
          { q: 'Can I use the output on any page?', a: 'Use only properties that accurately describe the page or entity. The final markup should match the visible and factual content of the page.' },
        ]} />
      </div>
    </FreeToolLayout>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  area = false,
  type = 'text',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  area?: boolean;
  type?: string;
}) {
  const className = 'mt-2 w-full rounded-xl border border-border bg-background px-3 py-3 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/20';
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      {area ? (
        <textarea rows={3} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={className} />
      ) : (
        <input type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={className} />
      )}
    </label>
  );
}
