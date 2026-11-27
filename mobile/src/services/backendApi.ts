import { api } from './api';
import type { Deleted, Favourite, FavouriteList, FavouriteSet } from './backendTypes';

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
    deleteAccount: build.mutation<Deleted, void>({
      query: () => ({ url: '/v1/me', method: 'DELETE', body: { confirm: 'DELETE' } }),
    }),
  }),
});

export const { useGetFavouritesQuery, useSetFavouriteMutation, useDeleteAccountMutation } = backendApi;
