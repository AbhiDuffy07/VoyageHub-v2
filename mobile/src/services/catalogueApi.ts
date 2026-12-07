import { createApi, fetchBaseQuery, type FetchBaseQueryError } from '@reduxjs/toolkit/query/react';
import { config } from '../config';
import type { CityFile, IndexCity } from './catalogue/types';
import { CatalogueFormatError, parseCity, parseIndex, SLUG } from './catalogue/validate';

// A city file can be ~900 KB, so the limit allows a slow mobile connection.
const TIMEOUT_MS = 30_000;
const INDEX_CACHE_SECONDS = 60 * 60;
const CITY_CACHE_SECONDS = 10 * 60;

// The index is 189 small files. Fetching them all at once keeps the phone's network queue and JS thread busy
// for many seconds, exactly when the first taps (hearts) happen; a few at a time leaves room for those.
const SHARD_CONCURRENCY = 6;

type Result<T> = { data: T } | { error: FetchBaseQueryError };

/** Like Promise.all(items.map(task)), but with at most `limit` tasks running at once. Keeps the order. */
async function mapWithLimit<T, R>(items: readonly T[], limit: number, task: (item: T) => R | PromiseLike<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function worker(): Promise<void> {
    while (next < items.length) {
      const i = next++;
      results[i] = await task(items[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

function formatError(error: unknown): { error: FetchBaseQueryError } {
  return { error: { status: 'CUSTOM_ERROR', error: error instanceof Error ? error.message : 'unreadable catalogue file' } };
}

type CatalogueBaseQuery = (path: string) => PromiseLike<{ data?: unknown; error?: FetchBaseQueryError }> | { data?: unknown; error?: FetchBaseQueryError };

async function fetchCity(slug: string, baseQuery: CatalogueBaseQuery): Promise<Result<CityFile>> {
  if (!SLUG.test(slug)) {
    return { error: { status: 404, data: null } }; // not a catalogue slug, so no such city
  }
  const result = await baseQuery(`v1/cities/${slug}.json`);
  if (result.error) {
    return { error: result.error };
  }
  if (typeof result.data === 'string') {
    // Cloudflare Pages answers a missing file with 200 and the site's HTML landing page.
    return { error: { status: 404, data: null } };
  }
  try {
    return { data: parseCity(result.data, slug) };
  } catch (error) {
    return formatError(error);
  }
}

export interface FeaturedCities {
  /** In the order asked for. */
  cities: CityFile[];
  /** Slugs that did not load (unpublished, unreadable or offline); the screen shows the rest. */
  missing: string[];
}

/**
 * The public static catalogue (Cloudflare Pages). Its own API, separate from the backend one, so the
 * user's sign-in token is never sent here. Files are read only when a screen needs them, then cached.
 */
export const catalogueApi = createApi({
  reducerPath: 'catalogue',
  // 'content-type': a non-JSON answer (an HTML error page) comes back as text instead of a parsing error.
  baseQuery: fetchBaseQuery({ baseUrl: config.catalogueBaseUrl, timeout: TIMEOUT_MS, responseHandler: 'content-type' }),
  endpoints: build => ({
    getCities: build.query<IndexCity[], void>({
      keepUnusedDataFor: INDEX_CACHE_SECONDS,
      async queryFn(_arg, _api, _extra, baseQuery): Promise<Result<IndexCity[]>> {
        const top = await baseQuery('v1/index.json');
        if (top.error) {
          return { error: top.error };
        }
        try {
          const index = parseIndex(top.data);
          if (index.kind === 'cities') {
            return { data: index.cities };
          }
          // shortcut: search needs every city, so all shards load at once; load per country if the world index gets large.
          const shards = await mapWithLimit(index.files, SHARD_CONCURRENCY, file => baseQuery(file));
          const failed = shards.find(shard => shard.error);
          if (failed?.error) {
            return { error: failed.error };
          }
          const cities = shards.flatMap(shard => {
            const part = parseIndex(shard.data);
            if (part.kind !== 'cities') {
              throw new CatalogueFormatError('an index shard points to more shards'); // never silently hide it
            }
            return part.cities;
          });
          // A city in two shards would show twice (and break list keys): keep the first.
          const seen = new Set<string>();
          const unique = cities.filter(city => {
            if (seen.has(city.slug)) {
              return false;
            }
            seen.add(city.slug);
            return true;
          });
          return { data: unique };
        } catch (error) {
          return formatError(error);
        }
      },
    }),
    getCity: build.query<CityFile, string>({
      keepUnusedDataFor: CITY_CACHE_SECONDS,
      queryFn: (slug, _api, _extra, baseQuery) => fetchCity(slug, baseQuery),
    }),
    // Home and Explore: the featured cities, all at once (about 163 KB gzipped for 12). One city failing
    // doesn't hide the others; nothing loading at all is an error, so the screen can offer a retry.
    getFeaturedCities: build.query<FeaturedCities, readonly string[]>({
      keepUnusedDataFor: CITY_CACHE_SECONDS,
      async queryFn(slugs, _api, _extra, baseQuery): Promise<Result<FeaturedCities>> {
        const results = await Promise.all(slugs.map(slug => fetchCity(slug, baseQuery)));
        const cities = results.flatMap(result => ('data' in result ? [result.data] : []));
        const missing = slugs.filter((_slug, i) => 'error' in results[i]);
        const firstError = results.find(result => 'error' in result);
        if (cities.length === 0 && firstError && 'error' in firstError) {
          return { error: firstError.error };
        }
        return { data: { cities, missing } };
      },
    }),
  }),
});

export const { useGetCitiesQuery, useGetCityQuery, useGetFeaturedCitiesQuery } = catalogueApi;

export function isNotFound(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'status' in error && error.status === 404;
}
