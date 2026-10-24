# Design System — BlogPilot AI

> **PRODUCT.md** defines WHAT BlogPilot is.
> **DESIGN.md** defines HOW BlogPilot should feel.
>
> **CURRENT DIRECTION (2026-09): §22 THE GROWTH LEDGER.** Sections 1–21
> document the *superseded* "Editorial Intelligence" world (slate + teal +
> Fraunces mastheads + card grids). They are kept as **anti-reference** —
> do not inherit from them. All new work follows §22.

---

## 1. Design Philosophy — Editorial Intelligence (2026 redesign)

BlogPilot is an **AI SEO & Revenue Growth Command Center**. The design must communicate intelligence, precision, and profitable action — not generic SaaS aesthetics.

**Core feeling:** A command desk for growth: calm paper surfaces, sharp typography, one decisive action per view. The product should look intentional with ALL decorative effects removed.

**Design principles:**
1. **Intelligence-first** — Every surface should communicate what the AI discovered, decided, or recommends
2. **Revenue-connected** — SEO and monetization are visually linked outcomes, not separate features
3. **Editorial authority** — Typographic hierarchy and whitespace create trust, not decoration
4. **No generic AI aesthetics** — No purple gradients, no glassmorphism, no glow, no aurora blobs, no shimmer, no shine sweeps in product surfaces. Contrast, type, composition, and whitespace are the tools.
5. **One decisive action** — Each view has a single solid primary action; everything else is outline or ghost
6. **Progressive complexity** — Simple entry points that reveal depth on demand
7. **Real state only** — Never fake progress, never decorative charts; every indicator maps to application state

---

## 2. Color Strategy

### Brand Identity: Deep Slate + Living Teal

The color system is built on a **teal-dominant** palette with gold as a secondary accent. Legacy rainbow colors (blue, sky, violet, purple, fuchsia) are all remapped to teal for visual unity.

### Light Mode
| Token | Value | Usage |
|-------|-------|-------|
| `--background` | `248 250 252` | Warm white base |
| `--foreground` | `15 23 42` | Deep slate text |
| `--card` | `255 255 255` | Pure white cards |
| `--brand` | `15 118 110` | Primary teal |
| `--brand-strong` | `17 94 89` | Emphasized teal |
| `--brand-2` | `6 182 212` | Cyan accent |
| `--brand-3` | `180 148 71` | Gold accent |
| `--border` | `203 213 225` | Soft slate border |
| `--muted-foreground` | `71 85 105` | Secondary text |

### Dark Mode
| Token | Value | Usage |
|-------|-------|-------|
| `--background` | `8 13 26` | Deep ink blue-black |
| `--foreground` | `226 232 240` | Cool light text |
| `--card` | `14 24 42` | Elevated dark surface |
| `--brand` | `64 185 172` | Brighter teal for dark |
| `--brand-strong` | `94 205 193` | Vivid teal |
| `--brand-2` | `34 211 238` | Cyan accent |
| `--brand-3` | `202 178 110` | Gold accent |
| `--border` | `46 70 104` | Subtle dark border |
| `--muted-foreground` | `166 180 199` | Muted light text |

### Color Rules
- **Teal** = brand identity, primary actions, active states, success indicators
- **Gold** = secondary highlights, premium features, monetary value
- **Slate** = neutral surfaces, text, borders
- **Red** = errors, critical alerts, destructive actions
- **Amber** = warnings, caution states
- **Green** = healthy status, positive trends

### Gradient System — RETIRED in product surfaces
`--gradient-brand` remains defined as a token but MUST NOT be used in dashboard UI. `.btn-brand` is solid deep-teal, `.text-gradient-soft` renders solid brand ink, `.metric-icon` / `.icon-tile.on-brand` are solid tiles. Rationale: gradients + glow read as generic AI SaaS; solid ink reads as confident and premium, and holds contrast in both themes. (Marketing landing keeps its own treatment.)

---

## 3. Typography

### Font Stack
```css
--font-sans: "Inter", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif
--font-display: "Fraunces", "Iowan Old Style", Georgia, "Times New Roman", serif
--font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace
```

### Type Scale
| Element | Size | Weight | Tracking | Usage |
|---------|------|--------|----------|-------|
| Display | `2.75rem` | 600 | `-0.025em` | Landing page heroes |
| H1 | `2rem` | 700 | `-0.025em` | Page titles |
| H2 | `1.5rem` | 700 | `-0.02em` | Section titles |
| H3 | `1.25rem` | 650 | `-0.01em` | Card titles |
| Body | `1rem` | 400 | `0` | Primary text |
| Small | `0.875rem` | 400 | `0` | Secondary text |
| XS | `0.75rem` | 500 | `0.08em` | Labels, metadata |
| Kicker | `0.7rem` | 600 | `0.18em` | Section identifiers |
| Metric | `1.5rem` | 700 | `-0.025em` | Key numbers |

### Typography Rules
- **Kickers** (`.kicker`): Mono, uppercase, wide tracking, teal — always with `.kicker-mark` square
- **Metrics** (`.tnum`): Tabular numerals for data alignment
- **Display** (`.font-display`): Serif for landing page heroes and brand moments
- **Headings**: Tight tracking (`-0.025em`), never italic
- **Body**: 1.5 line-height for readability
- **Labels**: Uppercase, wide tracking, muted color

---

## 4. Spacing

### Base Scale
```
4px  → xs
8px  → sm
12px → md
16px → lg
20px → xl
24px → 2xl
32px → 3xl
40px → 4xl
48px → 5xl
64px → 6xl
```

### Layout Spacing
- **Page padding**: `24px` (mobile) → `32px` (desktop)
- **Card padding**: `20px` (compact) → `24px` (standard) → `32px` (spacious)
- **Section gap**: `24px` (between major sections)
- **Item gap**: `12px` → `16px` (between related items)
- **Stack gap**: `8px` → `12px` (within cards)

---

## 5. Elevation

### Shadow System
```css
--shadow-soft: 0 1px 2px rgb(15 23 42 / 0.05), 0 12px 32px -20px rgb(15 23 42 / 0.18)
--shadow-lift: 0 1px 2px rgb(15 23 42 / 0.06), 0 18px 40px -22px rgb(15 23 42 / 0.24)
--shadow-glow: 0 0 0 1px rgb(15 118 110 / 0.18), 0 8px 32px -8px rgb(15 118 110 / 0.45)
```

### Elevation Levels
1. **Flat** — No shadow (inline elements)
2. **Soft** — `--shadow-soft` (cards at rest)
3. **Lifted** — `--shadow-lift` (cards on hover)
4. **Glowing** — `--shadow-glow` (brand emphasis, active states)

### Glass Surfaces
```css
.glass { background: rgb(var(--card) / 0.72); backdrop-filter: blur(18px) saturate(1.35) }
.glass-strong { background: rgb(var(--card) / 0.86); backdrop-filter: blur(24px) saturate(1.45) }
```
Use for: overlays, hero sections, elevated navigation. Not for standard cards.

---

## 6. Borders & Radii

### Border Radius
```css
--radius: 0.75rem      /* 12px — base */
--radius-sm: 0.5rem    /* 8px — small elements */
--radius-md: 0.625rem  /* 10px — medium elements */
--radius-lg: 0.75rem   /* 12px — standard */
--radius-xl: 1.125rem  /* 18px — large cards, modals */
```

### Radius Rules
- **Buttons**: `0.5rem` (sm) → `0.75rem` (md) → `1rem` (lg)
- **Cards**: `1rem` → `1.25rem` (rounded-2xl)
- **Inputs**: `0.5rem` → `0.75rem`
- **Badges**: `999px` (pill) or `0.5rem` (soft)
- **Avatars/Icons**: `0.65rem` → `0.75rem`
- **Modals/Drawers**: `1rem` → `1.25rem`

### Border Styles
- **Default**: `1px solid rgb(var(--border))`
- **Emphasized**: `1px solid rgb(var(--brand) / 0.3)`
- **Hairline**: `1px solid rgb(var(--border) / 0.6)`
- **Double rule**: `4px double rgb(var(--border))` (editorial sections)

---

## 7. Surfaces

### Surface Hierarchy
1. **Background** — `--background` flat (the aurora mesh wash is vestigial; dashboard heroes no longer use it)
2. **Card** — `.card-premium`: flat `--card`, 1px hairline border, 1px shadow; hover only darkens the border
3. **Masthead** — NOT a card: `PageHeader` with `.masthead-rule` double editorial rule sits directly on background
4. **Signature** — `.nba-panel`: solid ink desk (light) / elevated card (dark); the ONE allowed dramatic surface per Command Center
5. **Verdict** — `.verdict-band`: flat card with gold left border for revenue/monetization callouts
6. **Glass** — `.glass` / `.glass-strong` reserved for overlays and marketing/auth only; never dashboard content

### Surface Types
| Class | Usage | Properties |
|-------|-------|------------|
| `.card-premium` | Standard elevated card | Border, shadow, inner highlight, hover lift |
| `.metric-card` | Dashboard metrics | Gradient top border on hover, icon tile |
| `.opp-card` | Opportunity items | Left priority rail, hover elevation |
| `.glass` | Overlays, headers | Semi-transparent, backdrop blur |
| `.glass-strong` | Hero sections | Stronger blur, more opaque |
| `.featured-tier` | Pricing emphasis | Gradient ring, inverted colors |

### Aurora Backdrop
```css
.app-backdrop {
  background-image:
    radial-gradient(60rem 28rem at 12% -6%, rgb(var(--brand) / 0.09), transparent 60%),
    radial-gradient(52rem 26rem at 88% 4%, rgb(var(--brand-2) / 0.08), transparent 62%),
    radial-gradient(40rem 22rem at 50% 110%, rgb(var(--brand-3) / 0.07), transparent 65%);
}
```
Subtle, fixed, atmospheric. Never distracting.

---

## 8. Buttons

### Button Variants
| Variant | Class | Usage |
|---------|-------|-------|
| Primary | `.btn-brand` | Single primary CTA per view |
| Secondary | `variant="outline"` | Secondary actions |
| Ghost | `variant="ghost"` | Tertiary, navigation |
| Destructive | `variant="destructive"` | Dangerous actions |

### Brand Button (`.btn-brand`)
```css
.btn-brand {
  background: linear-gradient(135deg, var(--brand-strong), var(--brand) 55%, var(--brand-2));
  color: white;
  border: 1px solid rgb(var(--brand-strong) / 0.55);
  box-shadow: var(--shadow-glow), inset 0 1px 0 rgb(255 255 255 / 0.25);
}
```
- **Light mode**: White text on teal gradient
- **Dark mode**: Dark teal text (`#062a27`) on gradient
- **Hover**: `brightness(1.07)` + shine sweep (`.btn-shine`)

### Button Shine (`.btn-shine`)
```css
.btn-shine::before {
  background: linear-gradient(110deg, transparent 35%, rgb(255 255 255 / 0.28) 50%, transparent 65%);
  transform: translateX(-120%);
}
.btn-shine:hover::before { transform: translateX(120%) }
```

### Button Sizes
- **SM**: `h-8`, `text-xs`, `px-3`
- **Default**: `h-9`, `text-sm`, `px-4`
- **LG**: `h-10`, `text-sm`, `px-6`

### Button Rules
- **One** `.btn-brand` per view (the primary action)
- All other actions use outline or ghost
- Icons: `size-3.5` (sm) or `size-4` (default)
- Always include `aria-hidden` on decorative icons

---

## 9. Cards

### Standard Card (`.card-premium`)
```css
.card-premium {
  background: rgb(var(--card));
  border: 1px solid rgb(var(--border));
  box-shadow: 0 1px 2px rgb(15 23 42 / 0.05), 0 10px 30px -22px rgb(15 23 42 / 0.25);
}
.card-premium::after {
  background: linear-gradient(180deg, rgb(255 255 255 / 0.55), transparent 28%);
}
.card-premium:hover {
  border-color: rgb(var(--brand) / 0.38);
  box-shadow: var(--shadow-lift), 0 12px 40px -18px rgb(var(--brand) / 0.35);
}
```

### Card Patterns
| Pattern | Usage | Key Features |
|---------|-------|--------------|
| `metric-card` | Dashboard KPIs | Gradient top border, icon tile, value + label |
| `opp-card` | Opportunities | Left priority rail, action button |
| `SectionCard` | Content sections | Header with icon + title + action |
| `StatCard` | Statistics | Icon tile, value, trend badge |

### Card Rules
- Use `.card-premium` for all elevated surfaces
- Consistent padding: `p-5` (standard) or `p-4` (compact)
- Hover: border glow + shadow lift + subtle translateY
- No nested cards beyond 2 levels

---

## 10. Forms

### Input Styles
- **Default**: `border border-input bg-background`
- **Focus**: `ring-2 ring-ring ring-offset-2`
- **Error**: `border-red-500 focus:ring-red-500`
- **Disabled**: `opacity-50 cursor-not-allowed`

### Select Components
- Use shadcn Select primitives
- Trigger: `h-9 text-sm`
- Content: `rounded-xl border-border`

### Form Rules
- Labels: `text-sm font-medium`
- Errors: `text-xs text-red-500`
- Spacing: `space-y-2` between fields
- Group related fields with `space-y-4`

---

## 11. Data Visualization

### Chart Colors
```css
--chart-1: 15 118 110   /* teal — primary */
--chart-2: 71 85 105    /* slate — secondary */
--chart-3: 180 148 71   /* gold — tertiary */
--chart-4: 100 116 139  /* muted blue */
--chart-5: 110 120 150  /* muted indigo */
```

### Chart Rules
- **One chart per question** — Don't ask users to interpret; tell them what changed and why
- **Annotations** — Highlight the data point that matters
- **Trend lines** — Show direction, not just current value
- **Comparative indicators** — vs. last period, vs. target, vs. competitor
- **Empty charts** — Explain what data is missing and how to get it

### Metric Display
- **Value**: `text-2xl font-bold tnum` (tabular numerals)
- **Label**: `text-xs text-muted-foreground uppercase tracking-wide`
- **Trend**: `Badge` with color coding (green up, red down)
- **Trust signal**: `text-[11px] text-muted-foreground` (e.g., "vs. last 30 days")

---

## 12. Status Indicators

### Status Dot
```css
.status-dot { width: 6px; height: 6px; border-radius: 999px }
.status-dot.healthy { background: #22c55e; box-shadow: 0 0 6px rgb(34 197 94 / 0.5) }
.status-dot.warning { background: #f59e0b; box-shadow: 0 0 6px rgb(245 158 11 / 0.5) }
.status-dot.critical { background: #ef4444; box-shadow: 0 0 6px rgb(239 68 68 / 0.5) }
.status-dot.info { background: rgb(var(--brand)); box-shadow: 0 0 6px rgb(var(--brand) / 0.5) }
```

### Status Badge Patterns
| Status | Dot | Badge Style |
|--------|-----|-------------|
| Healthy | Green | `bg-emerald-500/10 text-emerald-600` |
| Warning | Amber | `bg-amber-500/10 text-amber-600` |
| Critical | Red | `bg-red-500/10 text-red-600` |
| Info | Teal | `bg-brand/10 text-brand` |
| Muted | Gray | `bg-muted text-muted-foreground` |

### Intelligence Loop Status
```css
.intelligence-loop .loop-step.active { background: rgb(var(--brand) / 0.12); color: rgb(var(--brand)) }
.intelligence-loop .loop-step.completed { color: rgb(var(--brand)); opacity: 0.7 }
```

---

## 13. Motion

### Animation Principles
1. **State communication** — Loading, success, error, progress
2. **Relationship** — Entry, exit, transition between states
3. **Emphasis** — Draw attention to what changed
4. **Never decoration** — No animation without purpose. Retired: badge sheen (`shimmer-badge` is a no-op), button shine (`btn-shine` is a no-op), CTA glow pulse (`animate-cta-glow` is static), text shimmer, aurora drift in dashboard (landing/auth keep theirs).

### Standard Durations
```
150ms — micro-interactions (hover, focus)
200ms — state changes (active, selected)
300ms — transitions (page, panel)
500ms — reveals (fade up, slide in)
```

### Easing
```css
cubic-bezier(0.22, 1, 0.36, 1)  /* springy, physical */
ease-out                        /* entries */
ease-in                         /* exits */
```

### Keyframe Library
```css
@keyframes shimmer { 0% { background-position: 200% 0 } 100% { background-position: -200% 0 } }
@keyframes text-shimmer { 0% { background-position: 200% 0 } 100% { background-position: -200% 0 } }
@keyframes drift { 0% { transform: translate(0, 0) scale(1) } 100% { transform: translate(3rem, 1.5rem) scale(1.08) } }
@keyframes pulse-glow { 0%, 100% { opacity: 0.55; transform: scale(1) } 50% { opacity: 0.9; transform: scale(1.04) } }
@keyframes float-y { 0%, 100% { transform: translateY(0) } 50% { transform: translateY(-10px) } }
@keyframes badge-sheen { 0% { background-position: 200% 0; opacity: 0 } 15% { opacity: 1 } 55% { background-position: -200% 0; opacity: 1 } 100% { background-position: -200% 0; opacity: 0 } }
@keyframes cta-pulse { 0%, 100% { box-shadow: 0 0 0 1px rgb(var(--brand) / 0.2), 0 8px 28px -10px rgb(var(--brand) / 0.55) } 50% { box-shadow: 0 0 0 1px rgb(var(--brand-2) / 0.32), 0 12px 44px -10px rgb(var(--brand-2) / 0.65) } }
```

### Motion Rules
- **Always** respect `prefers-reduced-motion: reduce`
- **Never** animate layout properties (width, height, position)
- **Use** `transform` and `opacity` for animations
- **Stagger** list items with `animation-delay` (max 80ms increments)
- **Loading** states use `animate-pulse` (opacity pulse, not movement)

---

## 14. Responsive Behavior

### Breakpoints
```
sm: 640px   — Small tablets, large phones
md: 768px   — Tablets
lg: 1024px  — Small desktops, large tablets
xl: 1280px  — Standard desktops
2xl: 1536px — Large desktops
```

### Layout Patterns
| View | Mobile | Tablet | Desktop |
|------|--------|--------|---------|
| Dashboard | Single column | Sidebar + content | Sidebar + content |
| Cards | Full width, stacked | 2 columns | 3-4 columns |
| Tables | Horizontal scroll | Responsive columns | Full width |
| Charts | Full width, reduced height | Full width | Standard height |
| Navigation | Bottom tab bar | Collapsible sidebar | Fixed sidebar |
| Modals/Drawers | Full screen | Side panel | Side panel |

### Responsive Rules
- **Never** horizontal overflow (except tables with scroll)
- **Stack** complex layouts on mobile
- **Recompose** information hierarchy for smaller screens
- **Touch targets**: minimum `44px` for interactive elements
- **Font scaling**: reduce metric sizes on mobile

---

## 15. Accessibility Principles

### WCAG 2.1 AA Compliance
- **Contrast**: 4.5:1 for normal text, 3:1 for large text
- **Focus**: Visible `2px solid var(--ring)` with `2px` offset
- **Labels**: All interactive elements have accessible labels
- **Hierarchy**: Proper heading structure (h1 → h2 → h3)
- **Motion**: `prefers-reduced-motion` support throughout

### Accessibility Patterns
```css
:focus-visible { outline: 2px solid rgb(var(--ring)); outline-offset: 2px; border-radius: 4px }
```

- **Keyboard navigation**: All interactive elements focusable
- **Screen readers**: `aria-hidden` on decorative icons
- **Touch targets**: `min-h-[44px]` on mobile interactive elements
- **Semantic HTML**: Proper landmarks, headings, lists
- **Alt text**: Meaningful descriptions for informative images

---

## 16. Do / Don't Rules

### DO
- Use `.card-premium` for elevated surfaces
- Use `.btn-brand` as the single primary CTA per view
- Use `.kicker` + `.kicker-mark` for section identifiers
- Use `.tnum` for numerical data alignment
- Use `.status-dot` for status indicators
- Use `.intelligence-loop` for the product loop visualization
- Use `.metric-card` for dashboard KPIs
- Use `.icon-tile` for icon containers
- Use `.shimmer-badge` for emphasis badges
- Use `.hover-lift` for interactive elevation
- Respect `prefers-reduced-motion`
- Provide `aria-hidden` on decorative icons
- Use semantic heading hierarchy

### DON'T
- Use multiple `.btn-brand` in the same view
- Use decorative animations without purpose
- Use glass effects for standard cards
- Use nested cards beyond 2 levels
- Use generic "Something went wrong" messages
- Use fake progress indicators
- Use purple gradients or glassmorphism
- Use excessive rounded rectangles
- Use visual noise (blobs, glows) everywhere
- Use animation on layout properties
- Ignore `prefers-reduced-motion`
- Skip accessible labels on interactive elements
- Use default export for components (only pages/layouts)

---

## 17. Component Patterns

### Page Header
```tsx
<div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
  <div className="min-w-0">
    <p className="kicker flex items-center gap-0">
      <span className="kicker-mark" aria-hidden />
      {kicker}
    </p>
    <h1 className="mt-2 text-[22px] font-bold tracking-tight sm:text-2xl">{title}</h1>
    <p className="mt-1.5 text-sm text-muted-foreground">{description}</p>
  </div>
  <div className="shrink-0">{action}</div>
</div>
```

### Metric Card
```tsx
<div className="metric-card">
  <div className="flex items-start justify-between">
    <div className="metric-icon">{icon}</div>
    <span className="shimmer-badge ...">{trend}</span>
  </div>
  <div className="mt-4">
    <p className="metric-value">{value}</p>
    <p className="metric-label">{label}</p>
  </div>
</div>
```

### Opportunity Card
```tsx
<div className="opp-card" data-priority="high">
  <div className="flex items-center gap-3">
    <div className="icon-tile on-brand size-10">{icon}</div>
    <div className="min-w-0 flex-1">
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="text-xs text-muted-foreground">{description}</p>
    </div>
    <Button className="btn-brand btn-shine">{action}</Button>
  </div>
</div>
```

### Status Indicator
```tsx
<div className="flex items-center gap-2">
  <span className="status-dot healthy" aria-hidden />
  <span className="text-sm font-medium">Connected</span>
</div>
```

---

## 18. Intelligence Loop Visualization

The intelligence loop is the central visual concept of BlogPilot.

```css
.intelligence-loop {
  display: flex;
  align-items: center;
  font-family: var(--font-mono);
  font-size: 0.65rem;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.intelligence-loop .loop-step {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.3rem 0.6rem;
  border-radius: 999px;
}
.intelligence-loop .loop-step.active {
  background: rgb(var(--brand) / 0.12);
  color: rgb(var(--brand));
}
.intelligence-loop .loop-step.completed {
  color: rgb(var(--brand));
  opacity: 0.7;
}
.intelligence-loop .loop-arrow {
  color: rgb(var(--border));
  font-size: 0.55rem;
}
```

**Steps**: Discover → Analyze → Decide → Create → Optimize → Monetize → Publish → Measure → Learn → Grow

**Usage rules**:
- Show in Command Center, Content Pipeline, Autopilot
- Highlight current phase with `.active`
- Show completed phases with `.completed`
- Dim future phases with reduced opacity

---

## 19. Signature Moments

### Command Center Hero
- Glass-strong surface with aurora backdrop
- Personalized greeting with kicker
- Gradient text headline ("What should I do today?")
- Intelligence loop indicator
- Today's growth plan with numbered steps

### Content Pipeline
- Step-by-step wizard with progress indicator
- Each step shows what BlogPilot discovered
- Visual connection between keyword → research → strategy → brief → generate
- Real system state, never fake progress

### Autopilot State
- Live system status with phase indicators
- Activity feed showing what the AI is doing
- Approval queue with clear actions
- Learning indicators showing what the system learned

---

## 20. File Organization

### Component Structure
```
src/
├── components/
│   ├── ui/              # shadcn primitives (Button, Card, etc.)
│   ├── dashboard/       # Dashboard-specific components
│   │   ├── dashboard-primitives.tsx  # Shared primitives
│   │   ├── growth-command-center.tsx
│   │   ├── keyword-intelligence-page.tsx
│   │   └── ...
│   ├── landing/         # Public marketing pages
│   └── site-header.tsx  # Public site navigation
├── app/
│   └── globals.css      # Design tokens + primitives
├── lib/
│   ├── utils.ts         # cn() helper
│   └── store.ts         # Zustand state
```

### Naming Conventions
- **Components**: `kebab-case.tsx` (e.g., `growth-command-center.tsx`)
- **Pages**: `page.tsx` (required by App Router)
- **Layouts**: `layout.tsx`
- **Utilities**: `kebab-case.ts`
- **Exports**: Named exports for components, default exports for pages

---

## Appendix: Existing Primitives Reference

### From globals.css
- `.text-gradient` / `.text-gradient-soft` / `.animate-text-shimmer`
- `.glass` / `.glass-strong`
- `.topbar-hairline`
- `.nav-link`
- `.bg-grid` / `.bg-dots`
- `.mask-fade-y` / `.mask-fade-x`
- `.glow-cyan` / `.glow-violet`
- `.animate-cta-glow`
- `.card-premium`
- `.gradient-ring`
- `.featured-tier`
- `.aurora`
- `.icon-tile`
- `.hover-lift`
- `.nav-rail`
- `.opp-rail-high` / `.opp-rail-normal`
- `.dot-texture`
- `.tracking-display`
- `.shimmer-badge`
- `.btn-shine`
- `.btn-brand`
- `.hero-grid-fade` / `.hero-ring`
- `.ticker-mask`
- `.shimmer`
- `.kicker` / `.kicker-mark`
- `.rule-double` / `.rule-double-thick`
- `.hairline-t` / `.hairline-b`
- `.grain`
- `.font-display`
- `.tnum`
- `.intelligence-loop`
- `.metric-card`
- `.opp-card`
- `.status-dot`
- `.progress-ring-track` / `.progress-ring-fill`
- `.section-header`

### From dashboard-primitives.tsx
- `PageHeader`
- `StatCard`
- `SectionCard`
- `CardSkeleton` / `StatSkeleton` / `ChartSkeleton` / `ListSkeleton`
- `EmptyState`
- `InlineError`
- `InlineNotice`
- `Toolbar`
- `ProNudge`

---

## 21. Redesign Log — Editorial Intelligence (2026-09)

**Direction:** from "2027 premium" (glass, aurora, gradients, glow, shimmer) to an editorial command desk (flat paper, hairline borders, solid ink, Fraunces mastheads, one signature ink panel).

**Token-level changes (`globals.css`, class names preserved so call sites keep working):**
- `.btn-brand`: gradient+glow → solid deep-teal, white ink (dark: vivid teal + ink text)
- `.text-gradient-soft` / `.animate-text-shimmer`: gradient clip-text → solid brand ink
- `.btn-shine`, `.shimmer-badge::after`, `.animate-cta-glow` pulse: retired to no-ops
- `.card-premium`: glow hover → border-darken hover; `::after` highlight removed
- `.icon-tile.on-brand`, `.metric-icon`: gradient tiles → solid tiles
- `.hover-lift`: -3px spring → -1px nudge; `.metric-card` gradient top-bar removed
- `.opp-card[data-priority=high]` rail: gradient+glow → solid brand
- New: `.masthead-rule` (double editorial rule), `.nba-panel` (ink signature surface), `.loop-rail` (scrollable steps), `.verdict-band` (gold revenue callout)

**Primitive changes (`dashboard-primitives.tsx`):**
- `PageHeader`: Fraunces 26–30px title + masthead rule + mono kicker
- `SectionCard`: flat header (icon in brand color, no gradient tile, no gradient wash)
- `StatCard`: flat, static trend pill
- `IntelligenceLoopBreadCrumb`: 10-step pill rail, horizontally scrollable, `aria-current="step"`, active = solid pill

**Surface recompositions (logic/APIs/routes untouched):**
- Command Center: glass aurora hero → flat masthead + ink Next-Best-Action panel (real `plan[0]` data) + numbered plan + flat metric rail
- Keyword Intelligence: shared masthead + discover rail + verdict panel (fixed ScoreRing stroke, solid) + gold revenue verdict + dominant "Plan content" CTA
- Content Pipeline: numbered state rail (real step state) + create rail breadcrumb
- 20 secondary surfaces: custom headers → `PageHeader`, inline loops → shared breadcrumb, `btn-shine` eliminated dashboard-wide

**Preserved:** all business logic, APIs, auth, billing, credits, AI orchestration, WP/Blogger/GSC, Autopilot, deep links, `?tab=` routes, dynamic tab imports (no perf regression), landing/auth marketing treatment.

---

## 22. REBRAND — The Growth Ledger (2026-09, current)

**Classification: REDESIGN / REBRAND (replacement world).** The §1–21
"Editorial Intelligence" system (slate surfaces, teal accents, Fraunces
serif mastheads, metric-card grids, pill loop rail, ink NBA panel) is the
OLD DESIGN and serves only as evidence/anti-reference. Product truth,
content, routes, APIs, and behavior are preserved; the visual world is
replaced.

### 22.1 Visual world

**The Growth Ledger** — a financial broadsheet crossed with a systems
console. BlogPilot is a growth operating system, so the interface reads
like the instrument panel of a trading desk that publishes a morning
edition: numbered entries, datelines, ledger rules, verdict lines. The
transformation **DATA → INTELLIGENCE → ACTION → REVENUE** is the
compositional spine: raw signal always sits left/above, the verdict and
the action always sit right/below, joined by a visible rule.

Feeling: premium, editorial, intelligent, confident, data-aware,
trustworthy, faintly futuristic (grotesk numerals, phase rail) — never
sci-fi (no glow, no glass, no aurora, no purple).

### 22.2 Color — bone, ink, pine, copper

Teal is retired as the brand voice. One restrained accent (pine) carries
identity, action, and active state; one second accent (copper) is reserved
exclusively for **revenue/monetization** meaning. Everything else is warm
neutral.

Light mode (bone paper):
`--background 242 238 227` · `--foreground 24 23 17` (warm ink) ·
`--card 255 253 246` (parchment) · `--muted-foreground 106 100 82` ·
`--border 214 206 186` · `--brand 29 74 56` (pine) ·
`--brand-strong 20 54 41` (deep pine) · `--brand-2 176 98 32` (copper) ·
`--brand-3 146 76 24` (deep copper, revenue emphasis).

Dark mode (ink desk): `--background 15 17 14` · `--foreground 233 228 212`
(bone) · `--card 22 25 20` · `--muted-foreground 158 152 132` ·
`--border 52 56 45` · `--brand 126 198 156` (lit pine) ·
`--brand-strong 158 216 181` · `--brand-2 219 170 112` (lit copper) ·
`--brand-3 216 164 110`.

Rules: pine = identity, primary actions, active states, healthy trends.
Copper = money only (revenue figures, monetization verdicts, affiliate
impact). Red/amber/green keep narrow alert duty. No gradients in product
surfaces — `.app-backdrop` is flat bone/ink; the teal aurora mesh is
removed.

### 22.3 Typography — grotesk leads, serif whispers, mono records

- `--font-display`: **"Space Grotesk"** — strategic headlines, mastheads,
  metric numerals. Tight `-0.03em`, never italic. (Replaces Fraunces.)
- `--font-editorial`: **"Newsreader", Georgia, serif** — insight voice
  ONLY: pull-lines, verdict sentences, empty-state headlines, italic.
- `--font-sans`: Inter — body, controls. `--font-mono`: JetBrains Mono —
  kickers, labels, datelines, ledger figures, loop rail.
- Type contrast per view: grotesk headline → editorial-italic verdict →
  mono metadata → sans body. If a surface shows only one voice, the
  redesign failed that surface.

### 22.4 Composition — ledger, not cards

- **Ledger rows** (`.ledger`, `.ledger-row`): entries separated by
  hairlines with mono index numerals (`01`, `02`…), hairline-topped metric
  figures (`.figure`), divider-separated columns. Default for lists,
  metrics, opportunities, activity.
- **Open sections**: `SectionCard` renders NO card — hairline header
  (mono kicker + grotesk title + action) with content on background.
  Cards survive only where a boundary carries meaning (dialogs, popovers,
  the lead order, editor canvas).
- **Mastheads** (`.masthead-rule`): dateline row (mono kicker left,
  date/position right) → grotesk title → single ledger rule (2px ink over
  1px hairline). No double-rule newspaper look, no icon tiles.
- **Lead order** (`.nba-panel`): the ONE signature surface per Command
  Center — solid pine broadsheet (light) / lit-pine ink (dark): copper
  dateline, bone grotesk headline, evidence ledger, single bone action.
- **Verdict lines** (`.verdict-band`): copper left rule + editorial-italic
  verdict sentence + mono evidence. Revenue callouts only.
- **Transformation rail** (`.loop-rail`): 10 loop steps numbered 01–10
  grouped under four phase captions — DATA (discover·analyze) →
  INTELLIGENCE (decide) → ACTION (create·optimize·monetize·publish) →
  RETURN (measure·learn·grow). Active = solid pine chip, done = pine text,
  future = muted.
- Radius base `--radius: 0.625rem`; ledger rows and figures are square —
  corners are spent on controls and dialogs, not content.

### 22.5 Navigation — workflow groups, same routes

Sidebar groups follow user goals, not modules (tab ids and `?tab=` deep
links unchanged): **Briefing** (Command Center) · **Discover**
(Opportunities, Keywords, Competitors, AI Visibility, Decay, Strategy,
Rankings) · **Create** (Generate, Pipeline, Calendar, Articles,
Distribute, Links) · **Earn** (Monetization, Revenue, Campaigns,
Credentials) · **Operate** (Agency, Reports, Sites, Integrations, Ask AI,
Autopilot, Usage, Settings, Billing). Active item = solid pine square
tick + pine-ink row (no gradient rail, no glow).

### 22.6 Signature moments (composition, not glow)

1. Command Center opens as a **morning edition**: dateline masthead →
   lead order (what to do + why + money) → figure ledger → numbered plan.
2. Opportunity reveal: index numeral + verdict sentence + evidence →
   single action.
3. Pipeline/autopilot: numbered state rail bound to real step state.

### 22.7 What changed (files)

`layout.tsx` (fonts) · `globals.css` (tokens + primitives, class names
kept so call sites cascade) · `dashboard-primitives.tsx` (PageHeader,
StatCard, SectionCard, MetricCard, loop breadcrumb) · `dashboard.tsx`
(nav groups) · `growth-command-center.tsx` (edition composition) ·
`keyword-intelligence-page.tsx` (verdict-first) ·
`growth-opportunities-board.tsx` + `opportunity-card.tsx` (ledger rows) ·
targeted passes on autopilot/analytics/monetization/revenue/competitor/
generate/pipeline/agency surfaces. No API, schema, auth, billing, credit,
AI, integration, routing, or store-contract changes.

---

## 23. White Analytics Shell — workspace (2026-10, current for /dashboard)

**Classification: REDESIGN (workspace only).** The §22 Growth Ledger
bone/pine/copper world is superseded **inside the authenticated workspace**.
The marketing site keeps its Storybook warmth (Fraunces/Newsreader/gold).
Product truth, content, routes, APIs, 29 tab components, deep links, and
the Zustand store contract are untouched — this is a pure visual-world
replacement driven by the `src/app/workspace-design-system.css` cascade
(loaded after `globals.css`, wins inside `.blogpilot-workspace-shell`).

### 23.1 Visual world

Modern B2B analytics clarity in the Shopeers lineage: pure white surfaces
on a cool near-white canvas, one refined teal accent, soft layered
elevation, pill navigation, modular card grid. Quiet, high-density,
scannable — Operate mode.

### 23.2 Tokens (`workspace-design-system.css`)

- Canvas `#f5f7f8` · surface `#ffffff` · surface-soft `#f3f6f7`
- Ink `#0f2a2e` · ink-soft `#3d5356` · muted `#74868a`
- Line `#e8edee` · line-strong `#d7e0e1`
- Accent `#0d8f84` · accent-hover `#0a756b` · accent-soft `#e6f5f2` ·
  accent-line `#c3e8e0` · signal (micro gold) `#b98a3d`
- Elevation: 2-layer shadows (`--ws-elevation-1..3`), radius 10px controls
  / 16px cards
- Sidebar is **white** (`--ws-sidebar: #ffffff`), not dark

### 23.3 Component language

- **Sidebar:** white rail, right hairline, pill active state
  (accent-soft fill + accent-line border + inset 3px accent rail),
  mono uppercase group labels, teal gradient logo tile (white ink)
- **Topbar:** white 92% + blur(16px), hairline bottom, teal solid
  `.btn-brand`, accent-soft "Ask AI" pill, soft-gray search pill
- **KPI `.metric-card`:** white card, hairline border, radius 16,
  teal-soft icon chip (38px, radius 11), Space Grotesk figure, mono
  uppercase label, semantic delta pill (emerald/rose soft chips)
- **Charts:** tokens `--chart-1..5` = teal `#0d9488` · indigo `#6366f1` ·
  amber `#f59e0b` · sky `#0ea5e9` · rose `#f43f5e`; no hardcoded rainbows
  (analytics-page uses these hexes explicitly)
- **Legacy utility remap (enforced at `@theme`):** cyan/blue/sky/violet/
  purple/fuchsia scales all resolve to the true teal ramp, so old
  `text-cyan-400` accents across all 29 tabs render brand teal; the
  workspace additionally forces `.text-cyan-300..700` to accessible
  accent values on white

### 23.4 What changed (files)

`workspace-design-system.css` (full rewrite) · `dashboard.tsx` (light
sidebar/topbar/mobile JSX, solid rail, solid buttons) ·
`dashboard-primitives.tsx` (StatCard delta pill, card skeletons, teal
ProNudge tile) · `globals.css` (@theme teal remap enforced, chart tokens,
`--dashboard-*` harmonization, shimmer/scrollbar cooled, `.bp-cc-clear-icon`
de-blued) · `app-shell.tsx` (canvas class) · `analytics-page.tsx`
(tokenized palette). Verified: typecheck, lint (no new), build, live
captures at 1440×900 and 390×844 (command/opportunities/analytics/billing),
impeccable detect = 0 findings.

---

## 24. THE SURVEY — marketing landing (2026-10, current for `/`)

**Classification: REDESIGN (marketing surface only).** Two earlier landings
are retired as **anti-reference**: a dark "observatory night" (floating
obsidian islands, a brass tower, neon `SEO`/`GEO` glyphs, dark glass cards)
and its first replacement, an ink-dark survey plate. The ink version read as
a moody landscape; the brief is a **paper** world — the landing must speak
the same material language as the rest of the product. Product truth, copy,
routes, plans, tool registry, FAQ, JSON-LD and behaviour are untouched —
only the visual world is replaced.

### 24.1 The idea

The landing is **one continuous scroll-driven flight over a cartographer's
table**.

- A **drafting table** — a vast sheet of graph paper under a studio light,
  with a faint blue-grey grid and the plate's soft contact shadow cast
  across it.
- A **plate** — a laser-cut topographic model resting on that sheet. Its
  relief is terraced at a fixed contour interval, so it reads as a stack of
  cut layers; every fifth terrace is an index contour with a heavier line,
  exactly like a printed survey sheet. The contour lines are **ink**, not
  light: a map drawn on paper.
- A **route** — a single copper thread plotted across the plate. That is the
  signal: search demand → traffic → revenue. It is *plotted* as the reader
  scrolls, and its lit head drags a travelling wash of copper across the
  stone.
- A **camera** — eight measured stations; the camera lands on a station
  exactly when that chapter is centred in the viewport.

Feeling: a survey office at midday — instrument, ledger, cartography. Never
sci-fi, never glow, never glass, never purple.

### 24.2 Palette — broken paper, ink, pine, copper

| Token | Value | Meaning |
|---|---|---|
| paper | `#F3EFE6` | the table, the page |
| sheet | `#FFF EFA` | the white pages laid on the drawing |
| ink | `#14171A` | type, contour lines, rules |
| ink muted | `#75736A` | secondary type |
| pine | `#1D4B37` / lit `#2F6B4C` | identity, the living signal, primary action |
| copper | `#8F5620` / lit `#B9641F` | **money only** — revenue, the route, the paid plan |
| stone | `#BDB29C` | the plate's sunlit terrace |
| riser | `#827A6A` | the plate's shadowed terrace wall |

Rule unchanged from §22: **pine = identity, copper = money, everything else
is a warm neutral.** The whole page is paper — the 3D world, the sheets and
the open sections are the same material at three depths.

### 24.3 Typography — four voices

| Voice | Face | Job |
|---|---|---|
| display | Bricolage Grotesque | structural headlines, section titles, prices |
| **serif** | **Spectral** (new, `--font-serif`) | the hero, the loop headline, the closing verdict — the certifying voice |
| sans | Archivo | body |
| mono | IBM Plex Mono | kickers, index numerals, figures, rail, labels |

The landing introduces the serif so the page reads as a *publication* rather
than a deck. It is loaded for the marketing surface only; the product keeps
its grotesk-led voice.

### 24.4 Composition — sheet and void, not cards

- **White sheets** carry the chapters that hold evidence (findings,
  outcomes, command desk, pricing, FAQ): square corners, paper tooth, a
  hairline rule, a printed frame, and a real drop shadow.
- **Open sections** (disciplines, the engine, the instruments) sit straight
  on the table with hairline rules and index numerals. No cards.
- **Legibility scrims** (`.scrimFull` / `.scrimLeft` / `.scrimRight`) are
  paper washes under the open sections, so contrast never depends on where
  the camera happens to be. Vertically masked, so no band edges show
  between sections.
- **Pricing is a ledger table**, not four identical cards: plan, AI credits,
  sites, publishing, monthly — one row per plan, the `pro` row ruled in pine.
- **The loop is a pinned horizontal journey** on desktop: the section is
  360vh, the four step-cards travel sideways as the reader scrolls down, and
  a copper rule draws the progress. On compact screens the same four steps
  become a vertical stack (the branch is taken with a hydration-safe media
  query, so there is no mismatch).

### 24.5 Motion

- **Kinetic hero type** — each word of the headline rises out of its own
  mask on load, staggered. Pure CSS, so it costs no JavaScript and cannot
  cause a hydration mismatch.
- **Entrance reveals** — the project's armed-reveal pattern: an element
  renders in its final state and is only hidden if it was measured below
  the fold, with a 2.2s failsafe that shows it regardless, so content is
  never left hidden.
- **Tilt** — the free-tool entries lean toward the pointer on a spring.
- **Scroll velocity** — the lens opens a touch and the horizon leans.

### 24.6 The world

- **Table**: a 3200-unit sheet with an analytically anti-aliased grid (a
  fine rule every 12 units, a heavier one every 60), paper tooth, and the
  plate's contact shadow thrown away from the studio light.
- **Plate**: a 336-unit square plane, 240×240 segments, displaced by a
  seeded 5-octave value-noise height field and quantised into terraces in
  the fragment shader; fragments past the rim are discarded so the plate is
  a true disc. A cut rim wall shows the stack of layers.
- **Route**: an 8-point Catmull-Rom curve quantised onto the terrace
  treads, drawn as a tube whose shader reveals along `uv.x` as scroll
  advances, plus a wider additive halo and a bright travelling head.
- **Dust**: 220 GPU points rising from the route, animated entirely in the
  vertex shader, drawn with normal blending so they read as paper dust
  rather than sparks.
- **Sky**: a high-key gradient dome with a warm low studio light, per-station
  era colours interpolated along the camera path.
- **Camera**: eight stations on Catmull-Rom position and look-at curves,
  driven by scroll progress mapped through the measured station fractions.
  Pointer parallax, a velocity FOV punch, and a small velocity roll.
- **Colour space**: raw `ShaderMaterial` gets no colour-space chunk from
  three, so every fragment shader converts linear → sRGB explicitly and
  applies an ACES fit by hand.
- **Portrait**: the cone is too narrow for the wide framing, so the look
  point is pulled 72% toward the plate's centre and the camera is pushed
  back along the same axis.

Invariants: one renderer, no shadow maps, no post-processing pass, no
per-frame allocation, seeded randomness only (never `Math.random`), scroll
never triggers a React render, and a missing WebGL context leaves the CSS
first-paint world untouched.

### 24.7 What changed (files)

`src/components/landing/world/world-scene.ts` (full rewrite) ·
`world-canvas.tsx` (station count is no longer hard-coded) ·
`landing-world.tsx` (full rewrite) · `landing-world.module.css` (full
rewrite) · `world-cursor.tsx` (new) · `site-header.tsx` (home variant
restyled to the shared light header) · `layout.tsx` (Spectral →
`--font-serif-face`) · `globals.css` (`--font-serif` theme token; the
landing's cursor rule) · `scripts/survey-qa.js` (new live QA capture).
Verified: typecheck, lint, production build, live captures at 1440×900 and
390×844, and a production standalone run including a
`prefers-reduced-motion` pass.

---

## 25. THE SURVEY — the public site shell (2026-10)

**Classification: RESTYLE (every public page).** §24 made the landing a
paper world. The rest of the public site was still a different product: a
floating aurora band above every page, 24px-radius cards, pill buttons, a
teal accent, and a grotesk that shouted. Two design languages in one site.

### 25.1 One table, one voice

`src/app/site-design-system.css` is the last stylesheet in the cascade, so
it wins over every earlier system. It:

- **re-points the `--site-*` tokens** from the retired teal/ink world to the
  current one (broken paper, warm ink, pine, copper) — the token name
  `--site-teal` is historical and now holds pine;
- **puts the public site on the same table as the landing**: a graph-paper
  field (analytic grid, 22px fine rule, 132px heavy rule) with a warm studio
  light, and a paper tooth multiplied over the whole viewport;
- **cuts the corners**: content surfaces become 3px cut sheets; only controls
  keep a soft radius; pill buttons become 2px plates;
- **re-types the mastheads**: Bricolage Grotesque at `-0.038em`, the serif
  available for the certifying voice;
- **replaces the empty hero wash** with one quiet corner light.

### 25.2 The masthead

Every public page now opens with the same object
(`src/components/site/page-masthead.tsx`): a mono dateline (site name left,
section right), a grotesk or serif title, a lede, one primary + one hairline
action, and a single rule. Applied to: features, pricing, about, faq,
methodology, compare (hub and the four comparison pages), guides (hub and
every guide), contact, site map, the free-tools hub, and the four long-form
documents (about, privacy, terms, cookies).

### 25.3 The ledger

- **Pricing** is a ledger table — plan, what you get, monthly, action — with
  the `pro` row ruled in pine. Identical to the landing's table, so the page
  and the landing read as one book.
- **FAQ** is a ledger of disclosures (`.qa`), not a grid of cards.
- **Legal and company documents** are documents: hairline-separated sections
  on the table, an index tab row, and a pine-ruled lead paragraph — not a
  stack of boxes.
- **Guides** are the same: an editorial masthead and open sections.

### 25.4 Nothing stays hidden

Two rules, both enforced:

- **No JavaScript, no hidden content.** The reveal system and the
  framer-motion entrances paint their hidden state into the server HTML, so
  a `<noscript>` rule in the root layout restores every one of them.
- **A failsafe on every reveal.** The landing's armed reveal shows the
  element after 2.2s regardless; the public site's `data-reveal` observer
  now runs a 900ms sweep that reveals anything already inside the viewport
  that the observer missed.

### 25.5 Copy style

**No terminal full stops.** Every user-facing string in the product —
headings, ledes, paragraphs, list items, card copy, tool descriptions, FAQ
answers, guide prose, ledger cells, metadata descriptions — ends without a
period. A perfectly punctuated sentence is the loudest tell of generated
copy; dropping the stop reads as edited.

The sweep is scripted (`scripts/strip-terminal-periods.mjs`) and deliberately
scoped: it touches only copy-bearing keys and JSX text/props, and it skips
API responses, error strings, AI prompts, library internals, code
identifiers, file names, URLs, versions, decimals, abbreviations, initials
and enumerations.

### 25.6 What changed (files)

`src/app/site-design-system.css` (new) · `layout.tsx` (imports it; adds the
noscript safety net) · `src/components/site/page-masthead.tsx` (new) ·
`src/components/legal/legal-doc.tsx` and `legal-nav.tsx` (ledger documents) ·
`src/components/site-footer.tsx` (paper footer) · `src/components/landing/artistic/*`
(untouched) · `src/app/{features,pricing,faq,about,methodology,compare,guides,contact,site-map}/page.tsx`
(masthead) · `src/app/guides/[slug]/page.tsx` and
`src/components/compare/compare-template.tsx` (masthead + ledger) ·
`src/components/free-tools/tools-hub.tsx` (masthead) ·
`src/app/{login,signup}/page.tsx` (paper brand panel, serif headline) ·
`src/components/site-motion.tsx` (reveal failsafe) · `globals.css`
(`.font-story` → the serif) · 99 files touched by the copy sweep.
Verified: typecheck, lint, production build (239 static pages), live captures
at 1440×900 across features, pricing, about, faq, methodology, compare,
guides, contact, site map, privacy, login, signup, the free-tools hub and a
tool page.



