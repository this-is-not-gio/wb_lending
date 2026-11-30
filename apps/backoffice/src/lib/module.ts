import { createElement, type ReactNode } from 'react';
import { ModuleOff, MODULE_DISABLED } from '@/components/admin/module-off';

/**
 * Wraps a server page: an API answer of `/problems/module-disabled` (an ApiError carrying the problem) renders the
 * notice instead of a generic error. Matches the problem structurally so the page needs no import of the API client.
 */
export function withModuleOff<A extends unknown[]>(page: (...args: A) => Promise<ReactNode> | ReactNode) {
  return async (...args: A): Promise<ReactNode> => {
    try {
      return await page(...args);
    } catch (e) {
      if ((e as { problem?: { type?: string } } | null)?.problem?.type === MODULE_DISABLED) return createElement(ModuleOff);
      throw e;
    }
  };
}
