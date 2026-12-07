import { api, PLAN_TIMEOUT_MS } from './api';
import type {
  Deleted,
  Favourite,
  FavouriteList,
  FavouriteSet,
  PlanDraft,
  PlanDraftRequest,
  SavePlanRequest,
  TripCreated,
  TripDetail,
  TripPage,
  TripWeather,
} from './backendTypes';

// api-contract.md: `limit` is 1–50 (default 20).
const TRIPS_PAGE_SIZE = 20;

/** The backend endpoints the screens call (api-contract.md §3). All need the user's session. */
export const backendApi = api.injectEndpoints({
  endpoints: build => ({
    getFavourites: build.query<Favourite[], void>({
      query: () => '/v1/favourites',
      transformResponse: (data: FavouriteList) => data.favourites,
      providesTags: ['Favourites'],
    }),
    setFavourite: build.mutation<FavouriteSet, { slug: string; favourite: boolean }>({
      query: ({ slug, favourite }) => ({
        url: `/v1/favourites/${encodeURIComponent(slug)}`,
        method: favourite ? 'PUT' : 'DELETE',
      }),
      // A tap before the list has loaded has nothing to patch; refetching keeps the heart true either way.
      invalidatesTags: (_result, error) => (error ? [] : ['Favourites']),
      // The heart changes at once; if the server refuses, it goes back to how it was.
      async onQueryStarted({ slug, favourite }, { dispatch, queryFulfilled }) {
        const patch = dispatch(
          backendApi.util.updateQueryData('getFavourites', undefined, list => {
            const rest = list.filter(item => item.city_slug !== slug);
            return favourite ? [{ city_slug: slug, created_at: new Date().toISOString() }, ...rest] : rest;
          }),
        );
        try {
          await queryFulfilled;
        } catch {
          patch.undo(); // the error itself reaches the caller through the mutation result
        }
      },
    }),
    // A mutation, not a query: every tap is one request, and a draft is never cached or shared.
    createDraft: build.mutation<PlanDraft, PlanDraftRequest>({
      query: body => ({ url: '/v1/plans/draft', method: 'POST', body, timeout: PLAN_TIMEOUT_MS }),
    }),
    // The key stays the same for every retry of one draft, so a lost answer can't save the trip twice.
    savePlan: build.mutation<TripCreated, { body: SavePlanRequest; idempotencyKey: string }>({
      query: ({ body, idempotencyKey }) => ({
        url: '/v1/plans',
        method: 'POST',
        body,
        headers: { 'Idempotency-Key': idempotencyKey },
        timeout: PLAN_TIMEOUT_MS,
      }),
      invalidatesTags: (_result, error) => (error ? [] : ['Trips']),
    }),
    // My Trips: pages of TRIPS_PAGE_SIZE, newest first. The cursor is opaque: it is handed back exactly as received.
    getTrips: build.infiniteQuery<TripPage, void, string | null>({
      infiniteQueryOptions: {
        initialPageParam: null,
        getNextPageParam: lastPage => lastPage.next_cursor,
      },
      query: ({ pageParam }) =>
        pageParam === null
          ? `/v1/trips?limit=${TRIPS_PAGE_SIZE}`
          : `/v1/trips?limit=${TRIPS_PAGE_SIZE}&cursor=${encodeURIComponent(pageParam)}`,
      providesTags: [{ type: 'Trips', id: 'LIST' }],
    }),
    getTrip: build.query<TripDetail, string>({
      query: tripId => `/v1/trips/${encodeURIComponent(tripId)}`,
      providesTags: (_result, _error, tripId) => [{ type: 'Trips', id: tripId }],
    }),
    // Only the list is refreshed: the open trip page must not reload (and flash "no longer exists") while it closes.
    deleteTrip: build.mutation<Deleted, string>({
      query: tripId => ({ url: `/v1/trips/${encodeURIComponent(tripId)}`, method: 'DELETE' }),
      invalidatesTags: (_result, error) => (error ? [] : [{ type: 'Trips', id: 'LIST' }]),
    }),
    // Trip day tabs (api-contract.md GET /v1/weather). Cached per place and date list like any query.
    getWeather: build.query<TripWeather, { lat: number; lon: number; dates: readonly string[] }>({
      query: ({ lat, lon, dates }) => `/v1/weather?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&dates=${dates.join(',')}`,
    }),
    deleteAccount: build.mutation<Deleted, void>({
      query: () => ({ url: '/v1/me', method: 'DELETE', body: { confirm: 'DELETE' } }),
    }),
  }),
});

export const {
  useGetFavouritesQuery,
  useSetFavouriteMutation,
  useCreateDraftMutation,
  useSavePlanMutation,
  useGetTripQuery,
  useGetTripsInfiniteQuery,
  useDeleteTripMutation,
  useDeleteAccountMutation,
  useGetWeatherQuery,
} = backendApi;
