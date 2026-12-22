import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, BookOpen, Compass, ExternalLink, Library, Scale, ShieldCheck, Sparkles } from 'lucide-react';
import { ALL_TOOLS } from '@/lib/free-tools/tool-registry';
import { COMPARISONS } from '@/lib/compare/competitors';
import { TOOL_CATEGORY_PAGES } from '@/components/free-tools/free-tool-category-page';
import { absoluteUrl } from '@/lib/site';
import { PageMasthead } from '@/components/site/page-masthead';

export const metadata: Metadata = {
  title: 'Site Map',
  description: 'A human-readable map of BlogPilot AI product pages, free tools, resources, comparisons, and policies',
  alternates: { canonical: absoluteUrl('/site-map') },
};

const coreRoutes: Array<[string, string, string]> = [
  ['/features', 'Platform', 'Explore the connected SEO, GEO, content, publishing, and growth workflow.'],
  ['/pricing', 'Pricing', 'Compare plans, capacity, connected sites, and automation.'],
  ['/free-tools', 'Free tools', 'Browse the public SEO and GEO toolkit.'],
  ['/about', 'About', 'Understand the product philosophy and operating principles.'],
  ['/contact', 'Contact', 'Reach support for product, billing, privacy, or security questions.'],
];

const guideRoutes: Array<[string, string]> = [
  ['/guides', 'SEO & GEO guides'],
  ['/guides/seo-page-audit-guide', 'SEO page audit guide'],
  ['/guides/generative-engine-optimization-guide', 'GEO framework guide'],
  ['/guides/how-to-get-cited-in-ai-search', 'AI citation guide'],
  ['/guides/keyword-gap-analysis-guide', 'Keyword gap analysis guide'],
  ['/guides/technical-seo-launch-checklist', 'Technical SEO launch checklist'],
];

const legalRoutes: Array<[string, string]> = [
  ['/privacy', 'Privacy policy'],
  ['/terms', 'Terms of service'],
  ['/cookies', 'Cookie policy'],
  ['/refund-policy', 'Refund policy'],
];

export default function SiteMapPage() {
  const comparisonEntries = Object.values(COMPARISONS);

  return (
    <main className="site-hero-mesh mx-auto max-w-[1280px] px-5 py-12 sm:px-8 md:py-16 lg:px-10">
      <PageMasthead
        dateline="BlogPilot AI"
        section="Site map"
        title="Find the page, tool, or policy you need"
        lede="A human-readable navigation map for the public BlogPilot site. Private workspaces, account pages, and API endpoints are intentionally excluded"
      />

      <section className="mt-10 grid gap-5 lg:grid-cols-3">
        <div className="site-card p-7 lg:col-span-2" data-reveal>
          <div className="flex items-center gap-2"><Sparkles className="size-5 text-[#1D4B37]" /><h2 className="site-card-title text-[#111614]">Core product &amp; resources</h2></div>
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            {coreRoutes.map(([href, title, body]) => (
              <Link key={href} href={href} data-tilt className="group rounded-2xl border border-border/80 p-5 transition hover:border-[#1D4B37]/40 hover:bg-[#FFFFFF]">
                <h3 className="site-card-title font-semibold text-[#111614]">{title}</h3>
                <p className="site-meta mt-1.5 text-muted-foreground">{body}</p>
                <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#1D4B37]">Open <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" /></span>
              </Link>
            ))}
          </div>
        </div>

        <div className="site-card p-7" data-reveal>
          <div className="flex items-center gap-2"><ShieldCheck className="size-5 text-[#1D4B37]" /><h2 className="site-card-title text-[#111614]">Trust &amp; legal</h2></div>
          <div className="mt-6 space-y-2">
            {legalRoutes.map(([href, title]) => (
              <Link key={href} href={href} className="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold transition hover:bg-[#F7F7F4]">
                <span>{title}</span><ArrowRight className="size-4 text-muted-foreground" />
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="site-card mt-6 p-7" data-reveal>
        <div className="flex items-center gap-2"><BookOpen className="size-5 text-[#1D4B37]" /><h2 className="site-card-title text-[#111614]">Guides</h2></div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {guideRoutes.map(([href, title]) => (
            <Link key={href} href={href} data-tilt className="rounded-2xl border border-border p-4 transition hover:border-[#1D4B37]/40 hover:bg-[#FFFFFF]">
              <p className="site-card-title font-semibold text-[#111614]">{title}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">Evidence-first guidance for SEO, GEO, AI search, and launch readiness</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="site-card mt-6 p-7" data-reveal>
        <div className="flex items-center gap-2"><Library className="size-5 text-[#1D4B37]" /><h2 className="site-card-title text-[#111614]">Free tool library</h2><span className="site-kicker ml-auto rounded-full bg-[#F7F7F4] px-3 py-1 text-[#6E3F14]">{ALL_TOOLS.length} tools</span></div>
        <div className="mt-5 flex flex-wrap gap-2">
          {ALL_TOOLS.map((tool) => (
            <Link key={tool.href} href={tool.href} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-2 text-xs font-semibold transition hover:border-[#1D4B37]/40 hover:bg-[#FFFFFF]">{tool.title}<ExternalLink className="size-3" /></Link>
          ))}
        </div>
        <div className="mt-6 border-t border-[#F0F1ED] pt-5">
          <p className="site-kicker font-semibold text-muted-foreground">Tool categories</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {TOOL_CATEGORY_PAGES.map((page) => <Link key={page.slug} href={'/free-tools/' + page.slug} className="rounded-full bg-[#F7F7F4] px-3 py-2 text-xs font-semibold transition hover:bg-[#E2E3DE]">{page.title}</Link>)}
          </div>
        </div>
      </section>

      <section className="site-card mt-6 p-7" data-reveal>
        <div className="flex items-center gap-2"><Scale className="size-5 text-[#1D4B37]" /><h2 className="site-card-title text-[#111614]">Comparisons</h2></div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {comparisonEntries.map((comparison) => (
            <Link key={comparison.slug} href={'/compare/' + comparison.slug} data-tilt className="rounded-2xl border border-border p-4 transition hover:border-[#1D4B37]/40 hover:bg-[#FFFFFF]">
              <p className="site-kicker font-semibold text-muted-foreground">BlogPilot vs</p>
              <h3 className="site-card-title mt-1 text-[#111614]">{comparison.competitor}</h3>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{comparison.competitorTagline}</p>
            </Link>
          ))}
        </div>
      </section>

      <p className="mt-8 text-center text-xs text-muted-foreground">Private dashboard routes and API endpoints are excluded from this public map and from the public sitemap</p>
    </main>
  );
}
