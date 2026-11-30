import { homeFor } from './nav';
import type { Role } from './types';

/** Where a role lands after sign-in (and when it opens the root path). */
export function homePath(role: Role): string {
  return homeFor(role);
}
