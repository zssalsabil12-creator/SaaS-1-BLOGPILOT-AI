import type { Metadata } from 'next';
import { ToolSeo } from '@/components/free-tools/tool-seo';
import { toolPageMetadata } from '@/lib/free-tools/tool-page';

export const metadata: Metadata = toolPageMetadata('geo-audit');

export default function Layout({ children }: { children: React.ReactNode }) {
  return <ToolSeo slug="geo-audit">{children}</ToolSeo>;
}
