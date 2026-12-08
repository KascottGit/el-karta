/** Letters and digits of any script, so å ä ö stay letters and are never folded to a o. */
const TOKEN = /[\p{L}\p{N}]+/gu;

/** Lower-cased words of `text`. */
export const tokenize = (text: string): string[] => text.toLowerCase().match(TOKEN) ?? [];

/** Every query token must be a prefix of some token of the entry. An empty query matches nothing. */
export function matchesTokens(entryTokens: readonly string[], queryTokens: readonly string[]) {
  return (
    queryTokens.length > 0 &&
    queryTokens.every((q) => entryTokens.some((token) => token.startsWith(q)))
  );
}
