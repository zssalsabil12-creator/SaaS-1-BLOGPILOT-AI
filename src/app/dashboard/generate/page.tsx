import { redirect } from 'next/navigation';

interface DashboardGenerateRedirectProps {
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}

/**
 * Legacy focused route (/dashboard/generate). The article builder now lives
 * inside the authenticated app shell as the generate-article tab, so this
 * route redirects while preserving inbound deep-link params (opportunity,
 * seed) used by free-tool handoffs.
 */
export default async function DashboardGenerateRedirect({
  searchParams,
}: DashboardGenerateRedirectProps) {
  const params = (await searchParams) ?? {};
  const q = new URLSearchParams();
  for (const key of ['opportunity', 'seed'] as const) {
    const v = params[key];
    if (typeof v === 'string' && v.length > 0) q.set(key, v);
  }
  const qs = q.toString();
  redirect(`/dashboard/generate-article${qs ? `?${qs}` : ''}`);
}
