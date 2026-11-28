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
} from './backendTypes';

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
    getTrip: build.query<TripDetail, string>({
      query: tripId => `/v1/trips/${encodeURIComponent(tripId)}`,
      providesTags: (_result, _error, tripId) => [{ type: 'Trips', id: tripId }],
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
  useDeleteAccountMutation,
} = backendApi;
