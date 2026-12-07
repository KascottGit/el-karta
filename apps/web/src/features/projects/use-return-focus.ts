import { useCallback, useEffect, useRef } from 'react';

/**
 * Gives the focus back to an element once a form that replaced or hid it has closed: call
 * `returnFocus()` with the state change that closes the form, and the element is focused after
 * the render that shows it again.
 */
export function useReturnFocus<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const pending = useRef(false);
  useEffect(() => {
    if (!pending.current || !ref.current) return;
    pending.current = false;
    ref.current.focus();
  });
  const returnFocus = useCallback(() => {
    pending.current = true;
  }, []);
  return { ref, returnFocus };
}
