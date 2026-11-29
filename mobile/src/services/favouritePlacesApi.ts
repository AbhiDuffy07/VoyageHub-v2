import { api } from './api';
import type { PlaceSaved, SavedPlace, SavedPlaceList } from './backendTypes';

/** What the app knows about a catalogue place when it hearts it. */
export interface PlaceRef {
  citySlug: string;
  key: string;
  wikidataQid: string | null;
  name: string;
}

/**
 * The saved row for a catalogue place, if any: same city, then the same Wikidata QID (it survives the
 * catalogue renaming a key), else the same key (api-contract.md, favourite-places).
 */
export function findSavedPlace(rows: readonly SavedPlace[], place: PlaceRef): SavedPlace | undefined {
  const inCity = rows.filter(row => row.city_slug === place.citySlug);
  const byQid = place.wikidataQid ? inCity.find(row => row.wikidata_qid === place.wikidataQid) : undefined;
  return byQid ?? inCity.find(row => row.place_key === place.key);
}

function withoutPlace(rows: SavedPlace[], place: PlaceRef): SavedPlace[] {
  const match = findSavedPlace(rows, place);
  return match ? rows.filter(row => row !== match) : rows;
}

/** Saved places: GET / PUT / DELETE /v1/favourite-places. Hearts change at once and go back if the server refuses. */
export const favouritePlacesApi = api.injectEndpoints({
  endpoints: build => ({
    getFavouritePlaces: build.query<SavedPlace[], void>({
      query: () => '/v1/favourite-places',
      transformResponse: (data: SavedPlaceList) => data.places,
      providesTags: ['FavouritePlaces'],
    }),
    setFavouritePlace: build.mutation<PlaceSaved | null, { place: PlaceRef; favourite: boolean }>({
      query: ({ place, favourite }) => {
        if (favourite) {
          // Only the city and key: the server reads the name and QID from the catalogue itself.
          return { url: '/v1/favourite-places', method: 'PUT', body: { city_slug: place.citySlug, place_key: place.key } };
        }
        const params = new URLSearchParams({ city_slug: place.citySlug, place_key: place.key });
        if (place.wikidataQid) {
          params.set('wikidata_qid', place.wikidataQid); // also removes the place saved under an older key
        }
        return { url: `/v1/favourite-places?${params.toString()}`, method: 'DELETE' };
      },
      transformResponse: (data: PlaceSaved | { favourite: false }) => (data.favourite ? data : null),
      async onQueryStarted({ place, favourite }, { dispatch, queryFulfilled }) {
        const patch = dispatch(
          favouritePlacesApi.util.updateQueryData('getFavouritePlaces', undefined, rows => {
            const rest = withoutPlace(rows, place);
            if (!favourite) {
              return rest;
            }
            const optimistic: SavedPlace = {
              city_slug: place.citySlug,
              place_key: place.key,
              wikidata_qid: place.wikidataQid,
              place_name: place.name,
              created_at: new Date().toISOString(),
            };
            return [optimistic, ...rest];
          }),
        );
        let stored: PlaceSaved | null;
        try {
          stored = (await queryFulfilled).data;
        } catch {
          patch.undo(); // the error itself reaches the caller through the mutation result
          return;
        }
        if (stored) {
          // Reconcile with the row the server really keeps (its key can differ from the one sent).
          const answer = stored;
          dispatch(
            favouritePlacesApi.util.updateQueryData('getFavouritePlaces', undefined, rows =>
              rows.map(row =>
                row.city_slug === place.citySlug && row.place_key === place.key
                  ? { ...row, place_key: answer.place_key, wikidata_qid: answer.wikidata_qid }
                  : row,
              ),
            ),
          );
        }
      },
    }),
  }),
});

export const { useGetFavouritePlacesQuery, useSetFavouritePlaceMutation } = favouritePlacesApi;
