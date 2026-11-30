import { Injectable } from '@nestjs/common';

/** One simulated adapter the tenant administrator can switch. Additive: other modules may register more. */
export interface AdapterDescriptor {
  key: string;
  category: string;
  /** Provider label shown in the console (always a simulator here). */
  label: string;
  /** What the system does while the adapter is unavailable. */
  fallback: string;
  /** Banner text shown while the adapter is not NORMAL. */
  banner: string;
  /** Sort position in the console. */
  order: number;
  modesAllowed: readonly string[];
  getMode(): string;
  setMode(mode: string): void;
}

@Injectable()
export class IntegrationRegistry {
  private readonly adapters = new Map<string, AdapterDescriptor>();

  register(descriptor: AdapterDescriptor): void {
    this.adapters.set(descriptor.key, descriptor);
  }

  get(key: string): AdapterDescriptor | undefined {
    return this.adapters.get(key);
  }

  list(): AdapterDescriptor[] {
    return [...this.adapters.values()].sort((a, b) => a.order - b.order);
  }

  keys(): string[] {
    return this.list().map((a) => a.key);
  }
}
