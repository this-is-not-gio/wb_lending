import { createElement, type ReactNode } from 'react';
import { ModuleOff, MODULE_DISABLED } from '@/components/admin/module-off';
import { ApiError } from '@/lib/api';

/** Wraps a server page: a `/problems/module-disabled` answer renders the notice instead of a generic error. */
export function withModuleOff<A extends unknown[]>(page: (...args: A) => Promise<ReactNode> | ReactNode) {
  return async (...args: A): Promise<ReactNode> => {
    try {
      return await page(...args);
    } catch (e) {
      if (e instanceof ApiError && e.problem.type === MODULE_DISABLED) return createElement(ModuleOff);
      throw e;
    }
  };
}
