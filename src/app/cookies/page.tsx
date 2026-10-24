import type { Metadata } from 'next';
import { absoluteUrl } from '@/lib/site';
import { LegalDoc, type LegalSection } from '@/components/legal/legal-doc';

export const metadata: Metadata = {
  title: 'Cookie Policy',
  description: 'How BlogPilot AI uses cookies and similar browser storage',
  alternates: { canonical: absoluteUrl('/cookies') },
};

const sections: LegalSection[] = [
  {
    title: '1. What Are Cookies?',
    body: 'Cookies are small text files that a website may store in your browser or device. They can help a website remember information about a visit, maintain a session, or recognise certain settings.\n\nWe may also use similar technologies, including local storage, pixels, scripts, and other identifiers, for purposes comparable to those described in this policy',
  },
  {
    title: '2. Types of Cookies and Similar Technologies',
    subs: [
      {
        title: '2.1 Strictly Necessary Technologies',
        body: 'These technologies support essential functions, such as account authentication, session security, fraud prevention, and the operation of features you request.\n\nWhere permitted by applicable law, strictly necessary technologies may operate without separate consent because they are required to provide the requested service or maintain website security',
      },
      {
        title: '2.2 Preference Technologies',
        body: 'These technologies may remember choices such as language, display settings, or other preferences so that your experience remains consistent between visits.\n\nWhere required by law, non-essential preference technologies will only be used after the required consent has been obtained',
      },
      {
        title: '2.3 Analytics and Performance Technologies',
        body: 'If analytics services are enabled, we may use technologies that help us understand website performance, identify errors, measure feature usage, and improve the reliability of BlogPilot.\n\nDepending on the service, the information involved may include page views, technical events, device information, and interaction data',
      },
      {
        title: '2.4 Advertising Technologies',
        body: 'If advertising is enabled, BlogPilot or its advertising partners may use cookies or similar technologies to display advertisements, measure advertising performance, limit repeated advertisements, or personalise ads where permitted.\n\nThird-party advertising providers may process information such as IP addresses, browser identifiers, or information about interactions with advertisements, subject to their practices and applicable law.\n\nThe identity of the advertising providers and the technologies they use must be reflected accurately in our Privacy Policy and consent arrangements',
      },
    ],
  },
  {
    title: '3. First-Party and Third-Party Technologies',
    body: 'First-party technologies are associated with the website you visit. Third-party technologies may be provided by an external service, such as an analytics or advertising provider.\n\nThird-party providers operate under their own applicable policies and may change their technologies over time. We will identify relevant providers in our disclosures where required',
  },
  {
    title: '4. Your Choices and Consent',
    body: 'Where required by applicable law, we will request consent before using non-essential cookies or similar technologies.\n\nWhere a cookie-preference interface is provided, you may be able to accept, reject, or customise optional categories and change your choices later.\n\nA link labelled Cookie Settings should be available where appropriate to reopen the preference interface. This control must be connected to the actual consent-management system before publication if the website uses optional technologies requiring consent.\n\nYou can also manage or delete cookies through your browser settings. Blocking certain cookies may affect account access, saved preferences, or other features.\n\nWithdrawing consent does not affect the lawfulness of processing carried out before withdrawal',
  },
  {
    title: '5. Advertising Preferences',
    body: 'If BlogPilot uses Google advertising products, you may review Google’s explanation of how it uses data on partner sites and apps and manage available advertising preferences through Google Ads Settings.\n\nOther advertising partners may provide separate privacy notices and opt-out mechanisms.\n\nThese resources are relevant only to the services that BlogPilot actually uses. Their inclusion does not imply that any particular advertising provider is currently active',
  },
  {
    title: '6. How Long Do Cookies Remain?',
    body: 'Some cookies are session-based and expire when the browsing session ends. Others are persistent and remain until they expire or are deleted.\n\nThe lifetime of a cookie or similar technology depends on its purpose, configuration, and provider.\n\nWe will maintain an accurate record of the relevant technologies used by the website, including their purposes and retention periods, where required',
  },
  {
    title: '7. Changes to This Policy',
    body: 'We may update this Cookie Policy to reflect changes to the website, third-party services, or applicable legal requirements.\n\nThe latest revision date will appear at the top of this page',
  },
];

export default function CookiesPage() {
  return (
    <LegalDoc
      currentPath="/cookies"
      breadcrumb="Cookies"
      kicker="Legal"
      title="Cookie Policy"
      lede="This Cookie Policy explains how BlogPilot may use cookies and similar technologies when you visit our website or use our tools and services"
      updated="Last Updated: October 12, 2026"
      jsonLdName="Cookie Policy"
      description="BlogPilot cookie policy"
      intro={
        <>
          <p>This Cookie Policy explains how BlogPilot may use cookies and similar technologies when you visit our website or use our tools and services</p>
          <p>BlogPilot (“we,” “us,” or “our”) provides SEO, content optimisation, technical website analysis, and AI-search readiness tools. This policy should be read alongside our Privacy Policy and Terms of Use</p>
          <p>The technologies described below depend on the features and services enabled on our website. This policy does not mean that every category of technology is currently in use</p>
        </>
      }
      sections={sections}
      contactCard={{
        title: '8. Contact Us',
        body: (
          <>
            <p>For questions about cookies, tracking technologies, or privacy choices, contact:</p>
            <p className="mt-2">
              Privacy Email:{' '}
              <a href="mailto:support@blogpilot.ai" className="font-semibold text-[#1D4B37] underline-offset-4 hover:underline">
                support@blogpilot.ai
              </a>
            </p>
          </>
        ),
      }}
      footerNote="Please verify the actual cookie and local-storage inventory, advertising integrations, consent requirements, and functioning Cookie Settings control before publishing this policy."
    />
  );
}
