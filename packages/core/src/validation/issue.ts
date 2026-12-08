import type { Id } from '../schemas/index.ts';

/** `info` is a hint about something often left undone on purpose, never a fault. */
export type IssueSeverity = 'error' | 'warning' | 'info';

/** `code` doubles as the i18n key suffix (`issues.<code>`); `params` fill the message. */
export interface Issue {
  code: string;
  severity: IssueSeverity;
  ids: Id[];
  floorId?: Id;
  params?: Record<string, string | number>;
}
