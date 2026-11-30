import { MODULE_ROUTES, moduleForPath, normalisePath } from './module-routes';

describe('module route table', () => {
  it('lists exactly the two modules and their prefixes', () => {
    expect(MODULE_ROUTES).toEqual({ COLLECTIONS: ['/collections'], EMAIL_INTAKE: ['/intake'] });
  });

  it('matches the prefix and its children segment-wise', () => {
    expect(moduleForPath('/collections')).toBe('COLLECTIONS');
    expect(moduleForPath('/collections/x')).toBe('COLLECTIONS');
    expect(moduleForPath('/intake/batches')).toBe('EMAIL_INTAKE');
  });

  it('does not match a path that merely starts with the prefix text', () => {
    expect(moduleForPath('/collections-x')).toBeUndefined();
    expect(moduleForPath('/collections-x/queue')).toBeUndefined();
    expect(moduleForPath('/intakes')).toBeUndefined();
    expect(moduleForPath('/applications')).toBeUndefined();
    expect(moduleForPath('/admin/collections')).toBeUndefined();
  });

  it('normalises case, repeated and trailing slashes, and the query string', () => {
    expect(moduleForPath('/Collections/queue')).toBe('COLLECTIONS');
    expect(moduleForPath('/INTAKE//batches/')).toBe('EMAIL_INTAKE');
    expect(moduleForPath('/intake/batches?x=1')).toBe('EMAIL_INTAKE');
    expect(moduleForPath('//collections//')).toBe('COLLECTIONS');
    expect(normalisePath('/A//b/?q=/c')).toBe('/a/b');
    expect(normalisePath('/')).toBe('/');
  });
});
