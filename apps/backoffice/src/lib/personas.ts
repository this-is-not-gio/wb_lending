import { ROLE_LABELS, type DemoStaff } from './config';
import { initials } from './initials';

export interface PersonaView {
  initials: string;
  roleLabel: string;
  blurb: string;
  limitLabel?: string;
}

/** Display data for a login card. `limitLabel` is display-only; the backend enforces the real limit. */
export function personaView(staff: DemoStaff): PersonaView {
  return {
    initials: initials(staff.name),
    roleLabel: ROLE_LABELS[staff.role] ?? staff.role,
    blurb: staff.blurb,
    ...(staff.limitLabel ? { limitLabel: staff.limitLabel } : {}),
  };
}
