/**
 * Minimal RFC 4180 CSV reader (design 1): quoted fields, commas and line breaks inside quotes, doubled quotes,
 * CRLF or LF, a leading BOM. Records that are entirely empty (blank lines) are dropped. No dependency.
 */
export interface ParsedCsv {
  header: string[];
  /** Data records in file order; `line` is the record number counting the header as 1. */
  rows: { line: number; cells: string[] }[];
}

export class CsvError extends Error {}

export function parseCsv(text: string): ParsedCsv {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const records: string[][] = [];
  let record: string[] = [];
  let field = '';
  let quoted = false;
  let i = 0;
  const endRecord = () => {
    record.push(field);
    field = '';
    records.push(record);
    record = [];
  };
  while (i < src.length) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') { field += '"'; i += 2; continue; }
        quoted = false; i++; continue;
      }
      field += c; i++; continue;
    }
    if (c === '"' && field === '') { quoted = true; i++; continue; }
    if (c === ',') { record.push(field); field = ''; i++; continue; }
    if (c === '\r' && src[i + 1] === '\n') { endRecord(); i += 2; continue; }
    if (c === '\n' || c === '\r') { endRecord(); i++; continue; }
    field += c; i++;
  }
  if (quoted) throw new CsvError('The file has an unclosed quoted field.');
  if (field !== '' || record.length) endRecord();

  const isBlank = (r: string[]) => r.every((f) => f.trim() === '');
  const numbered = records.map((cells, idx) => ({ line: idx + 1, cells })).filter((r) => !isBlank(r.cells));
  if (!numbered.length) return { header: [], rows: [] };
  const [head, ...rest] = numbered;
  return { header: head.cells.map((h) => h.trim().toLowerCase()), rows: rest.map((r) => ({ line: r.line, cells: r.cells })) };
}

/** Header columns that are required but absent. */
export function missingColumns(header: string[], required: readonly string[]): string[] {
  return required.filter((c) => !header.includes(c));
}

/** One record as a column → trimmed value map (missing trailing cells read as ''). */
export function rowObject(header: string[], cells: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  header.forEach((h, i) => { out[h] = (cells[i] ?? '').trim(); });
  return out;
}
