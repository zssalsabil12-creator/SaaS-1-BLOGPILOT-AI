import type { Metadata } from 'next';
import { absoluteUrl } from '@/lib/site';
import { LegalDoc, type LegalSection } from '@/components/legal/legal-doc';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'How BlogPilot AI collects, uses, stores, discloses, and protects personal information',
  alternates: { canonical: absoluteUrl('/privacy') },
};

const sections: LegalSection[] = [
  {
    title: '1. Information We Collect',
    body: 'The information we process depends on how you use BlogPilot, which features you choose, and the Service configuration in effect at the time',
    subs: [
      {
        title: '1.1 Account and Contact Information',
        body: 'When you create an account, contact our support team, or use account-related features, we may process information such as:',
        list: [
          'Name and email address.',
          'Account identifier and account preferences.',
          'Authentication and account-security information.',
          'Communications and support requests you send to us.',
        ],
      },
      {
        title: '1.2 Website URLs and Tool Inputs',
        body: 'When you use a BlogPilot tool, you may submit information such as:\n\nWebsite URLs or domain names.\nKeywords, search terms, and content briefs.\nText, prompts, and other instructions.\nPage content, metadata, or structured data needed for an analysis.\nTool settings and other information you choose to provide.\n\nWe process these inputs as reasonably necessary to deliver the feature you request, generate results, maintain the Service, and protect it against misuse.\n\nYou should only submit websites and materials that you are authorised to analyse. Please do not submit passwords, API keys, confidential third-party information, or sensitive personal information unless a feature expressly requires it and you have the necessary authority and legal basis',
      },
      {
        title: '1.3 Reports and Usage History',
        body: 'Depending on the features available, we may process or store tool results, audit findings, scores, recommendations, generated text, report settings, and related history.\n\nWhether results are saved, how long they remain available, and whether they are associated with an account depend on the relevant feature and the Service’s actual implementation',
      },
      {
        title: '1.4 Technical and Security Information',
        body: 'When you visit or use the Service, our systems and service providers may process technical information such as:\n\nIP address.\nBrowser type and version.\nDevice and operating-system information.\nDates, times, and requested pages or features.\nReferring URLs and general interaction events.\nError reports, diagnostic information, and security logs.\n\nWe use this information where necessary to deliver the Service, diagnose technical problems, understand performance, prevent abuse, and protect the security and integrity of our systems',
      },
      {
        title: '1.5 Payment and Subscription Information',
        body: 'If paid plans or purchases are available, we may process information relating to your selected plan, billing status, transaction references, invoices, and subscription changes.\n\nPayment card information may be collected and processed directly by the payment provider used for the transaction. The information available to BlogPilot will depend on that provider and the payment integration.\n\nWe will identify the relevant payment provider and explain its role once the applicable payment system is confirmed',
      },
      {
        title: '1.6 Cookies and Similar Technologies',
        body: 'BlogPilot may use cookies, local storage, pixels, and similar technologies to support essential website functions, remember preferences, measure performance, or provide advertising where enabled.\n\nThe categories of technologies used, their purposes, and the choices available to you are described in our Cookie Policy. The policy and the site’s consent controls must reflect the technologies actually used by the deployed Service',
      },
    ],
  },
  {
    title: '2. How We Use Information',
    body: 'Subject to applicable law, we may use information for the following purposes:\n\nProviding the Service. To operate tools, process submitted URLs and content, generate reports, maintain account features, and deliver requested functionality.\n\nManaging accounts. To authenticate users, maintain account settings, provide account support, and communicate important service information.\n\nImproving reliability. To troubleshoot errors, monitor performance, understand how features are used, and improve the usability and reliability of the Service.\n\nProtecting security. To detect suspicious activity, prevent abuse, enforce usage limits, protect accounts, investigate incidents, and maintain system integrity.\n\nProcessing transactions. Where paid features are offered, to manage purchases, subscription status, billing records, cancellations, and related support.\n\nCommunicating with you. To respond to questions, handle requests, provide service-related notices, and send other communications where permitted.\n\nAnalytics and advertising. Where these services are enabled, to measure site performance, understand usage, deliver advertising, or measure advertising effectiveness, subject to applicable consent and other legal requirements.\n\nLegal compliance. To comply with applicable laws, respond to lawful requests, establish or defend legal claims, and enforce our agreements.\n\nWe will not introduce a materially different use of personal information where additional notice or consent is required without taking the steps required by applicable law',
  },
  {
    title: '3. AI-Assisted Features and External Service Providers',
    body: 'Some BlogPilot features may rely on third-party services, including hosting, databases, authentication, website-data providers, analytics, email delivery, payment processing, or artificial intelligence services.\n\nWhen you use a feature that relies on an external provider, certain information may be transmitted to that provider to perform the requested operation. Depending on the feature, this may include a submitted URL, relevant page content, keywords, prompts, or other inputs.\n\nThe information processed, the providers involved, and their retention practices depend on the services and integrations actually enabled by BlogPilot.\n\nThird-party providers may process information under their own privacy notices and contractual arrangements. We will not claim that a provider never retains submitted information or never uses it to improve its models unless the applicable provider terms and configuration substantiate that claim.\n\nBefore publication, this section must be checked against BlogPilot’s production integrations and updated to identify relevant providers and explain their roles',
  },
  {
    title: '4. How We Share Information',
    body: 'We do not disclose personal information indiscriminately. Depending on the circumstances and applicable law, we may share information with the following categories of recipients',
    subs: [
      {
        title: '4.1 Service Providers',
        body: 'We may share information with service providers that help us host, secure, maintain, or operate BlogPilot. These may include infrastructure, database, authentication, support, and email-delivery providers.\n\nSuch providers should receive only the information reasonably necessary for their role and should be subject to appropriate contractual and security arrangements',
      },
      {
        title: '4.2 Providers Used by Specific Features',
        body: 'When a tool or integration requires an external service, relevant inputs and outputs may be shared with that provider to deliver the requested feature.\n\nThe providers used for each feature must be identified accurately in our documentation and, where appropriate, through feature-specific notices',
      },
      {
        title: '4.3 Payment Providers',
        body: 'Where purchases are available, relevant information may be shared with payment providers to process transactions, manage subscriptions, detect fraud, and meet payment-related obligations',
      },
      {
        title: '4.4 Analytics and Advertising Providers',
        body: 'If analytics or advertising services are enabled, the relevant providers may receive technical identifiers, usage information, or other information as described in the applicable notices.\n\nNon-essential technologies and related information sharing will be handled in accordance with the consent and opt-out requirements that apply',
      },
      {
        title: '4.5 Legal and Safety Reasons',
        body: 'We may disclose information where reasonably necessary to comply with applicable law, respond to valid legal process, protect the rights and safety of users or other people, investigate suspected fraud or security incidents, or enforce our Terms',
      },
      {
        title: '4.6 Business Transfers',
        body: 'If BlogPilot is involved in a merger, acquisition, financing, restructuring, or transfer of relevant business assets, information may be transferred as part of that transaction, subject to applicable legal requirements and appropriate safeguards',
      },
      {
        title: '4.7 No Unqualified Claims About Advertising',
        body: 'BlogPilot does not sell personal information for money as a standalone business model. However, some privacy laws define terms such as “sale,” “sharing,” or “targeted advertising” more broadly than an ordinary exchange for money.\n\nIf our advertising or analytics configuration falls within such definitions, we will provide the disclosures and choices required by applicable law',
      },
    ],
  },
  {
    title: '5. Cookies, Analytics, and Advertising',
    body: 'Essential cookies and similar technologies may be used to support functions such as session management, security, and the operation of requested features.\n\nWhere enabled, optional analytics technologies may help us understand traffic, diagnose errors, and assess how our tools are used.\n\nWhere advertising services are enabled, advertising providers may use cookies or similar technologies to deliver or measure advertisements and, where permitted, personalise advertising.\n\nThe actual technologies and vendors will depend on BlogPilot’s live configuration. We will not represent a planned advertising service as active unless it has been implemented.\n\nWhere consent is required, non-essential cookies and similar technologies will be used only after the required consent has been obtained. Where available, you can change your choices through the website’s cookie-preference controls.\n\nFor further information, please review our Cookie Policy',
  },
  {
    title: '6. Legal Bases for Processing',
    body: 'Where data-protection laws such as the General Data Protection Regulation (GDPR) apply, we rely on the legal basis appropriate to each processing activity.\n\nDepending on the circumstances, this may include:\n\nContract: Processing required to provide a service or feature you request.\nLegitimate interests: Processing reasonably necessary for purposes such as service security, fraud prevention, troubleshooting, and responsible product improvement, where those interests are not overridden by your rights.\nLegal obligation: Processing required to comply with applicable law.\nConsent: Processing for which consent is required, such as certain optional cookies or marketing activities.\n\nWhere we rely on consent, you may withdraw it at any time. Withdrawal does not affect the lawfulness of processing carried out before the withdrawal.\n\nThe legal basis for each activity will depend on the actual purpose, the information involved, and the law that applies',
  },
  {
    title: '7. Data Retention',
    body: 'We retain information only for as long as reasonably necessary for the purposes described in this Privacy Policy, subject to legal obligations and other lawful retention needs.\n\nRetention may depend on:\n\nThe type of information collected.\nWhether the information is required to provide an active account or requested feature.\nSecurity, fraud-prevention, and troubleshooting requirements.\nBilling, accounting, and legal obligations.\nThe need to resolve disputes or enforce agreements.\n\nWhere information is no longer required, we will delete it, anonymise it, or otherwise handle it in accordance with applicable law and our retention practices.\n\nSpecific retention periods should be documented for account information, tool inputs, stored reports, support communications, transaction records, analytics, and security logs. These periods must match the actual implementation before this policy is published',
  },
  {
    title: '8. International Data Transfers',
    body: 'BlogPilot and its service providers may process information in countries other than your country of residence.\n\nWhere applicable law restricts international transfers of personal information, we will use an appropriate transfer mechanism or safeguard where required. Depending on the circumstances, this may include contractual safeguards or another transfer mechanism recognised by applicable law.\n\nYou may contact us using the details below to request further information about relevant transfer safeguards, subject to applicable legal restrictions',
  },
  {
    title: '9. Data Security',
    body: 'We use reasonable technical and organisational measures intended to protect information against unauthorised access, loss, misuse, alteration, or disclosure.\n\nThese measures may include access controls, security monitoring, protective infrastructure, and procedures for investigating suspected incidents, according to the systems and practices actually implemented.\n\nNo website, online service, or method of electronic transmission can be guaranteed to be completely secure. You should use strong account credentials, protect your devices, and avoid submitting sensitive information that is not needed for a tool',
  },
  {
    title: '10. Your Privacy Rights and Choices',
    body: 'Depending on your location and the laws that apply, you may have rights to:\n\nRequest access to personal information we hold about you.\nRequest correction of inaccurate or incomplete information.\nRequest deletion of personal information in certain circumstances.\nRequest restriction of, or object to, certain processing.\nReceive certain information in a portable format.\nWithdraw consent where processing relies on consent.\nOpt out of certain targeted advertising or information-sharing practices where applicable.\nLodge a complaint with a competent data-protection authority.\n\nThese rights are not absolute and may be subject to exceptions under applicable law.\n\nTo exercise a privacy right, contact support@blogpilot.ai. We may need to verify your identity and clarify your request before responding. We will handle valid requests within the timeframe required by applicable law.\n\nIf you use a browser to block or delete cookies, some site features may not function as expected. If BlogPilot provides an in-product cookie-preference control, you may use it to revise optional choices',
  },
  {
    title: '11. Account Deletion',
    body: 'Where account deletion is available, you may use the relevant account controls to request deletion of your account.\n\nIf no self-service deletion option is available, contact support@blogpilot.ai.\n\nDeleting an account does not necessarily remove every record immediately. We may retain information where necessary or legally permitted for billing, accounting, security, fraud prevention, dispute resolution, legal compliance, or the establishment and defence of legal claims.\n\nAny retained information will remain subject to applicable privacy requirements and our retention practices.\n\nThis section must be aligned with BlogPilot’s actual account-deletion workflow before publication',
  },
  {
    title: '12. Children’s Privacy',
    body: 'BlogPilot is designed for website owners, publishers, marketers, content teams, and other users of SEO and website-analysis tools. It is not intended for children who are below the minimum age required to use the Service or provide valid consent under the laws applicable to them.\n\nIf you believe that a child has provided personal information in circumstances where doing so was not permitted, contact us so that we can review the situation and take appropriate action as required by law',
  },
  {
    title: '13. Third-Party Websites and Services',
    body: 'The Service may contain links to third-party websites, tools, or services. If you follow such a link or choose to connect an external service, that third party’s privacy notice and terms will govern its handling of information.\n\nBlogPilot does not control the independent privacy practices of third-party services. We encourage you to review their policies before submitting personal information to them',
  },
  {
    title: '14. Changes to This Privacy Policy',
    body: 'We may update this Privacy Policy as BlogPilot’s features, integrations, business practices, or legal requirements change.\n\nWhen we update the policy, we will revise the “Last Updated” date. Where required by law, we will provide additional notice or obtain consent for material changes.\n\nWe encourage you to review this page periodically to understand how information is handled',
  },
];

export default function PrivacyPage() {
  return (
    <LegalDoc
      currentPath="/privacy"
      breadcrumb="Privacy"
      kicker="Legal"
      title="Privacy Policy"
      lede="This Privacy Policy explains how we collect, use, store, disclose, and protect information when you visit our website or use our tools and services"
      updated="Last Updated: October 11, 2026"
      jsonLdName="Privacy Policy"
      description="BlogPilot privacy policy"
      intro={
        <>
          <p>At BlogPilot, we value your privacy and are committed to handling personal information responsibly. This Privacy Policy explains how we collect, use, store, disclose, and protect information when you visit our website or use our tools and services</p>
          <p>BlogPilot provides tools for search engine optimisation (SEO), content optimisation, technical website analysis, AI-search readiness, Generative Engine Optimisation (GEO), and related workflows. This Privacy Policy applies to the BlogPilot website, accounts, tools, reports, and related services (collectively, the “Service”)</p>
          <p>By using the Service, you acknowledge that you have had the opportunity to read this Privacy Policy. Where applicable law requires consent for a particular processing activity, we will request that consent separately</p>
        </>
      }
      sections={sections}
      contactCard={{
        title: '15. Contact Us',
        body: (
          <>
            <p>For questions about this Privacy Policy, personal information, or privacy requests, contact:</p>
            <p className="mt-2">
              Privacy Email:{' '}
              <a href="mailto:support@blogpilot.ai" className="font-semibold text-[#1D4B37] underline-offset-4 hover:underline">
                support@blogpilot.ai
              </a>
            </p>
            <p className="mt-2">
              General Support:{' '}
              <a href="mailto:support@blogpilot.ai" className="font-semibold text-[#1D4B37] underline-offset-4 hover:underline">
                support@blogpilot.ai
              </a>
            </p>
            <p className="mt-2">Legal Operator: BlogPilot AI</p>
            <p className="mt-2">Registered Address: [Registered Business Address]</p>
          </>
        ),
      }}
      footerNote="Please complete these details and verify all data practices against the deployed Service before publishing this Privacy Policy."
    />
  );
}
