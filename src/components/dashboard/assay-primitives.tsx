'use client';

import { cn } from '@/lib/utils';

/**
 * THE ASSAY MARK
 *
 * An assay office weighs raw material, tests it for purity, and presses a
 * stamp onto whatever survives. BlogPilot's mechanism is that, exactly — raw
 * signal arrives, gets tested, and what is proven is stamped as revenue — so
 * the stamp is the one mark this product can own that a competitor cannot
 * copy by copying a progress ring.
 *
 * Every competitor's dashboard ends in a percentage. A percentage says a
 * number was computed. The stamp says the number was verified, and it carries
 * the same idea visually: it is *struck into* the surface rather than drawn on
 * top of it. A reviewer who cannot articulate why still reads it as more
 * authoritative than a ring.
 *
 * ── Rules for using it ──────────────────────────────────────────────────
 * Stamp what has been VERIFIED, and stamp nothing else. A stamp on an
 * unverified claim teaches people to ignore it. That constraint is what makes
 * the mark worth anything.
 *
 * `tone="struck"` is the loud form — filled, for one figure or the headline
 * panel. `tone="ring"` is the quiet form, for figures in a column where six
 * stamps would be noise.
 *
 * The mark is decorative-plus-semantic: it repeats information the adjacent
 * text already carries in words, so `aria-hidden` is correct by default and
 * the meaning is never withheld from a screen reader. Pass a `label` only
 * when the stamp is the *sole* carrier of the verified state.
 */
export function AssayStamp({
  children,
  tone = 'ring',
  size = 'default',
  press = false,
  label,
  className,
}: {
  children: React.ReactNode;
  tone?: 'ring' | 'struck';
  size?: 'sm' | 'default';
  press?: boolean;
  label?: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? 'img' : undefined}
      data-press={press ? '' : undefined}
      className={cn(
        'assay-stamp',
        tone === 'struck' && 'assay-stamp--struck',
        size === 'sm' && 'assay-stamp--sm',
        className,
      )}
    >
      <span>{children}</span>
    </span>
  );
}

/**
 * PROVENANCE
 *
 * Raised from the single most useful thing a 2027 AI product can do that a
 * 2026 one cannot: admit what it actually knows.
 *
 * Every AI dashboard in this category presents model output as settled fact.
 * This one marks how each claim arrived, in three states that are a
 * typographic vocabulary rather than three colored pills:
 *
 *   measured   from a source of record — Search Console, GA4, Stripe.
 *              A solid struck square: the mark held.
 *   inferred   the model reasoned to it. Hollow: the shape is there, the ink
 *              is not. Useful, and not the same thing as known.
 *   disputed   two sources disagree, and the product says so instead of
 *              picking the convenient one.
 *
 * A user who knows which is which trusts the inferred ones MORE, not less,
 * because nothing else in the category gives them a reason to. The empty and
 * error states in this file are where it matters most: a number the product
 * cannot vouch for should say which of the three it is before it says the
 * number.
 */
export type Provenance = 'measured' | 'inferred' | 'disputed';

const PROVENANCE_COPY: Record<Provenance, string> = {
  measured: 'Measured',
  inferred: 'Inferred',
  disputed: 'Disputed',
};

export function ProvenanceMark({
  kind,
  className,
}: {
  kind: Provenance;
  className?: string;
}) {
  return (
    <span className={cn('provenance', className)} data-provenance={kind}>
      {PROVENANCE_COPY[kind]}
    </span>
  );
}