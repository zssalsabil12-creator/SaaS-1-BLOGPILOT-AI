/**
 * Lightweight, dependency-free Markdown <-> HTML conversion.
 *
 * The editor stores content as Markdown (consistent with the rest of the
 * app and the publish pipeline), but renders a TipTap WYSIWYG surface. These
 * helpers convert between the two representations. They intentionally cover
 * only the subset TipTap produces / the generator emits (headings, bold,
 * italic, inline code, links, images, lists, blockquotes, horizontal rules,
 * paragraphs) — enough for a faithful round-trip without pulling in a full
 * CommonMark implementation.
 */

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function unescapeHtml(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

/** Inline markdown (within a single paragraph / list item). */
function inlineMdToHtml(text: string): string {
  let t = escapeHtml(text);
  // images first so the alt text isn't touched by other rules
  t = t.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_m, alt, url) => `<img src="${url}" alt="${alt}" />`);
  t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label, url) => {
    // Affiliate hops are identifiable by path: search engines require
    // rel="sponsored" on paid links, so tracked redirects always carry it.
    // Plain editorial links keep the neutral noopener default.
    const rel = /\/api\/aff\//.test(url) ? 'sponsored noopener' : 'noopener noreferrer';
    return `<a href="${url}" target="_blank" rel="${rel}">${label}</a>`;
  });
  t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  t = t.replace(/(^|[^*])\*([^*]+)\*([^*]|$)/g, '$1<em>$2</em>$3');
  t = t.replace(/`([^`]+)`/g, '<code>$1</code>');
  return t;
}

function inlineHtmlToMd(text: string): string {
  let t = text;
  t = t.replace(/<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_m, href, label) => `[${label}](${href})`);
  t = t.replace(/<img[^>]*src="([^"]*)"[^>]*alt="([^"]*)"[^>]*\/?>/gi, (_m, src, alt) => `![${alt}](${src})`);
  t = t.replace(/<img[^>]*alt="([^"]*)"[^>]*src="([^"]*)"[^>]*\/?>/gi, (_m, alt, src) => `![${alt}](${src})`);
  t = t.replace(/<(strong|b)>([\s\S]*?)<\/(strong|b)>/gi, '**$2**');
  t = t.replace(/<(em|i)>([\s\S]*?)<\/(em|i)>/gi, '*$2*');
  t = t.replace(/<code>([\s\S]*?)<\/code>/gi, '`$1`');
  return t;
}

export function markdownToHtml(md: string): string {
  if (!md) return '';
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let i = 0;
  let paragraph: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length) {
      out.push(`<p>${inlineMdToHtml(paragraph.join(' '))}</p>`);
      paragraph = [];
    }
  };

  while (i < lines.length) {
    const line = lines[i];

    // Horizontal rule
    if (/^\s*(---|\*\*\*|___)\s*$/.test(line)) {
      flushParagraph();
      out.push('<hr />');
      i++;
      continue;
    }

    // Headings
    const heading = line.match(/^\s*(#{1,6})\s+(.*)$/);
    if (heading) {
      flushParagraph();
      const level = heading[1].length;
      out.push(`<h${level}>${inlineMdToHtml(heading[2].trim())}</h${level}>`);
      i++;
      continue;
    }

    // Blockquote (consecutive > lines)
    if (/^\s*>\s?/.test(line)) {
      flushParagraph();
      const quote: string[] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        quote.push(lines[i].replace(/^\s*>\s?/, ''));
        i++;
      }
      out.push(`<blockquote><p>${inlineMdToHtml(quote.join(' '))}</p></blockquote>`);
      continue;
    }

    // Unordered list
    if (/^\s*[-*]\s+/.test(line)) {
      flushParagraph();
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(`<li>${inlineMdToHtml(lines[i].replace(/^\s*[-*]\s+/, ''))}</li>`);
        i++;
      }
      out.push(`<ul>${items.join('')}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      flushParagraph();
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(`<li>${inlineMdToHtml(lines[i].replace(/^\s*\d+\.\s+/, ''))}</li>`);
        i++;
      }
      out.push(`<ol>${items.join('')}</ol>`);
      continue;
    }

    // Blank line ends a paragraph
    if (line.trim() === '') {
      flushParagraph();
      i++;
      continue;
    }

    paragraph.push(line.trim());
    i++;
  }
  flushParagraph();
  return out.join('\n');
}

export function htmlToMarkdown(html: string): string {
  if (typeof window === 'undefined' || !html) return '';
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const blocks = serializeNodes(Array.from(doc.body.childNodes));
  return blocks.join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
}

function serializeNodes(nodes: ChildNode[]): string[] {
  const blocks: string[] = [];
  for (const node of nodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent?.trim();
      if (text) blocks.push(text);
      continue;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) continue;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (tag === 'h1') blocks.push(`# ${inlineHtmlToMd(el.innerHTML)}`);
    else if (tag === 'h2') blocks.push(`## ${inlineHtmlToMd(el.innerHTML)}`);
    else if (tag === 'h3') blocks.push(`### ${inlineHtmlToMd(el.innerHTML)}`);
    else if (tag === 'h4') blocks.push(`#### ${inlineHtmlToMd(el.innerHTML)}`);
    else if (tag === 'h5') blocks.push(`##### ${inlineHtmlToMd(el.innerHTML)}`);
    else if (tag === 'h6') blocks.push(`###### ${inlineHtmlToMd(el.innerHTML)}`);
    else if (tag === 'hr') blocks.push('---');
    else if (tag === 'ul' || tag === 'ol') {
      const items = Array.from(el.children)
        .filter(c => c.tagName.toLowerCase() === 'li')
        .map((li, idx) => {
          const body = serializeNodes(Array.from(li.childNodes)).join('\n').trim();
          const indented = body.split('\n').map(l => `    ${l}`).join('\n');
          return tag === 'ol' ? `${idx + 1}. ${body.replace(/\n/g, '\n    ')}` : `- ${indented.trim()}`;
        });
      blocks.push(items.join('\n'));
    } else if (tag === 'blockquote') {
      const inner = serializeNodes(Array.from(el.childNodes)).join('\n').trim();
      blocks.push(inner.split('\n').map(l => `> ${l}`).join('\n'));
    } else if (tag === 'pre') {
      const code = el.textContent || '';
      blocks.push(`\`\`\`\n${code}\n\`\`\``);
    } else if (tag === 'p') {
      blocks.push(serializeInline(el).trim());
    } else if (tag === 'br') {
      // skip standalone br at block level
    } else {
      // Unknown block element: recurse
      const inner = serializeNodes(Array.from(el.childNodes)).join('\n').trim();
      if (inner) blocks.push(inner);
    }
  }
  return blocks;
}

function serializeInline(el: HTMLElement): string {
  let html = '';
  for (const node of Array.from(el.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      html += node.textContent || '';
      continue;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) continue;
    const child = node as HTMLElement;
    const tag = child.tagName.toLowerCase();
    if (tag === 'strong' || tag === 'b') html += `**${serializeInline(child)}**`;
    else if (tag === 'em' || tag === 'i') html += `*${serializeInline(child)}*`;
    else if (tag === 'code') html += `\`${child.textContent || ''}\``;
    else if (tag === 'a') html += `<a href="${child.getAttribute('href') || ''}">${serializeInline(child)}</a>`;
    else if (tag === 'img') html += `<img src="${child.getAttribute('src') || ''}" alt="${child.getAttribute('alt') || ''}" />`;
    else if (tag === 'br') html += '\n';
    else html += serializeInline(child);
  }
  return html;
}
