import type { Metadata } from 'next';
import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { absoluteUrl } from '@/lib/site';
import { PageMasthead } from '@/components/site/page-masthead';

export const metadata: Metadata = {
  title: 'Contact BlogPilot Support',
  description: 'Contact BlogPilot for product, account, privacy, security, billing, and refund questions',
  alternates: { canonical: absoluteUrl('/contact') },
};

const topics = [
  ['Product support', 'Questions about features, tools, integrations, generation, or publishing.'],
  ['Billing and refunds', 'Plan, credit, subscription, payment, cancellation, and refund questions.'],
  ['Privacy', 'Account export, correction, deletion, or data questions.'],
  ['Security', 'Suspected vulnerabilities or security-related reports.'],
];

export default function ContactPage() {
  const delayFor = (index: number) => ({ '--reveal-delay': `${index * 70}ms` }) as React.CSSProperties;

  return (
    <main className="site-hero-mesh mx-auto max-w-[1280px] px-5 py-12 sm:px-8 md:py-16 lg:px-10">
      <PageMasthead
        dateline="BlogPilot AI"
        section="Contact"
        title="Contact BlogPilot Support"
        lede="Send the team a message for product support, billing, privacy, or security questions"
      />
      <section className="site-card mx-auto mt-10 max-w-2xl p-8 text-center" data-reveal>
        <p className="site-kicker text-[#1D4B37]">Support email</p>
        <a href="mailto:support@blogpilot.ai" className="font-story mt-3 inline-block text-[clamp(1.5rem,3vw,2rem)] tracking-[-0.03em] text-[#111614] transition-colors hover:text-[#1D4B37]">support@blogpilot.ai</a>
        <p className="site-meta mt-3 text-muted-foreground">For faster help, include the account email, the page or workflow involved, and a short description of what happened. Never send passwords, API keys, or payment-card details.</p>
        <p className="site-meta mt-4 text-muted-foreground">For a new Polar order, receipt, or refund request, follow the support link in your Polar transaction email or contact <a href="mailto:support@polar.sh" className="font-semibold text-[#1D4B37] underline underline-offset-4">support@polar.sh</a>. Polar is the Merchant of Record for new paid BlogPilot orders. Any older Paddle transaction, if applicable, remains subject to the provider details on its original receipt.</p>
        <p className="site-meta mt-3 text-muted-foreground">Read our <Link href="/refund-policy" className="font-semibold text-[#1D4B37] underline underline-offset-4">Refund Policy</Link> for the process and applicable terms.</p>
      </section>
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {topics.map(([title, body], index) => (
          <section key={title} className="site-card p-6" data-reveal data-tilt style={delayFor(index)}>
            <h2 className="site-card-title text-[#111614]">{title}</h2>
            <p className="site-meta mt-2 text-muted-foreground">{body}</p>
          </section>
        ))}
      </div>
      <nav aria-label="Policies" className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold text-[#1D4B37]">
        <Link href="/terms" className="underline underline-offset-4">Terms of Service</Link>
        <Link href="/privacy" className="underline underline-offset-4">Privacy Policy</Link>
        <Link href="/cookies" className="underline underline-offset-4">Cookie Policy</Link>
        <Link href="/refund-policy" className="underline underline-offset-4">Refund Policy</Link>
      </nav>
      <section className="relative mt-8 overflow-hidden rounded-[28px] border border-[#E2E3DE] bg-white p-7" data-reveal>
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(26rem_14rem_at_90%_-20%,rgba(10,119,118,.07),transparent_70%)]" aria-hidden="true" />
        <div className="relative flex items-start gap-3">
          <ShieldCheck className="mt-0.5 size-5 text-[#1D4B37]" />
          <div>
            <h2 className="site-card-title text-[#111614]">Security matters</h2>
            <p className="site-meta mt-1 text-[#4A504C]">For a suspected vulnerability, email support@blogpilot.ai with enough detail to reproduce the issue. Do not include passwords, secret keys, or unnecessary personal information</p>
          </div>
        </div>
      </section>
    </main>
  );
}
