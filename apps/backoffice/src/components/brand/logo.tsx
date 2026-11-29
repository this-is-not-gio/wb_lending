import { cn } from '@/lib/utils';

// Mark paths copied exactly from the WhiteBank Lending design system (Logo card).
export const LOGO_VIEWBOX = '0 0 83 47';
export const LOGO_PATHS = [
  'M24.132 46.8219C10.8247 46.8219 0 35.9567 0 22.5996V7.20781C0 3.22498 3.21295 0 7.18093 0C11.1489 0 14.3619 3.22498 14.3619 7.20781V22.5955C14.3619 28.0034 18.7443 32.4022 24.132 32.4022C29.5198 32.4022 33.9022 28.0034 33.9022 22.5955V19.5641C33.9022 15.5812 37.1152 12.3562 41.0831 12.3562C45.0511 12.3562 48.2641 15.5812 48.2641 19.5641V22.5955C48.2641 35.9526 37.4393 46.8178 24.132 46.8178V46.8219Z',
  'M58.0384 46.8219C44.7311 46.8219 33.9063 35.9567 33.9063 22.5996V19.5682C33.9063 15.5853 37.1193 12.3604 41.0872 12.3604C45.0552 12.3604 48.2682 15.5853 48.2682 19.5682V22.5996C48.2682 28.0075 52.6506 32.4063 58.0384 32.4063C63.4261 32.4063 67.8085 28.0075 67.8085 22.5996V14.4197H58.2353C54.2673 14.4197 51.0544 11.1948 51.0544 7.21193C51.0544 3.2291 54.2714 0 58.2353 0H82.1704V22.5955C82.1704 35.9526 71.3456 46.8178 58.0384 46.8178V46.8219Z',
] as const;

const RATIO = 47 / 83;
const MIN_WIDTH = 28;

/**
 * The WhiteBank mark. Fills with the surrounding text colour (`currentColor`):
 * white on ink, ink on paper. Never gold. Width is clamped to the 28px minimum.
 */
export function Logo({
  size = 28,
  withWordmark = false,
  className,
}: {
  /** Mark width in px (height follows the 83:47 ratio). Minimum 28. */
  size?: number;
  withWordmark?: boolean;
  className?: string;
}) {
  const width = Math.max(size, MIN_WIDTH);
  const height = Math.round(width * RATIO);
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <svg
        viewBox={LOGO_VIEWBOX}
        width={width}
        height={height}
        fill="currentColor"
        aria-hidden="true"
        className="shrink-0"
      >
        {LOGO_PATHS.map((d) => (
          <path key={d} d={d} />
        ))}
      </svg>
      {withWordmark && (
        <span className="flex flex-col leading-tight">
          <b className="text-base font-extrabold">Lending Ops</b>
          <small className="text-xs opacity-60">WhiteBank Lending</small>
        </span>
      )}
    </span>
  );
}
