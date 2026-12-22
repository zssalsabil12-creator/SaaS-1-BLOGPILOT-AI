import Link from 'next/link';

const LINKS = [
  ['/privacy', 'Privacy'],
  ['/terms', 'Terms'],
  ['/cookies', 'Cookies'],\n  ['/refund-policy', 'Refunds'],
] as const;

/**
 * LegalNav — the three public documents, as a row of index tabs. Square,
 * hairline-ruled, and quiet: it is furniture, not a feature.
 */
export function LegalNav({ currentPath }: { currentPath: string }) {
  return (
    <nav aria-label="Legal pages" className="mt-6 inline-block border border-[#D6D0C0] bg-[#FFFEFA]">
      <div className="flex flex-wrap">
        {LINKS.map(([href, label], index) => {
          const active = currentPath === href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={[
                'px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.16em] transition-colors',
                index > 0 ? 'border-l border-[#D6D0C0]' : '',
                active
                  ? 'bg-[#14171A] text-[#FFFEFA]'
                  : 'text-[#6A685D] hover:bg-[#F2EEE4] hover:text-[#14171A]',
              ].join(' ')}
            >
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
