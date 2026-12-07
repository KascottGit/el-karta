import { useCallback, useSyncExternalStore } from 'react';

/** Tailwind's `md` breakpoint: below it the editor uses the phone layout (ADR 0012). */
export const DESKTOP_QUERY = '(min-width: 48rem)';

const queries = new Map<string, MediaQueryList>();
const media = (query: string) => {
  if (typeof window === 'undefined' || !('matchMedia' in window)) return null;
  let list = queries.get(query);
  if (!list) {
    list = window.matchMedia(query);
    queries.set(query, list);
  }
  return list;
};

/** Whether a CSS media query matches, following it live. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const m = media(query);
      m?.addEventListener('change', onChange);
      return () => m?.removeEventListener('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => media(query)?.matches ?? false,
    () => false,
  );
}

/** `md` and wider: the top toolbar and the floating panel instead of the bottom toolbar and sheet. */
export const useIsDesktop = () => useMediaQuery(DESKTOP_QUERY);
