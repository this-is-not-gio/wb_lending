## Why
The backoffice works end to end, but it looks like scaffolding: blue accents, raw status names, a plain header. The WhiteBank prototype sets the look for Demo Day. Before polishing each screen, we need a shared component base so later screen work reuses the same parts instead of one-off Tailwind classes.

## What Changes
- Adopt **shadcn/ui** (Tailwind v4, the "new-york" style, CSS variables) in `apps/backoffice`: `components.json`, `src/lib/utils.ts` (`cn`), and components generated into `src/components/ui/`.
- **Brand tokens, logo and typography** from the WhiteBank Lending design system (colours, logo and fonts only, not its component CSS): ink primary, gold accent for focus and active state, slate page, green/red/blue/gold status colours; Manrope + JetBrains Mono; the inline WhiteBank mark SVG and favicon.
- **Button**: the shadcn Button with variants default (ink), secondary, outline, ghost and destructive, plus sizes. It replaces the hand-rolled `Button`/`buttonClass` in `components/ui.tsx` at every call site.
- **Badge + StatusBadge**: the shadcn Badge, plus `StatusBadge`, which maps every application status to a plain-English label and a colour tone. The map is a pure function in `lib/status.ts` with unit tests. It replaces raw status text in the case list and case detail.
- **Sidebar app shell**: the shadcn Sidebar (dark ink, gold active marker) with Cases, New application (officer only, cosmetic), and a footer showing the signed-in user and role with Switch role. It wraps `/cases/**` and replaces the current header.
- **Typography helpers**: `PageHeader` (title, description, actions) and `Mono` for references and account numbers.

Out of scope: per-screen redesign (stepper, dialogs, toasts, timeline, KPI tiles). That follows in a separate `ui-polish` change. No API or backend changes.

## Capabilities
### New Capabilities
- `backoffice-ui`: the shared visual system for the staff backoffice: theme, typography, button, status badge and app shell.

### Modified Capabilities
_None._ Behaviour and permissions are unchanged.

## Impact
- `apps/backoffice` only. New deps: `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react`, the Radix packages the components need, and `tw-animate-css`. `globals.css` is rewritten with tokens, `layout.tsx` loads the fonts, and `cases/layout.tsx` gets the shell.
- No change to server actions, the API client or validation. Existing vitest tests must still pass.
