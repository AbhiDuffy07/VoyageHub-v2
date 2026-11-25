import { createApi, fetchBaseQuery, type FetchBaseQueryError } from '@reduxjs/toolkit/query/react';
import { config } from '../config';
import type { CityFile, IndexCity } from './catalogue/types';
import { CatalogueFormatError, parseCity, parseIndex, SLUG } from './catalogue/validate';

// A city file can be ~900 KB, so the limit allows a slow mobile connection.
const TIMEOUT_MS = 30_000;
const INDEX_CACHE_SECONDS = 60 * 60;
const CITY_CACHE_SECONDS = 10 * 60;

type Result<T> = { data: T } | { error: FetchBaseQueryError };

function formatError(error: unknown): { error: FetchBaseQueryError } {
  return { error: { status: 'CUSTOM_ERROR', error: error instanceof Error ? error.message : 'unreadable catalogue file' } };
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
          const shards = await Promise.all(index.files.map(file => baseQuery(file)));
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
      async queryFn(slug, _api, _extra, baseQuery): Promise<Result<CityFile>> {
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
      },
    }),
  }),
});

export const { useGetCitiesQuery, useGetCityQuery } = catalogueApi;

export function isNotFound(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'status' in error && error.status === 404;
}
