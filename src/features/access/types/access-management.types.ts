import type { AccessRole, AccessUser } from './access.types';

export type ConfirmState =
  | { type: 'set-active'; user: AccessUser; active: boolean }
  | { type: 'archive'; user: AccessUser }
  | { type: 'restore'; user: AccessUser }
  | { type: 'delete-role'; role: AccessRole };

