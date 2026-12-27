import type { Metadata } from 'next';
import { ToolSeo } from '@/components/free-tools/tool-seo';
import { toolPageMetadata } from '@/lib/free-tools/tool-page';

export const metadata: Metadata = toolPageMetadata('affiliate-commission-calculator');

export default function Layout({ children }: { children: React.ReactNode }) {
  return <ToolSeo slug="affiliate-commission-calculator">{children}</ToolSeo>;
}
