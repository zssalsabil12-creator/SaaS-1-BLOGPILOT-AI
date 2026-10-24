import { Suspense } from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Dashboard from '@/components/dashboard/dashboard';
import { isDashboardTab } from '@/lib/deep-links';

export const metadata: Metadata = {
  title: 'Workspace',
  description: 'BlogPilot AI workspace — command center, autopilot, SEO and revenue tools',
  robots: { index: false, follow: false },
};

/**
 * Authenticated workspace entry. The optional catch-all serves both
 * /dashboard and readable tab paths (/dashboard/opportunities, /dashboard/
 * keywords, …). Legacy ?tab= deep links keep working — the client syncs
 * from either form (see lib/deep-links.ts). Unknown segments 404, matching
 * the previous single-route behavior.
 */
export default async function DashboardPage({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}) {
  const { slug } = await params;
  if (slug && !(slug.length === 1 && isDashboardTab(slug[0]))) {
    notFound();
  }
  return (
    <Suspense>
      <Dashboard />
    </Suspense>
  );
}
