import type { Id } from '@el-karta/core';
import { useMemo } from 'react';
import { useLinked, type LinkRole } from './use-linked';

/** Each device of the focus's set, with its role. */
export function useLinkRoles(): ReadonlyMap<Id, LinkRole> {
  const linked = useLinked();
  return useMemo(() => {
    const roles = new Map<Id, LinkRole>();
    if (!linked) return roles;
    const { focus, path, circuit, control } = linked.set;
    for (const id of control) roles.set(id, 'control');
    for (const id of circuit) roles.set(id, 'circuit');
    for (const id of path) roles.set(id, 'path');
    roles.set(focus, 'focus');
    return roles;
  }, [linked]);
}
