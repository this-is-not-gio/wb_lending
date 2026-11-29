import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = __dirname;
const SELF = path.join(SRC, 'legacy-guard.test.ts');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(p);
    return /\.tsx?$/.test(e.name) && p !== SELF ? [p] : [];
  });
}

const files = sourceFiles(SRC).map((p) => ({ p: path.relative(SRC, p), text: readFileSync(p, 'utf8') }));

describe('legacy button/badge removal', () => {
  it('scans a non-trivial source tree', () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it('no module references buttonClass or STATUS_STYLE', () => {
    const hits = files.filter((f) => /\bbuttonClass\b|\bSTATUS_STYLE\b/.test(f.text)).map((f) => f.p);
    expect(hits).toEqual([]);
  });

  it('nothing imports Button or Badge from the legacy module', () => {
    const importRe = /import\s*\{([^}]*)\}\s*from\s*['"]@\/components\/legacy['"]/g;
    const hits = files
      .filter((f) => [...f.text.matchAll(importRe)].some((m) => /\b(Button|Badge)\b/.test(m[1])))
      .map((f) => f.p);
    expect(hits).toEqual([]);
  });

  it('the legacy module no longer defines Button or Badge', () => {
    const legacy = files.find((f) => f.p.endsWith('legacy.tsx'))!;
    expect(legacy.text).not.toMatch(/export\s+(function|const)\s+(Button|Badge)\b/);
  });
});
