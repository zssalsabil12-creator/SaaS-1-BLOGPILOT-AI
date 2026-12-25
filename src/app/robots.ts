import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/lib/site';

const PRIVATE_PATHS = ['/api/', '/dashboard', '/admin', '/login', '/signup', '/invite/'];
const PUBLIC_BOT_RULES = [
  { userAgent: 'Googlebot', allow: '/', disallow: PRIVATE_PATHS },
  { userAgent: 'Bingbot', allow: '/', disallow: PRIVATE_PATHS },
  { userAgent: 'OAI-SearchBot', allow: '/', disallow: PRIVATE_PATHS },
  { userAgent: 'ChatGPT-User', allow: '/', disallow: PRIVATE_PATHS },
  { userAgent: 'PerplexityBot', allow: '/', disallow: PRIVATE_PATHS },
  { userAgent: 'ClaudeBot', allow: '/', disallow: PRIVATE_PATHS },
  { userAgent: 'Claude-SearchBot', allow: '/', disallow: PRIVATE_PATHS },
  { userAgent: 'Claude-User', allow: '/', disallow: PRIVATE_PATHS },
  { userAgent: 'anthropic-ai', allow: '/', disallow: PRIVATE_PATHS },
  { userAgent: 'Google-Extended', allow: '/', disallow: PRIVATE_PATHS },
  { userAgent: 'Applebot-Extended', allow: '/', disallow: PRIVATE_PATHS },
  { userAgent: 'Amazonbot', allow: '/', disallow: PRIVATE_PATHS },
  { userAgent: 'meta-externalagent', allow: '/', disallow: PRIVATE_PATHS },
  { userAgent: '*', allow: '/', disallow: PRIVATE_PATHS },
];

export default function robots(): MetadataRoute.Robots {
  const base = getSiteUrl();
  return {
    rules: PUBLIC_BOT_RULES,
    sitemap: base + '/sitemap.xml',
    host: base,
  };
}
