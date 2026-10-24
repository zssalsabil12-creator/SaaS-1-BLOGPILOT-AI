import type { ReactNode } from 'react';
import Link from 'next/link';

/**
 * PageMasthead — the opening of every public page.
 *
 * One dateline, one title, one lede, one rule. The public site is a series
 * of printed sheets; a page that opens with anything else reads as a
 * template. The title may be set in the grotesk (structural) or the serif
 * (editorial) voice.
 */
export function PageMasthead({
  section,
  dateline,
  title,
  lede,
  actions,
  serif = false,
}: {
  /** The right-hand dateline item — usually the section number or a status */
  section?: string;
  /** The left-hand dateline item — usually the site or product name */
  dateline?: string;
  title: ReactNode;
  lede?: ReactNode;
  actions?: ReactNode;
  /** Set the title in the editorial serif instead of the structural grotesk */
  serif?: boolean;
}) {
  return (
    <header className="masthead">
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8 lg:px-10">
        {(dateline || section) && (
          <div className="masthead__dateline">
            <span>{dateline ?? 'BlogPilot AI'}</span>
            {section ? <span>{section}</span> : null}
          </div>
        )}
        <h1 className={`masthead__title${serif ? ' masthead__title--serif' : ''}`}>{title}</h1>
        {lede ? <p className="masthead__lede">{lede}</p> : null}
        {actions ? <div className="masthead__actions">{actions}</div> : null}
        <div className="masthead__rule" />
      </div>
    </header>
  );
}

/**
 * MastheadActions — the standard pair of actions under a masthead: one
 * solid, one hairline. One primary action per view.
 */
export function MastheadActions({
  primary,
  secondary,
}: {
  primary: { href: string; label: string; external?: boolean };
  secondary?: { href: string; label: string };
}) {
  return (
    <>
      <Link href={primary.href} className="site-action">
        {primary.label}
      </Link>
      {secondary ? (
        <Link href={secondary.href} className="site-action site-action--ghost">
          {secondary.label}
        </Link>
      ) : null}
    </>
  );
}
