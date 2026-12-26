import type { Metadata } from 'next';
import { absoluteUrl } from '@/lib/site';
import { LegalDoc, type LegalSection } from '@/components/legal/legal-doc';

export const metadata: Metadata = {
  title: 'Terms of Service',
  description: 'Terms governing access to and use of the BlogPilot website, tools, reports, and related services',
  alternates: { canonical: absoluteUrl('/terms') },
};

const sections: LegalSection[] = [
  {
    title: '1. About BlogPilot',
    body: 'BlogPilot is designed to help website owners, publishers, marketers, and content teams research, analyse, and improve their websites through search engine optimisation (SEO), content optimisation, technical analysis, AI-search readiness, Generative Engine Optimisation (GEO), and related workflows.\n\nDepending on the features available, the Service may include keyword research, content analysis, website audits, metadata and structured-data checks, AI-search readiness assessments, monitoring, reports, and AI-assisted recommendations.\n\nFeatures, usage limits, and availability may vary by plan and may change as the Service develops. We will communicate material changes where required by applicable law.\n\nBlogPilot is an independent service. It is not affiliated with, endorsed by, or controlled by Google, Bing, ChatGPT, or any other search engine, AI assistant, or third-party platform unless explicitly stated',
  },
  {
    title: '2. Eligibility and accounts',
    body: 'You may use BlogPilot only if you are legally permitted to enter into a binding agreement under the laws applicable to you.\n\nIf you use the Service on behalf of a business or organisation, you confirm that you are authorised to accept these Terms on its behalf.\n\nCertain features may require an account. When creating or maintaining an account, you agree to provide accurate information, keep your login credentials secure, and promptly notify us if you suspect unauthorised access.\n\nYou are responsible for activity conducted through your account, except where applicable law provides otherwise. You must not impersonate another person, provide misleading account information, or transfer account access in violation of these Terms',
  },
  {
    title: '3. Acceptable use',
    body: 'You agree to use BlogPilot lawfully, responsibly, and in accordance with these Terms.\n\nYou must not:',
    list: [
      'Use the Service to violate applicable laws, regulations, contractual obligations, or the rights of others.',
      'Analyse, crawl, scan, or test websites and systems without the necessary ownership, authorisation, or legal permission.',
      'Attempt to gain unauthorised access to BlogPilot, its infrastructure, other users’ accounts, or third-party systems.',
      'Circumvent security controls, rate limits, usage quotas, or access restrictions.',
      'Upload or submit malicious code, harmful payloads, or material intended to compromise the Service or its users.',
      'Interfere with the operation, security, or availability of the Service.',
      'Use the Service to distribute unlawful, deceptive, fraudulent, defamatory, or infringing content.',
      'Collect personal information or confidential data without an appropriate legal basis or the necessary permissions.',
      'Copy, resell, sublicense, or exploit the Service commercially except where we have expressly authorised such use in writing.',
    ],
  },
  {
    title: '4. Your content and submitted information',
    body: 'You retain ownership of the content, text, prompts, keywords, URLs, documents, and other materials you submit to BlogPilot (“User Content”), subject to any rights held by third parties.\n\nYou are responsible for ensuring that you have the necessary rights and permissions to submit User Content and to authorise its processing through the features you use.\n\nYou grant BlogPilot a limited, non-exclusive permission to receive, host, process, transmit, and display your User Content only as reasonably necessary to provide the requested features, maintain and secure the Service, provide support, comply with legal obligations, and enforce these Terms.\n\nThis permission does not transfer ownership of your User Content to BlogPilot.\n\nPlease do not submit passwords, API keys, confidential business information, personal information belonging to others, or other sensitive material unless the relevant feature requires it and you are authorised to provide it.\n\nSome features may rely on third-party infrastructure or AI services. Where applicable, submitted information may be processed by those providers as explained in our Privacy Policy and any relevant feature-specific notice',
  },
  {
    title: '5. AI-generated content, analyses, and recommendations',
    body: 'BlogPilot may provide AI-assisted content, summaries, recommendations, scores, technical findings, optimisation suggestions, or assessments relating to SEO and AI-search readiness.\n\nSuch outputs may be incomplete, inaccurate, outdated, or unsuitable for a particular purpose. AI-generated content may contain factual errors, unsupported statements, or material similar to content available elsewhere.\n\nYou are responsible for reviewing and verifying outputs before relying on them, implementing recommendations, or publishing content. This includes checking factual accuracy, source reliability, originality, permissions, technical impact, and compliance with applicable law and third-party policies.\n\nYou must not assume that an AI-generated statement is true merely because it appears in a BlogPilot report or recommendation',
  },
  {
    title: '6. No guarantee of search rankings or AI citations',
    body: 'BlogPilot does not guarantee improved search rankings, indexing, traffic, engagement, conversions, revenue, or visibility in AI-generated answers.\n\nSEO metrics, audit results, readiness scores, and other assessments are indicators intended to support decision-making. They are not promises of future performance.\n\nSearch engines and AI platforms independently determine how they crawl, index, rank, interpret, reference, or display websites and content. Their systems, policies, and results may change without notice, and BlogPilot cannot control those decisions.\n\nYour website’s results may depend on factors outside our control, including competition, website infrastructure, content quality, authority, platform policies, and changes to third-party systems',
  },
  {
    title: '7. Intellectual property',
    body: 'The BlogPilot name, branding, software, interface, original documentation, and other materials forming part of the Service are owned by BlogPilot or its licensors and are protected by applicable intellectual-property laws.\n\nExcept for the limited right to use the Service in accordance with these Terms, no ownership rights are transferred to you.\n\nSubject to applicable law, third-party rights, and any relevant plan restrictions, you may use the reports and outputs made available to you for lawful personal, editorial, or business purposes.\n\nYou remain responsible for ensuring that your use of those materials does not infringe another person’s intellectual-property, privacy, or other rights.\n\nYou must not copy, distribute, modify, reverse engineer, resell, or create competing commercial products from the Service except where such conduct is expressly permitted by law or authorised by us in writing',
  },
  {
    title: '8. Free tools, subscriptions, and payments',
    body: 'BlogPilot offers free tools and features alongside paid subscription plans. The features, limits, prices, currency, billing frequency, and renewal terms for each paid plan are shown on the Pricing page and in the checkout process. The information displayed at checkout controls the purchase, including any applicable taxes.\n\nPaid subscriptions renew automatically at the displayed billing interval until cancelled. You can request cancellation from the Billing & Subscription controls in your BlogPilot workspace. For an active Polar subscription, cancellation can be requested through Billing & Subscription and the Polar customer portal and generally takes effect at the next billing cycle under Polar’s Buyer Terms. Deleting your BlogPilot account does not, by itself, cancel a recurring payment; cancel the subscription separately before deleting your account.\n\nPolar acts as the Merchant of Record and authorized reseller for new paid orders processed through Polar checkout. Polar’s Buyer Terms govern the buyer-side checkout, payment, subscription, refund, and cancellation process. Polar handles applicable sales-tax collection and remittance as Merchant of Record. BlogPilot receives transaction and subscription information required to activate and manage the plan. BlogPilot does not receive or store full payment-card numbers. BlogPilot provides the software, account, and product support.\n\nRefund and withdrawal requests are handled as described in our Refund Policy, Polar’s Buyer Terms, and mandatory applicable consumer law, without limiting mandatory consumer rights. A refund request is not a guarantee of approval.\n\nWe will not treat an unpublished or merely planned feature as part of a paid offering unless the applicable plan description or agreement states otherwise.',
  },
  {
    title: '9. Third-party services and links',
    body: 'BlogPilot may use or link to third-party services, including hosting providers, APIs, AI services, analytics providers, payment processors, and external data sources.\n\nThird-party services are subject to their own terms, privacy notices, availability, and limitations. BlogPilot does not control independent third-party systems and cannot guarantee their accuracy, uninterrupted availability, or future behaviour.\n\nThe presence of a third-party link, service, or data source does not necessarily mean that BlogPilot endorses it.\n\nYou are responsible for reviewing any third-party terms that apply to services you choose to use or connect',
  },
  {
    title: '10. Service availability and changes',
    body: 'We aim to provide a reliable and useful Service, but we do not guarantee that every feature will always be available, uninterrupted, secure, or error-free.\n\nWe may perform maintenance, introduce or modify features, apply reasonable usage limits, or suspend access when necessary to protect security, maintain service integrity, address abuse, comply with law, or resolve payment-related issues.\n\nWhere reasonably practicable, we will provide notice of material changes affecting active paid services, subject to applicable law and urgent security or operational requirements',
  },
  {
    title: '11. Disclaimers',
    body: 'To the maximum extent permitted by applicable law, the Service is provided on an “as available” basis without guarantees that every analysis, metric, recommendation, report, or AI-generated output will be accurate, complete, current, or suitable for your particular needs.\n\nBlogPilot does not provide legal, financial, or other regulated professional advice through its general SEO and AI-search tools. You should seek qualified professional advice where your circumstances require it.\n\nNothing in these Terms excludes any warranty, protection, or right that cannot lawfully be excluded',
  },
  {
    title: '12. Limitation of liability',
    body: 'To the maximum extent permitted by applicable law, BlogPilot will not be liable for indirect, incidental, special, consequential, or punitive losses, or for loss of profits, revenue, business opportunities, goodwill, data, or search visibility arising from the use of, or inability to use, the Service.\n\nWhere liability may lawfully be limited, BlogPilot’s liability will be limited to the extent permitted by the law applicable to the claim.\n\nNothing in these Terms excludes or limits liability where such exclusion or limitation is prohibited by law, including mandatory consumer protections.\n\nYou are responsible for maintaining appropriate backups and reviewing changes before applying recommendations or generated content to a live website',
  },
  {
    title: '13. Suspension and termination',
    body: 'You may stop using BlogPilot at any time. You can delete your account from the Settings area of your workspace.\n\nDeleting your BlogPilot account does not cancel a recurring Polar subscription. Cancel it separately through Billing & Subscription and the Polar customer portal before deleting the account. Any older Paddle subscription, if applicable, must be managed using the instructions on its original receipt.\n\nWe may restrict, suspend, or terminate access where reasonably necessary because of a material breach of these Terms, suspected fraud or abuse, security risks, legal requirements, or other legitimate operational reasons.\n\nWhere appropriate and legally permitted, we will provide notice or an opportunity to address the issue.\n\nAccount deletion removes account-linked records, subject to information that must or may be retained for legal compliance, security, billing, dispute resolution, or other purposes described in our Privacy Policy and permitted by applicable law.',
  },
  {
    title: '14. Changes to these Terms',
    body: 'We may update these Terms to reflect changes to BlogPilot, its features, business practices, or applicable legal requirements.\n\nWhen we make changes, we will update the “Last updated” date and provide additional notice where required by law.\n\nThe revised Terms will apply from the effective date stated in the notice or on this page. Where applicable law requires affirmative acceptance, we will obtain it before applying the updated Terms',
  },
  {
    title: '15. Applicable law and consumer rights',
    body: 'These Terms do not exclude or limit mandatory consumer protections or statutory rights that apply to you under applicable law. Any dispute will be handled by the courts that have jurisdiction under the law applicable to the dispute. Nothing in this section prevents you from relying on a consumer right or forum that cannot lawfully be waived or excluded.',
  },
];

export default function TermsPage() {
  return (
    <LegalDoc
      currentPath="/terms"
      breadcrumb="Terms"
      kicker="Legal"
      title="Terms of Service"
      lede="These Terms of Service (“Terms”) govern your access to and use of the BlogPilot website, tools, features, reports, content workflows, and related services (collectively, the “Service”)"
      updated="Last updated: December 26, 2026"
      jsonLdName="Terms of Service"
      description="BlogPilot terms of service"
      intro={
        <>
          <p>Welcome to BlogPilot. These Terms of Service (“Terms”) govern your access to and use of the BlogPilot website, tools, features, reports, content workflows, and related services (collectively, the “Service”)</p>
          <p>By accessing or using the Service, you agree to these Terms. If you do not agree to them, you must not use the Service</p>
        </>
      }
      sections={sections}
      contactCard={{
        title: '16. Contact us',
        body: (
          <>
            <p>For questions about these Terms, account access, or use of BlogPilot, contact:</p>
            <p className="mt-2">
              Email:{' '}
              <a href="mailto:support@blogpilot.ai" className="font-semibold text-[#1D4B37] underline-offset-4 hover:underline">
                support@blogpilot.ai
              </a>
            </p>
            <p className="mt-2">Service brand: BlogPilot AI</p>
            <p className="mt-2">Polar is the Merchant of Record for new paid orders. For buyer-side payment or refund support, review <a href="https://polar.sh/legal/checkout-buyer-terms" target="_blank" rel="noreferrer" className="font-semibold text-[#1D4B37] underline-offset-4 hover:underline">Polar’s Buyer Terms</a> or contact <a href="mailto:support@polar.sh" className="font-semibold text-[#1D4B37] underline-offset-4 hover:underline">support@polar.sh</a>. Older Paddle transactions, if applicable, remain subject to their original receipt terms.</p>
          </>
        ),
      }}

    />
  );
}
