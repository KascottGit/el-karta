/** Route `handle` data read by the app layout. */
export interface RouteHandle {
  /** The page fills the whole screen: no app header, footer or page padding (the editor, ADR 0012). */
  fullBleed?: boolean;
}

export const isFullBleed = (handle: unknown): boolean =>
  typeof handle === 'object' && handle !== null && (handle as RouteHandle).fullBleed === true;
