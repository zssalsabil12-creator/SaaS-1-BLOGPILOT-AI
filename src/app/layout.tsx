import type { Metadata } from 'next';
import { Archivo, Bricolage_Grotesque, IBM_Plex_Mono, Spectral } from 'next/font/google';
import './globals.css';
import './workspace-design-system.css';
import './paper-design-system.css';
import './site-design-system.css';
import './console-design-system.css';
import './aqua-glass-dashboard.css';
import { ThemeProvider } from '@/components/theme-provider';
import { AppShell } from '@/components/app-shell';
import { SITE_NAME, SITE_TAGLINE, getSiteUrl } from '@/lib/site';

/* ── THE ASSAY OFFICE — three voices, three jobs ───────────────────────────
   An assay office writes everything in a narrow hand: a heavy grotesque for
   the log it works from, a formal serif for anything it certifies, and a
   mono for anything it measures. Three voices, one room — a page that mixes
   them correctly reads as one instrument; a page that mixes them wrongly
   reads as three products stapled together, which is exactly the failure this
   rebrand exists to undo.

   Archivo   — the working voice. Body, controls, navigation. Chosen for its
               industrial grotesque skeleton (drawn for signage and forms, not
               for screens), which is why it holds up at 11px mono-label size
               and at 64px masthead size without changing character. Its `wdth`
               axis is loaded too, so display sizes can go slightly condensed
               without a second family.
   Spectral  — the certifying voice. Mastheads, page titles, the verdict
               sentence. A low-contrast screen serif with a technical,
               documentary register: it reads as official rather than literary,
               which is what a stamp has to do.
   IBM Plex  — the measuring voice. Figures, datelines, field labels, the loop
     Mono     rail. Every number in the product is set in it, because the
               whole product is about numbers that had to be counted.

   Self-hosted through next/font rather than a Google <link>: the stylesheet is
   no longer render-blocking third-party CSS, and each family ships with a
   size-adjusted local fallback, so the swap cannot shift layout on a cold
   cache. Fonts were previously loaded by raw <link> with no fallback metrics. */

const archivo = Archivo({
  subsets: ['latin'],
  weight: 'variable',
  axes: ['wdth'],
  style: ['normal', 'italic'],
  display: 'swap',
  variable: '--font-archivo',
});

const display = Bricolage_Grotesque({
  subsets: ['latin'],
  weight: 'variable',
  axes: ['opsz'],
  display: 'swap',
  variable: '--font-display-face',
});

const plexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  style: ['normal', 'italic'],
  display: 'swap',
  variable: '--font-plex-mono',
});

/* Spectral — the certifying voice on the marketing surface. A low-contrast
   screen serif with a documentary register: it reads as published rather than
   decorated, which is what a masthead has to do. It is loaded for the
   landing's display and verdict lines; the product surface keeps its
   grotesk-led voice. */
const serif = Spectral({
  subsets: ['latin'],
  weight: ['300', '400'],
  style: ['normal', 'italic'],
  display: 'swap',
  variable: '--font-serif-face',
});

const siteUrl = getSiteUrl();

const organizationJsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': siteUrl + '/#organization',
      name: SITE_NAME,
      url: siteUrl,
      logo: siteUrl + '/logo.svg',
      description: 'Evidence-first SEO, GEO, content, publishing, and growth workflows for modern publishers',
      knowsAbout: [
        'search engine optimization',
        'technical SEO',
        'content optimization',
        'generative engine optimization',
        'AI search visibility',
        'organic traffic',
        'affiliate marketing',
        'keyword research',
        'content strategy',
        'internal linking',
        'structured data',
        'WordPress publishing',
        'rank tracking',
      ],
      contactPoint: {
        '@type': 'ContactPoint',
        contactType: 'customer support',
        email: 'support@blogpilot.ai',
        url: siteUrl + '/contact',
      },
    },
    {
      '@type': 'WebSite',
      '@id': siteUrl + '/#website',
      url: siteUrl,
      name: SITE_NAME,
      publisher: { '@id': siteUrl + '/#organization' },
      description: 'Evidence-first SEO and GEO workflows, free SEO tools, organic traffic growth, affiliate revenue tracking, practical guides, and connected publishing operations',
      inLanguage: 'en',
    },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: SITE_NAME + ' — ' + SITE_TAGLINE + ' for SEO & AI Search',
    template: '%s | ' + SITE_NAME,
  },
  description: 'AI SEO platform for organic traffic and affiliate sites: free SEO tools, keyword research, AI writing, GEO, WordPress publishing, and rank tracking. Start free — no credit card',
  applicationName: SITE_NAME,
  category: 'SEO and marketing software',
  referrer: 'strict-origin-when-cross-origin',
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    ...(process.env.BING_SITE_VERIFICATION
      ? { other: { 'msvalidate.01': process.env.BING_SITE_VERIFICATION } }
      : {}),
  },
  openGraph: {
    type: 'website',
    url: siteUrl,
    siteName: SITE_NAME,
    title: 'BlogPilot — AI SEO Platform for Organic Traffic & Free SEO Tools',
    description: 'Free SEO tools, keyword research, AI writing, GEO, affiliate revenue tracking and WordPress publishing — start free, grow organic traffic',
    locale: 'en',
    images: [{ url: siteUrl + '/opengraph-image', width: 1200, height: 630 }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'BlogPilot — AI SEO Platform for Organic Traffic & Free SEO Tools',
    description: 'Free SEO tools, AI writing, GEO and affiliate revenue tracking. Start free — grow organic traffic',
    images: [siteUrl + '/opengraph-image'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 },
  },
  icons: { icon: '/logo.svg' },
  manifest: '/manifest.webmanifest',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${archivo.variable} ${display.variable} ${plexMono.variable} ${serif.variable}`}
    >
      <body className="min-h-screen bg-background text-foreground antialiased">
        {/* Safety net: without JavaScript, nothing that animates in may stay
            hidden. The reveal system and the framer-motion entrances both
            paint their hidden state into the server HTML, so this restores
            every one of them. */}
        <noscript>
          <style>{`[data-reveal],[data-reveal] *,[style*="opacity:0"],[style*="opacity: 0"]{opacity:1 !important;transform:none !important}`}</style>
        </noscript>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }} />
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem={false}
          themes={['light']}
          disableTransitionOnChange
        >
          <AppShell>{children}</AppShell>
        </ThemeProvider>
      </body>
    </html>
  );
}
