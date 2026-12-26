import type { Metadata } from 'next';
import { absoluteUrl } from '@/lib/site';
import { LegalDoc, type LegalSection } from '@/components/legal/legal-doc';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'How BlogPilot collects and uses account, workspace, and website information',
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
        body: 'Depending on the feature, BlogPilot stores reports, audit findings, scores, recommendations, generated drafts, connected-site settings, and related workspace history in your account. Pseudonymous public-tool usage events are stored separately from account records.\n\nWorkspace records remain available while your account is active unless a feature states otherwise. Account deletion and retention periods are explained below.',
      },
      {
        title: '1.4 Technical and Security Information',
        body: 'When you visit or use the Service, our systems and service providers may process technical information such as:\n\nIP address.\nBrowser type and version.\nDevice and operating-system information.\nDates, times, and requested pages or features.\nReferring URLs and general interaction events.\nError reports, diagnostic information, and security logs.\n\nWe use this information where necessary to deliver the Service, diagnose technical problems, understand performance, prevent abuse, and protect the security and integrity of our systems',
      },
      {
        title: '1.5 Payment and Subscription Information',
        body: 'New paid subscriptions are purchased through Polar-hosted checkout. Polar acts as the Merchant of Record and processes checkout and payment details. BlogPilot receives the transaction and subscription information needed to provide account access and manage the plan, such as customer and subscription identifiers, plan, status, billing-period dates, order references, and webhook events. BlogPilot does not receive or store full payment-card numbers. Any older Paddle transaction, if applicable, remains subject to Paddle’s own privacy and retention practices.',
      },
      {
        title: '1.6 Cookies and Similar Technologies',
        body: 'BlogPilot uses an essential authentication cookie and first-party browser storage for display preferences, tool handoff, and the saved analytics choice. Optional first-party usage analytics operate only after you choose to allow analytics in Cookie Settings. BlogPilot does not currently use third-party advertising pixels or targeted-advertising cookies. The Cookie Policy lists the storage items and explains how to change your analytics choice.',
      },
    ],
  },
  {
    title: '2. How We Use Information',
    body: 'Subject to applicable law, we may use information for the following purposes:\n\nProviding the Service. To operate tools, process submitted URLs and content, generate reports, maintain account features, and deliver requested functionality.\n\nManaging accounts. To authenticate users, maintain account settings, provide account support, and communicate important service information.\n\nImproving reliability. To troubleshoot errors, monitor performance, understand how features are used, and improve the usability and reliability of the Service.\n\nProtecting security. To detect suspicious activity, prevent abuse, enforce usage limits, protect accounts, investigate incidents, and maintain system integrity.\n\nProcessing transactions. Where paid features are offered, to manage purchases, subscription status, billing records, cancellations, and related support.\n\nCommunicating with you. To respond to questions, handle requests, provide service-related notices, and send other communications where permitted.\n\nAnalytics and advertising. Where these services are enabled, to measure site performance, understand usage, deliver advertising, or measure advertising effectiveness, subject to applicable consent and other legal requirements.\n\nLegal compliance. To comply with applicable laws, respond to lawful requests, establish or defend legal claims, and enforce our agreements.\n\nWe will not introduce a materially different use of personal information where additional notice or consent is required without taking the steps required by applicable law',
  },
  {
    title: '3. AI-Assisted Features and External Service Providers',
    body: 'BlogPilot uses external service providers to operate the website and deliver selected features. When you request AI-assisted writing or analysis, the prompts, keywords, URLs, and relevant page content needed for that request are sent to the AI service configured for the feature. When you connect a supported Google service, such as Google Search Console, relevant authorisation and requested performance data are processed to provide the connection. When you connect a publishing service such as WordPress, the information and credentials needed to publish or manage content are processed for that action.\n\nHosting and database providers process information needed to run the Service and store account and workspace records. Polar processes checkout, payment, subscription, and buyer-support information for new paid orders. Paddle may continue to process information relating to historical transactions or subscriptions created before the payment-provider migration.\n\nEach provider processes information under its own privacy notice and applicable service terms. You should review those notices before connecting an external service or using a feature that sends information to that provider.',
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
        body: 'If you allow optional analytics in Cookie Settings, BlogPilot records first-party events about public free-tool usage. These events contain the tool identifier, event type, and a random browser reference; they do not contain the text or URLs you submit to a tool. BlogPilot does not currently share information for targeted advertising.',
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
        body: 'BlogPilot does not sell personal information or share it for cross-context behavioural advertising in the current Service. Optional first-party product analytics are used internally to understand usage of the public free tools and operate only after you allow them through Cookie Settings.',
      },
    ],
  },
  {
    title: '5. Cookies, Analytics, and Advertising',
    body: 'BlogPilot uses an essential authentication cookie to keep signed-in sessions working. The site also uses first-party browser storage for display preferences, a short tool handoff, and your saved cookie choice. Optional first-party analytics are disabled unless you select “Allow analytics” in Cookie Settings. You can change or withdraw that choice at any time using the Cookie Settings control in the website footer.\n\nBlogPilot does not currently use third-party advertising pixels or targeted-advertising cookies. When you leave BlogPilot for Polar-hosted checkout, Polar may use its own technologies under its privacy and cookie policies.\n\nFor the storage inventory and details, please review our Cookie Policy.',
  },
  {
    title: '6. Legal Bases for Processing',
    body: 'Where data-protection laws such as the GDPR apply, the legal basis depends on the processing activity. We process account information and workspace content as necessary to provide the Service you request and perform our agreement with you. We process limited technical and security information for legitimate interests such as protecting accounts, preventing abuse, and maintaining the Service. We process information where necessary to meet legal and accounting obligations.\n\nOptional public-tool analytics are based on your choice in Cookie Settings. You can withdraw that choice at any time; doing so does not affect processing carried out before withdrawal.',
  },
  {
    title: '7. Data Retention',
    body: 'We keep account and workspace information while your account is active and for as long as it is reasonably needed for the purposes described in this Policy. You can delete your account from the Settings area of your workspace. Account deletion removes account-linked records from BlogPilot, subject to records that must or may be retained for legal, security, billing, or dispute-resolution reasons.\n\nPublic-tool usage events collected after you allow analytics are retained for up to 90 days. Google Search Console performance snapshots are retained for up to 120 days per connected site. Certain payment-processing and webhook records may remain where needed for accounting, security, or duplicate-event prevention. Polar may retain transaction records under its own legal and contractual obligations; Paddle may retain records relating to older transactions created before the provider migration.',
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
    body: 'Depending on your location and the laws that apply, you may have rights to request access to, correction of, deletion of, restriction of, or objection to certain processing of your personal information, to receive a portable copy where applicable, to withdraw consent, and to complain to a data-protection authority. These rights are subject to legal conditions and exceptions.\n\nTo exercise a privacy right, email support@blogpilot.ai from the address associated with your account. We may ask you to verify account ownership before responding. You can withdraw optional analytics consent at any time through the Cookie Settings control in the website footer.',
  },
  {
    title: '11. Account Deletion',
    body: 'You can delete your account from Settings in your BlogPilot workspace. The deletion process removes account-linked information and workspace records from BlogPilot, subject to records that must or may be retained for legal, accounting, security, or dispute-resolution purposes. Some pseudonymous public-tool event records and payment-webhook records are not linked to your account and may remain for the retention periods described above.\n\nDeleting your BlogPilot account does not cancel a recurring Polar subscription. Cancel the subscription separately through Billing & Subscription and the Polar customer portal before deleting the account. Any older Paddle subscription, if applicable, must be managed using the instructions on its original Paddle receipt.',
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
      updated="Last Updated: December 26, 2026"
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
            <p className="mt-2">Service brand: BlogPilot AI</p>
            
          </>
        ),
      }}

    />
  );
}
