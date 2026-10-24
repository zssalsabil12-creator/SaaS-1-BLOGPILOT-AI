import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Check, HelpCircle } from 'lucide-react';
import { absoluteUrl } from '@/lib/site';
import { PLANS } from '@/lib/billing';
import { PageMasthead } from '@/components/site/page-masthead';

export const metadata: Metadata = {
  title: 'Pricing — AI SEO Plans from Free to $199/mo',
  description: 'Compare BlogPilot plans: Free (10 AI credits), Starter $29, Pro $79 with auto-publish, and Agency $199 with unlimited sites. Every plan includes SEO, AI writing and GEO workflows',
  alternates: { canonical: absoluteUrl('/pricing') },
};

const extras: Record<string, string[]> = {
  free: ['10 credits included', '1 connected site', 'Public free SEO & GEO tools', 'Manual publishing workflow'],
  starter: ['50 AI credits / month', '3 connected sites', 'Core SEO + content workflow', 'Pre-publish quality gate'],
  pro: ['200 AI credits / month', '15 connected sites', 'Advanced SEO workflows', 'Auto-publish support', 'Growth and performance workflows'],
  agency: ['2,000 AI credits / month', 'Unlimited connected sites', 'Advanced workflows at scale', 'Auto-publish support', 'Agency-oriented operations'],
};

const faqs = [
  ['Is there a free plan?', 'Yes. New accounts start on the Free plan with 10 AI credits and one connected site — plus the full library of 49 free SEO and GEO tools, no card required.'],
  ['Do credits reset?', 'Paid plans include a fresh monthly credit allocation. The balance shown in your workspace is always the authoritative number for usage.'],
  ['Can I connect more than one site?', 'Yes. Starter covers 3 sites, Pro covers 15, and Agency is unlimited — with auto-publish support on Pro and Agency.'],
  ['Can I upgrade or downgrade later?', 'Yes. Change plans whenever your publishing volume or site count changes — upgrades take effect immediately, with credit limits updated to match.'],
];

export default function PricingPage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'BlogPilot Pricing',
    url: absoluteUrl('/pricing'),
    description: 'BlogPilot AI plan comparison: Free, Starter, Pro and Agency — AI SEO, writing, GEO and publishing workflows',
    mainEntity: {
      '@type': 'OfferCatalog',
      name: 'BlogPilot plans',
      itemListElement: PLANS.map((plan) => ({
        '@type': 'Offer',
        name: `${plan.name} plan`,
        price: plan.priceMonthly,
        priceCurrency: 'USD',
        description: plan.description,
      })),
    },
  };

  const delayFor = (index: number) => ({ '--reveal-delay': `${index * 80}ms` }) as React.CSSProperties;

  return (
    <main className="relative overflow-hidden">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <PageMasthead
        dateline="BlogPilot AI"
        section="07 — The ledger"
        title="Start free. Upgrade when the traffic does"
        lede="Every tier includes SEO research, AI writing and the full GEO toolkit — you only scale credits, connected sites and autopilot publishing as you grow"
        actions={
          <>
            <Link href="/signup" className="site-action">
              Start free <ArrowRight className="size-4" />
            </Link>
            <Link href="/free-tools" className="site-action site-action--ghost">
              Explore free tools
            </Link>
          </>
        }
      />

      <section className="mx-auto max-w-[1280px] px-5 pb-16 sm:px-8 lg:px-10 sm:pb-20">
        <div className="site-card p-6 sm:p-9" data-reveal>
          <div className="ledger">
            <div className="ledger__row ledger__row--price !border-b-0 !pb-4" style={{ borderColor: 'transparent' }}>
              <span className="ledger__index">Plan</span>
              <span className="ledger__aside">Monthly</span>
              <span className="ledger__aside" />
            </div>
            {PLANS.map((plan) => {
              const featured = plan.id === 'pro';
              return (
                <div
                  key={plan.id}
                  data-reveal
                  className="ledger__row ledger__row--price"
                  style={
                    featured
                      ? {
                          boxShadow: 'inset 2px 0 0 #1D4B37',
                          background:
                            'linear-gradient(90deg, rgba(29,75,55,.08), rgba(29,75,55,0) 72%)',
                          paddingInline: '1rem',
                        }
                      : undefined
                  }
                >
                  <div>
                    <p
                      className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em]"
                      style={{ color: featured ? '#1D4B37' : '#8F5A14' }}
                    >
                      {plan.name}
                    </p>
                    <p className="mt-2 max-w-[36ch] text-[13.5px] leading-[1.6]" style={{ color: '#4A504C' }}>
                      {plan.description}
                    </p>
                    <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">
                      {(extras[plan.id] ?? []).map((feature) => (
                        <li key={feature} className="flex items-start gap-1.5 text-[13px]" style={{ color: '#4A504C' }}>
                          <Check className="mt-0.5 size-3.5 shrink-0" style={{ color: '#1D4B37' }} aria-hidden />
                          {feature}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex items-baseline gap-1">
                    <span
                      className="font-display text-[2.1rem] font-semibold leading-none tabular-nums tracking-[-0.05em]"
                      style={{ color: featured ? '#8F5A14' : '#111614' }}
                    >
                      {'$' + plan.priceMonthly}
                    </span>
                    <span className="text-[12px]" style={{ color: '#666B66' }}>
                      {plan.priceMonthly === 0 ? 'to start' : '/month'}
                    </span>
                  </div>

                  <Link
                    href="/signup"
                    className={featured ? 'site-action site-action--pine' : 'site-action site-action--ghost'}
                  >
                    {plan.id === 'free' ? 'Start free' : 'Choose plan'}
                    <ArrowRight className="size-4" />
                  </Link>
                </div>
              );
            })}
          </div>
        </div>

        <div className="site-card mt-5 p-6" data-reveal>
          <div className="grid gap-4 text-sm sm:grid-cols-3">
            <div><p className="font-bold text-[#111614]">Credits</p><p className="mt-1 text-[#666B66]">10 / 50 / 200 / 2,000 credits per month</p></div>
            <div><p className="font-bold text-[#111614]">Connected sites</p><p className="mt-1 text-[#666B66]">1 / 3 / 15 / unlimited site capacity</p></div>
            <div><p className="font-bold text-[#111614]">Automation</p><p className="mt-1 text-[#666B66]">Auto-publish is available on Pro and Agency</p></div>
          </div>
        </div>
      </section>

      <section className="border-y border-[#E2E3DE] bg-[#F0F1ED] py-16 sm:py-20">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <div className="flex items-center gap-4" data-reveal>
            <span className="icon-tile size-10"><HelpCircle className="size-5" /></span>
            <div>
              <p className="site-eyebrow text-[#8F5A14]">A few questions</p>
              <h2 className="site-h2--sm text-[#111614]">Before you choose a plan</h2>
            </div>
          </div>
          <div className="mt-8 divide-y divide-[#E2E3DE] overflow-hidden rounded-[10px] border border-[#E2E3DE] bg-[#FFFFFF]">
            {faqs.map(([question, answer], index) => <div key={question} className="p-6" data-reveal style={delayFor(index)}><h3 className="site-card-title text-[#111614]">{question}</h3><p className="site-body mt-2 text-[#666B66]">{answer}</p></div>)}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 py-20 text-center sm:px-6">
        <div data-reveal>
          <p className="site-eyebrow text-[#8F5A14]">Start with the free layer</p>
           <h2 className="site-h2 mx-auto mt-3 max-w-3xl text-[#111614]">Try the tools before you pay a cent</h2>
          <p className="site-body mx-auto mt-4 max-w-2xl text-[#666B66]">49 free SEO and GEO tools, no account needed. When you are ready for the full workflow, your first site connects in minutes</p>
          <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
            <Link href="/free-tools" className="inline-flex items-center justify-center rounded-[3px] border border-[#E2E3DE] bg-white px-6 py-3 text-sm font-bold text-[#111614] transition hover:-translate-y-0.5 hover:bg-[#F7F7F4]">Explore free tools</Link>
            <Link href="/signup" className="inline-flex items-center justify-center rounded-[3px] bg-[#111614] px-6 py-3 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:bg-[#1D4B37]">Create your account</Link>
          </div>
        </div>
      </section>
    </main>
  );
}
