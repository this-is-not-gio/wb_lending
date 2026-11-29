import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(path.resolve(__dirname, '../app/globals.css'), 'utf8');

function token(name: string): string | undefined {
  const m = css.match(new RegExp(`(?:^|\\s)${name}:\\s*([^;]+);`, 'i'));
  return m?.[1].trim().toLowerCase();
}

describe('brand theme tokens', () => {
  it('primary resolves to ink-800 (#2D2D3D), not the old blue and not gold', () => {
    expect(token('--primary')).toBe('#2d2d3d');
    expect(token('--primary')).not.toBe('#d88728');
    expect(css).not.toMatch(/--color-accent-(50|100|600|700)\b/);
  });

  it('focus ring resolves to gold-500 (#D88728)', () => {
    expect(token('--ring')).toBe('#d88728');
    expect(token('--sidebar-ring')).toBe('#d88728');
  });

  it('gold marks the active nav item; the sidebar itself is ink', () => {
    expect(token('--sidebar')).toBe('#2d2d3d');
    expect(token('--sidebar-primary')).toBe('#d88728');
  });
});
