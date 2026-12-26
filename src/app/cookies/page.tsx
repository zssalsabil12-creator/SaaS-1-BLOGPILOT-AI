import type { Metadata } from 'next';
import { absoluteUrl } from '@/lib/site';
import { LegalDoc, type LegalSection } from '@/components/legal/legal-doc';
import { CookieSettingsTrigger } from '@/components/cookie-settings-trigger';

export const metadata: Metadata = {
  title: 'Cookie Policy',
  description: 'Learn how BlogPilot uses cookies and similar browser storage, what each category does, and how to manage your consent preferences.',
  alternates: { canonical: absoluteUrl('/cookies') },
};

const sections: LegalSection[] = [
  {
    title: '1. What Are Cookies?',
    body: 'Cookies are small files stored by a website in your browser. BlogPilot also uses first-party browser storage (local storage) for session-related preferences, a short tool handoff, the saved analytics choice, and optional usage measurement. The items used by the current application are described below.',
  },
  {
    title: '2. Types of Cookies and Similar Technologies',
    subs: [
      {
        title: '2.1 Strictly Necessary Technologies',
        body: 'The auth_session cookie keeps your BlogPilot account signed in. It is an HttpOnly cookie, uses SameSite=Lax, is marked Secure in production, and is set for up to 30 days. It is required for authenticated account features. Blocking or deleting it will sign you out or prevent account features from working.',
      },
      {
        title: '2.2 Preference Technologies',
        body: 'BlogPilot uses local storage for the current display setting (theme), a short tool handoff value (bp_tool_seed) that carries a selected free-tool name and brief summary into the workspace after signup, and your saved Cookie Settings choice (bp_cookie_consent). These values support preferences, the feature you requested, or remembering your analytics choice. You can clear them through your browser’s site-data controls; doing so may reset the relevant preference or handoff.',
      },
      {
        title: '2.3 Analytics and Performance Technologies',
        body: 'Optional first-party analytics are off until you choose “Allow analytics” in Cookie Settings. After you allow analytics, BlogPilot stores a random browser reference (bp_ref) in local storage and records public free-tool events. Each event contains the tool identifier, event type, and random reference; it does not include the text or URLs entered into a tool. These event records are retained for up to 90 days. If you reject analytics or later withdraw permission, new analytics events are not recorded.',
      },
      {
        title: '2.4 Advertising Technologies',
        body: 'BlogPilot does not currently use third-party advertising pixels, targeted-advertising cookies, or retargeting technologies. When you leave BlogPilot for Polar-hosted checkout, Polar may use its own cookies or similar technologies under its own privacy and cookie policies.',
      },
    ],
  },
  {
    title: '3. First-Party and Third-Party Technologies',
    body: 'The storage items listed in this policy are first-party BlogPilot technologies. BlogPilot’s optional public-tool analytics are recorded by BlogPilot and are not provided to an advertising network. Polar-hosted checkout is operated on Polar’s platform; any cookies or storage used on Polar’s pages are controlled by Polar and described in Polar’s own policies.',
  },
  {
    title: '4. Your Choices and Consent',
    body: 'The Cookie Settings banner lets you allow or reject optional analytics. Analytics remain off unless you choose “Allow analytics”. You can reopen Cookie Settings from the website footer at any time and change or withdraw your choice. The saved choice is stored in your browser as bp_cookie_consent.\n\nYou can also clear cookies and local storage through your browser’s site-data controls. Blocking the auth_session cookie or clearing necessary feature storage may sign you out or affect the tool handoff. Withdrawing analytics permission stops new optional analytics events; it does not affect processing that took place before withdrawal.',
  },
  {
    title: '5. Advertising Preferences',
    body: 'BlogPilot does not currently use third-party advertising cookies or advertising pixels. No advertising preference category is active in Cookie Settings.',
  },
  {
    title: '6. How Long Do Cookies Remain?',
    body: 'The auth_session cookie is set for up to 30 days. Local-storage items remain in your browser until the application changes or removes them, or you clear your site data. Public-tool analytics events are retained for up to 90 days. Polar controls the retention periods for information stored on its own checkout pages.',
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
      updated="Last Updated: December 26, 2026"
      jsonLdName="Cookie Policy"
      description="BlogPilot cookie policy"
      intro={
        <>
          <p>This Cookie Policy explains how BlogPilot may use cookies and similar technologies when you visit our website or use our tools and services</p>
          <p>BlogPilot (“we,” “us,” or “our”) provides SEO, content optimisation, technical website analysis, and AI-search readiness tools. This policy should be read alongside our Privacy Policy and Terms of Service</p>
          <p>This policy describes the first-party browser storage used by the current BlogPilot website and identifies Polar as the checkout provider for new paid orders. Polar may apply its own policies on hosted checkout pages.</p>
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
            <div className="mt-4">
              <CookieSettingsTrigger className="text-sm font-semibold text-[#1D4B37] underline underline-offset-4 hover:text-[#143826]" />
            </div>
          </>
        ),
      }}

    />
  );
}
