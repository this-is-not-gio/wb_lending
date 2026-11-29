import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LOGO_PATHS, Logo } from './logo';

describe('Logo', () => {
  it('renders the mark as an inline currentColor SVG with the design-system viewBox', () => {
    const html = renderToStaticMarkup(<Logo />);
    expect(html).toContain('viewBox="0 0 83 47"');
    expect(html).toContain('fill="currentColor"');
    expect(html).toContain(LOGO_PATHS[0]);
    expect(html).toContain(LOGO_PATHS[1]);
    expect(html).not.toMatch(/#d88728/i);
    expect(html).not.toContain('Lending Ops');
  });

  it('shows the Lending Ops / WhiteBank Lending wordmark when requested', () => {
    const html = renderToStaticMarkup(<Logo withWordmark />);
    expect(html).toContain('Lending Ops');
    expect(html).toContain('WhiteBank Lending');
  });

  it('never renders smaller than 28x16', () => {
    const html = renderToStaticMarkup(<Logo size={10} />);
    expect(html).toContain('width="28"');
    expect(html).toContain('height="16"');
  });
});
