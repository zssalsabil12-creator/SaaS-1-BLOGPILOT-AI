import type { Metadata } from 'next';
import { ToolSeo } from '@/components/free-tools/tool-seo';
import { toolPageMetadata } from '@/lib/free-tools/tool-page';

export const metadata: Metadata = toolPageMetadata('affiliate-link-checker');

export default function AffiliateLinkCheckerLayout({ children }: { children: React.ReactNode }) {
  return <ToolSeo slug="affiliate-link-checker">{children}</ToolSeo>;
}
