import { missingColumns, parseCsv, rowObject } from './csv';

describe('parseCsv', () => {
  it('reads quoted fields with commas, doubled quotes and CRLF', () => {
    const { header, rows } = parseCsv('Full_Name,purpose\r\n"Cruz, Ana","He said ""hi"""\r\nBen,x\r\n');
    expect(header).toEqual(['full_name', 'purpose']);
    expect(rows).toEqual([
      { line: 2, cells: ['Cruz, Ana', 'He said "hi"'] },
      { line: 3, cells: ['Ben', 'x'] },
    ]);
  });
  it('ignores an empty trailing line and a BOM, keeps a line break inside quotes', () => {
    const { header, rows } = parseCsv('﻿a,b\n"1\n2",3\n\n');
    expect(header).toEqual(['a', 'b']);
    expect(rows).toEqual([{ line: 2, cells: ['1\n2', '3'] }]);
  });
  it('reports missing header columns', () => {
    const { header } = parseCsv('full_name,date_of_birth\n');
    expect(missingColumns(header, ['full_name', 'amount', 'date_of_birth', 'product'])).toEqual(['amount', 'product']);
  });
  it('rejects an unclosed quote', () => {
    expect(() => parseCsv('a\n"oops')).toThrow('unclosed');
  });
  it('maps short rows to empty strings', () => {
    expect(rowObject(['a', 'b'], [' x '])).toEqual({ a: 'x', b: '' });
  });
});
