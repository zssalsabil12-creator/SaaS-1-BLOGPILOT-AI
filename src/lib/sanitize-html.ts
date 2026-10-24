import DOMPurify from 'isomorphic-dompurify';

/**
 * Sanitize untrusted article HTML (AI output, editor paste, imported posts)
 * before it is rendered with dangerouslySetInnerHTML. Strips scripts,
 * event handlers, and javascript: URLs while keeping formatting tags and
 * safe links/images. Review the allow-list before extending it.
 */
const ALLOWED_TAGS = [
  'a', 'b', 'strong', 'i', 'em', 'u', 's', 'del', 'ins',
  'p', 'br', 'hr', 'span', 'div', 'blockquote', 'pre', 'code',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li',
  'table', 'thead', 'tbody', 'tr', 'th', 'td',
  'img', 'figure', 'figcaption',
  'sup', 'sub', 'small', 'mark', 'kbd', 'abbr',
];

const ALLOWED_ATTR = [
  'href', 'title', 'alt', 'src', 'srcset', 'width', 'height', 'loading',
  'class', 'target', 'rel', 'colspan', 'rowspan', 'start', 'datetime',
];

export function sanitizeHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
  });
}
