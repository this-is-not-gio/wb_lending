## Context
The backoffice runs Next.js 16 App Router, React 19 and Tailwind v4, with no component library. Hand-rolled primitives live in `src/components/ui.tsx`: `Button`, `buttonClass`, `Badge({status})`, `STATUS_STYLE`, `Input`, `Select`, `ProblemAlert` and others.

**Brand source:** the "WhiteBank Lending" design system artifact (`tokens.json`, the Logo card). We take **only its colours, logo and typography**. Its component CSS (`wb-*` classes, `bundle.css`) is **not** used, because it would clash with shadcn. shadcn components keep their own structure and styling, re-coloured through CSS variables only.

## Goals / Non-Goals
**Goals:**
- One source of truth for brand colours, fonts and the logo.
- shadcn primitives for buttons, badges and the shell.
- Zero behaviour change.

**Non-Goals:**
- Dark mode (the design system is light only).
- Importing the design system's component CSS.
- Per-screen layouts, dialogs and toasts.

## Decisions
1. **shadcn via its CLI, with the generated source committed** under `apps/backoffice/src/components/ui/`.
   - Run init and `add button badge sidebar separator tooltip sheet skeleton avatar card` from `apps/backoffice`.
   - If the CLI fails in the monorepo, hand-copy the same registry output.
2. **Brand tokens map onto shadcn CSS variables only.** These values come from `tokens.json`, light theme:

   | shadcn variable | Design-system token | Hex |
   |---|---|---|
   | `--background` | surface-page / slate-050 | #F5F5F9 |
   | `--foreground` | text-strong / ink-800 | #2D2D3D |
   | `--card`, `--popover` | paper | #FFFFFF |
   | `--card-foreground`, `--popover-foreground` | ink-800 | #2D2D3D |
   | `--primary` | ink-800 | #2D2D3D |
   | `--primary-foreground` | white | #FFFFFF |
   | `--secondary`, `--muted` | slate-100 | #ECECF2 |
   | `--secondary-foreground` | ink-800 | |
   | `--muted-foreground` | text-muted / slate-500 | #6E6E86 |
   | `--accent` | gold-050 | #FBF3E3 |
   | `--accent-foreground` | ink-900 | #1E1E29 |
   | `--destructive` | red-700 | #B23138 |
   | `--border`, `--input` | border-strong | rgba(45,45,61,.22) |
   | `--ring` | gold-500 | #D88728 |
   | `--radius` | radius-lg | 12px |
   | `--sidebar` | ink-800 | #2D2D3D |
   | `--sidebar-foreground` | white at 75% | |
   | `--sidebar-primary` | gold-500 | #D88728 |
   | `--sidebar-primary-foreground` | ink-900 | #1E1E29 |
   | `--sidebar-accent` | ink-900 | #1E1E29 |
   | `--sidebar-accent-foreground` | white | |
   | `--sidebar-border` | white at 10% | |
   | `--sidebar-ring` | gold-500 | |

   - Status tokens are added through `@theme inline`:
     - `--color-success` green-700 #2E7D5B on `--color-success-bg` green-050 #EAF6F0;
     - `--color-warning` gold-700 #A5631A on gold-050 #FBF3E3;
     - `--color-danger` red-700 on red-050 #FCECED;
     - `--color-info` blue-700 #435289 on blue-050 #EEF1F9.
   - **Gold is the accent, never a primary button fill**, per the design system: the primary button is ink. Gold appears on the focus ring, the active nav marker and selection.
3. **Typography from the design system:**
   - Manrope (400/500/600/700/800) as `--font-sans`; JetBrains Mono (500/600) as `--font-mono`, both via `next/font/google`.
   - Bricolage Grotesque is **not** used; the design system dropped it.
   - Page titles use Manrope 800 with -0.02em tracking. Numbers in tables and KPIs use `tabular-nums`.
4. **Logo:**
   - `src/components/brand/logo.tsx` inlines the WhiteBank mark SVG (viewBox `0 0 83 47`, two paths copied exactly from the design system's Logo card) with `fill="currentColor"`.
   - Props are `size` and `withWordmark`. The lockup is "Lending Ops" (Manrope 800, 16px) over "WhiteBank Lending" (12px, 60% opacity).
   - The mark is never gold. It is white on ink and ink on paper, at least 28×16.
   - A favicon `src/app/icon.svg` uses the white mark on an ink-800 square.
5. **Status list is one source of truth.**
   - `lib/status.ts` builds on `STATUSES` from `lib/config.ts`, extended with `BOOKED` if the API emits it (the builder checks the API's transitions).
   - `statusMeta(status) → { label, tone }`, with tone being one of `neutral | info | warning | success | danger | dark`. An unknown status falls back to neutral and shows the raw value.
6. **Nav items are pure data.** `lib/nav.ts` `navItems(role)` returns the sidebar entries, with New application only for `LOAN_OFFICER`, so it can be unit tested. Hiding is cosmetic; the backend enforces permissions.
7. **Shell:** server `cases/layout.tsx` (existing `getMe()`) → client `AppSidebar({ name, role })`. Switch role is a `<form action={signOut}>`.
8. **Legacy cleanup.**
   - Rename `src/components/ui.tsx` to `src/components/legacy.tsx` so its path can't be confused with `@/components/ui/*`.
   - Delete its `Button`, `buttonClass`, `Badge` and `STATUS_STYLE` after migration.
   - `Input`, `Select` and `ProblemAlert` stay for now.
9. **Placement: app-local, not `packages/ui`.**
   - There is one React app (the backoffice), and shadcn's CLI expects app-local files.
   - This is recorded in `docs/AI_LOG.md` as a deliberate deviation from the AGENTS.md where-to-edit row; move to `packages/ui` when a second app needs them.

## Risks / Trade-offs
- **`next/font/google` downloads at build time.** An offline build fails. Task 2.2 notes the fallback: self-host the font files via `next/font/local`.
- **Ink primary buttons are less "branded" than gold.** We follow the design system's rule; gold stays a sparing accent.
