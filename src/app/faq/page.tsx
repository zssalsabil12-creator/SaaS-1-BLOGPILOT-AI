import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Plus, HelpCircle } from 'lucide-react';
import { absoluteUrl } from '@/lib/site';
import { PLANS } from '@/lib/billing';
import { ALL_TOOLS } from '@/lib/free-tools/tool-registry';
import { PageMasthead } from '@/components/site/page-masthead';

export const metadata: Metadata = {
  title: 'FAQ: Plans, Credits & Publishing',
  description: 'Answers on BlogPilot plans and credits, WordPress publishing, AI article workflows, GEO checks, billing, privacy and comparisons with other SEO tools',
  alternates: { canonical: absoluteUrl('/faq') },
};

const faqs = [
  ['What is BlogPilot?', 'An AI SEO and content platform. BlogPilot runs keyword research, competitor analysis, AI article writing, on-page SEO, GEO and AI-citation audits, WordPress publishing, content decay detection, and revenue tracking in one loop.'],
  ['Can I use BlogPilot without paying?', `Yes. All ${ALL_TOOLS.length} SEO and GEO tools are free with no account, and the Free plan ($0) includes 10 credits and 1 connected site to try the full workflow.`],
  ['What are credits?', 'Credits are the AI capacity your plan includes for writing, briefs, and analysis: 10 on Free ($0), 50 on Starter ($29), 200 on Pro ($79), and 2,000 on Agency ($199) per month. Your account balance shows what is left.'],
  ['How much do the plans cost?', 'Free is $0 with 10 credits and 1 site. Starter is $29/month with 50 credits and 3 sites, Pro is $79/month with 200 credits, 15 sites, and auto-publish, and Agency is $199/month with 2,000 credits and unlimited sites.'],
  ['Do you guarantee rankings or AI citations?', 'No. BlogPilot reports observed evidence and diagnostic signals. Search engines and AI-answer systems use proprietary, query-dependent signals, so no page-level tool can honestly guarantee rankings, traffic, revenue, or citations.'],
  ['Can I publish to my own site?', 'Yes. Connect a supported integration such as WordPress and publish from BlogPilot. Autopilot auto-publish is included on Pro and Agency, and the actions you get depend on the permissions you grant.'],
  ['Does BlogPilot replace Google Search Console?', 'No. Search Console remains a first-party source of performance data. BlogPilot uses connected evidence to turn that data into analysis, opportunities, and follow-up workflows.'],
  ['How are credentials protected?', 'Server-side encryption. Sensitive integration credentials are encrypted with AES-256-GCM, authentication sessions are signed, and sensitive authenticated operations are verified again on the server.'],
  ['Can I cancel?', 'Yes. You can request cancellation from Billing & Subscription in your BlogPilot workspace and the Polar customer portal. Deleting your BlogPilot account alone does not cancel a recurring Polar subscription; cancel it separately before deleting your account.'],
  ['Where can I compare BlogPilot with other SEO tools?', 'On the comparisons hub. Structured pages cover Surfer, Semrush, Frase, and Jasper, including each competitor’s strengths and BlogPilot’s stated limitations.'],
  ['How do I request a refund?', 'For new paid orders, Polar is the Merchant of Record. Follow the buyer-support instructions in your Polar order confirmation or contact support@polar.sh for billing or refund requests. Older Paddle transactions, if any, remain subject to the provider and terms shown on the original receipt. For product-access or account problems, contact support@blogpilot.ai.'],
  ['Can I request a copy or deletion of my data?', 'Yes. Email support@blogpilot.ai from the address associated with your account for an export, correction, or deletion request. We may need to verify ownership, and some records may need to be retained for security, legal, accounting, or dispute-resolution reasons.'],
];

export default function FAQPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  };

  return (
    <main className="site-hero-mesh mx-auto max-w-[1280px] px-5 py-12 sm:px-8 md:py-16 lg:px-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <PageMasthead
        dateline="BlogPilot AI"
        section="Questions"
        title="Frequently asked questions"
        lede="Direct answers on plans, credits, WordPress publishing and SEO workflows — before you connect a site or choose a plan"
      />

      <p className="mb-6 text-sm text-muted-foreground">Read the full <Link href="/refund-policy" className="font-semibold text-[#1D4B37] underline underline-offset-4">Refund Policy</Link> for details.</p>
      <div className="qa mt-2">
        {faqs.map(([question, answer], index) => (
          <details
            key={question}
            className="qa__item"
            data-reveal
            style={{ '--reveal-delay': `${Math.min(index, 6) * 60}ms` } as React.CSSProperties}
          >
            <summary>
              <span>{question}</span>
              <Plus className="qa__mark size-4" aria-hidden />
            </summary>
            <p className="qa__answer">{answer}</p>
          </details>
        ))}
      </div>

      <section className="relative mt-10 overflow-hidden rounded-[28px] border border-[#E2E3DE] bg-white p-8" data-reveal>
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(28rem_16rem_at_88%_-20%,rgba(10,119,118,.08),transparent_70%),radial-gradient(22rem_14rem_at_0%_120%,rgba(211,154,79,.06),transparent_72%)]" aria-hidden="true" />
        <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="site-kicker text-[#8F5A14]">Still exploring?</p>
            <h2 className="site-h2--sm mt-2 text-[#111614]">Try the free tools before committing to a plan</h2>
            <p className="site-meta mt-2 text-[#4A504C]">Run the same checks yourself — no account needed</p>
          </div>
          <Link href="/free-tools" className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#111614] px-6 py-3 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:bg-[#1D4B37]">Explore free tools <ArrowRight className="size-4" /></Link>
        </div>
      </section>

      <section className="mt-8 grid gap-4 sm:grid-cols-3">
        {PLANS.slice(0, 3).map((plan, index) => (
          <Link
            key={plan.id}
            href="/pricing"
            data-tilt
            data-reveal
            style={{ '--reveal-delay': `${index * 80}ms` } as React.CSSProperties}
            className="site-card p-5 hover:border-[#1D4B37]/30"
          >
            <p className="site-kicker text-[#8F5A14]">{plan.name}</p>
            <p className="font-story mt-2 text-3xl text-[#111614]">{'$' + plan.priceMonthly}<span className="text-xs font-semibold text-muted-foreground">{plan.priceMonthly ? '/month' : ''}</span></p>
            <p className="mt-1 text-xs text-muted-foreground">{plan.description}</p>
          </Link>
        ))}
      </section>
    </main>
  );
}
