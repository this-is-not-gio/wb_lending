/** Optional modules and the route prefixes they own. New module routes go under the module's prefix. */
export const MODULE_KEYS = ['COLLECTIONS', 'EMAIL_INTAKE'] as const;
export type ModuleKey = (typeof MODULE_KEYS)[number];

export const MODULE_ROUTES: Record<ModuleKey, readonly string[]> = {
  COLLECTIONS: ['/collections'],
  EMAIL_INTAKE: ['/intake'],
};

/** Strips the query, collapses repeated slashes, drops a trailing slash and lower-cases (Express routes case-insensitively). */
export function normalisePath(url: string): string {
  const path = url.split('?')[0].split('#')[0].replace(/\/{2,}/g, '/').toLowerCase();
  const trimmed = path.length > 1 ? path.replace(/\/+$/, '') : path;
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

/** The module owning this path, matched segment-wise (`/collections` and `/collections/x`, not `/collections-x`). */
export function moduleForPath(url: string): ModuleKey | undefined {
  const path = normalisePath(url);
  return MODULE_KEYS.find((key) => MODULE_ROUTES[key].some((p) => path === p || path.startsWith(`${p}/`)));
}
