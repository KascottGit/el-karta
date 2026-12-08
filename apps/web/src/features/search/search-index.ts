import type { Model } from '@el-karta/core';
import type { TFunction } from 'i18next';
import { matchesTokens, tokenize } from './match';
import type { SearchEntry, SearchProvider } from './search-provider';

/** At most this many results are shown per group; the group still reports its full count. */
export const GROUP_LIMIT = 50;

interface Indexed {
  entry: SearchEntry;
  tokens: string[];
}

export interface SearchIndex {
  groups: { provider: SearchProvider; entries: Indexed[] }[];
}

export interface SearchGroup {
  provider: SearchProvider;
  entries: SearchEntry[];
  /** All matches, of which `entries` shows the first `GROUP_LIMIT`. */
  total: number;
}

export function buildSearchIndex(
  providers: readonly SearchProvider[],
  model: Model,
  t: TFunction,
): SearchIndex {
  return {
    groups: providers.map((provider) => ({
      provider,
      entries: (provider.entries?.(model, t) ?? []).map((entry) => ({
        entry,
        tokens: tokenize(entry.text),
      })),
    })),
  };
}

export function runSearch(
  index: SearchIndex,
  model: Model,
  query: string,
  t: TFunction,
): SearchGroup[] {
  const tokens = tokenize(query);
  if (tokens.length === 0) return [];
  const groups: SearchGroup[] = [];
  for (const { provider, entries } of index.groups) {
    const found = [
      ...(provider.query?.(model, query, t) ?? []),
      ...entries.filter((e) => matchesTokens(e.tokens, tokens)).map((e) => e.entry),
    ];
    if (found.length > 0)
      groups.push({ provider, entries: found.slice(0, GROUP_LIMIT), total: found.length });
  }
  return groups;
}

const cache = new WeakMap<Model, { providers: readonly SearchProvider[]; index: SearchIndex }>();

/** The index of `model`, built on first use and kept until the model changes. */
export function searchIndexFor(
  providers: readonly SearchProvider[],
  model: Model,
  t: TFunction,
): SearchIndex {
  const hit = cache.get(model);
  if (hit?.providers === providers) return hit.index;
  const index = buildSearchIndex(providers, model, t);
  cache.set(model, { providers, index });
  return index;
}
