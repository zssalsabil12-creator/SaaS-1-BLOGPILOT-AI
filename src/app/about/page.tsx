import type { Metadata } from 'next';
import Link from 'next/link';
import { absoluteUrl } from '@/lib/site';
import { LegalDoc, type LegalSection } from '@/components/legal/legal-doc';

export const metadata: Metadata = {
  title: 'About — Find the Signal. Build the Page. Sustain the Growth',
  description:
    'BlogPilot is a website optimisation platform that connects SEO research, content improvement, technical analysis, and AI-search readiness in one workflow',
  alternates: { canonical: absoluteUrl('/about') },
  openGraph: {
    title: 'About BlogPilot — Find the Signal. Build the Page. Sustain the Growth',
    description:
      'BlogPilot connects SEO research, content improvement, technical analysis, and AI-search readiness in one workflow for publishers and marketing teams',
    url: absoluteUrl('/about'),
    type: 'website',
    siteName: 'BlogPilot AI',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'About BlogPilot — Find the Signal. Build the Page. Sustain the Growth',
    description:
      'BlogPilot connects SEO research, content improvement, technical analysis, and AI-search readiness in one workflow for publishers and marketing teams',
  },
};

const sections: LegalSection[] = [
  {
    title: 'Our Mission',
    body: 'Our mission is to make website optimisation more understandable, organised, and actionable for website owners, publishers, marketers, and independent creators.\n\nWe aim to help users move from identifying a problem to understanding its significance and deciding what to improve next',
  },
  {
    title: 'What BlogPilot Focuses On',
    subs: [
      {
        title: 'Search Engine Optimisation',
        body: 'Discover opportunities to improve how website pages are structured, described, and prepared for search engines',
      },
      {
        title: 'Content Optimisation',
        body: 'Review page content, organisation, metadata, and related signals to identify practical opportunities for improvement',
      },
      {
        title: 'Technical Website Analysis',
        body: 'Identify potential technical issues that may deserve attention, helping users organise audits and prioritise follow-up work',
      },
      {
        title: 'AI Search and GEO Readiness',
        body: 'Explore aspects of content structure, entity consistency, evidence, and machine-readable information that may help make a website’s content easier to interpret.\n\nGEO, or Generative Engine Optimisation, is an evolving area. No tool can guarantee that a page will be mentioned or cited by an AI-powered search or answer system',
      },
      {
        title: 'Monitoring and Continuous Improvement',
        body: 'Where monitoring features are available, BlogPilot aims to help users review changes, identify emerging issues, and maintain a more consistent optimisation workflow.\n\nThe tools and features available may change as the platform develops',
      },
    ],
  },
  {
    title: 'Our Approach',
    list: [
      'Clarity over complexity. We aim to present findings in a way that helps users understand what a result means and what might deserve attention.',
      'Useful content first. Search visibility should support the needs of real readers. Optimisation should not replace accuracy, originality, usefulness, or editorial judgement.',
      'Evidence-informed decisions. Scores and recommendations are starting points for investigation, not substitutes for checking facts or testing important changes.',
      'Responsible use of AI. AI-assisted workflows can help organise and explore ideas, but their outputs require appropriate review and verification.',
      'Continuous learning. Search engines, websites, and AI-powered discovery tools evolve. Website optimisation therefore requires observation, evaluation, and adaptation rather than reliance on a single permanent formula.',
    ],
  },
  {
    title: 'Who Is BlogPilot For?',
    body: 'BlogPilot is intended for people who want a more structured approach to website optimisation, including:',
    list: [
      'Website owners and independent publishers.',
      'Bloggers and content creators.',
      'SEO professionals and digital marketers.',
      'Small businesses and content teams.',
      'People exploring AI-search visibility and GEO practices.',
    ],
  },
  {
    title: 'Independent and Platform-Neutral',
    body: 'BlogPilot is an independent platform. Unless explicitly stated otherwise, it is not affiliated with or endorsed by Google, Bing, ChatGPT, or other search and AI service providers.\n\nWe cannot control their ranking, indexing, citation, or display decisions, and we do not guarantee specific SEO or GEO outcomes',
  },
];

export default function AboutPage() {
  return (
    <LegalDoc
      currentPath="/about"
      breadcrumb="About"
      kicker="Company"
      title="About BlogPilot"
      lede="Find the signal. Build the page. Sustain the growth"
      updated="Last updated: October 12, 2026"
      jsonLdName="About BlogPilot"
      description="About BlogPilot AI"
      intro={
        <>
          <p>BlogPilot is a website optimisation platform designed to bring SEO research, content improvement, technical analysis, and AI-search readiness into a more connected workflow</p>
          <p>We believe that improving a website should be more than running isolated checks or chasing individual scores. It should involve understanding what people are searching for, creating useful content, maintaining a technically sound website, and reviewing how that website may be discovered across evolving search experiences</p>
          <p>The suitability of a particular feature depends on its capabilities and the user’s needs</p>
        </>
      }
      sections={sections}
      contactCard={{
        title: 'Get Started',
        body: (
          <>
            <p>Explore the available BlogPilot tools to review your website, identify potential areas for improvement, and build a more informed optimisation workflow</p>
            <p className="mt-2">
              Explore Free Tools:{' '}
              <Link href="/free-tools" className="font-semibold text-[#1D4B37] underline-offset-4 hover:underline">
                /free-tools
              </Link>
            </p>
            <p className="mt-2">
              View Pricing:{' '}
              <Link href="/pricing" className="font-semibold text-[#1D4B37] underline-offset-4 hover:underline">
                /pricing
              </Link>
            </p>
            <p className="mt-2">
              Contact Support:{' '}
              <Link href="/contact" className="font-semibold text-[#1D4B37] underline-offset-4 hover:underline">
                /contact
              </Link>
            </p>
          </>
        ),
      }}
    />
  );
}
