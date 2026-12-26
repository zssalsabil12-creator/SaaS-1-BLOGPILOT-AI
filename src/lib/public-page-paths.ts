export const PUBLIC_PAGE_PATHS = [
  '/',
  '/login',
  '/signup',
  '/free-tools',
  // Public marketing, comparison, and legal surfaces must remain crawlable.
  '/features',
  '/pricing',
  '/guides',
  '/about',
  '/methodology',
  '/compare',
  '/faq',
  '/cookies',
  '/contact',
  '/privacy',
  '/terms',
  '/refund-policy',
  '/site-map',
  '/llms.txt',
  // Public ownership-verification file; the response is explicitly noindex.
  '/indexnow-key.txt',
  '/invite',
  // SEO infrastructure must be crawlable by search engines and social scrapers.
  '/sitemap.xml',
  '/robots.txt',
  '/manifest.webmanifest',
  '/opengraph-image',
  '/twitter-image',
  '/icon',
  '/apple-icon',
] as const;

/**
 * Returns whether a page path is intentionally accessible without a session.
 * Keep this list limited to public marketing, legal, and SEO surfaces.
 */
export function isPublicPagePath(pathname: string): boolean {
  return PUBLIC_PAGE_PATHS.some(path => pathname === path || pathname.startsWith(path + '/'));
}
