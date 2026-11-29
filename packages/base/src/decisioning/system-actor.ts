import { AuthUser, Role } from '@wb-lending/core';

/** Seeded non-login actor that owns automated status changes in activity history. */
export const SYSTEM_ACTOR_ID = '00000000-0000-4000-8000-000000000000';

export const SYSTEM_ACTOR: AuthUser = { id: SYSTEM_ACTOR_ID, name: 'Decision engine', role: Role.SYSTEM };
