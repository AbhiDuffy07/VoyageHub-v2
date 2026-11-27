// Response shapes of the backend (/v1), as the app reads them. Mirrors the Pydantic models in
// backend/app/routers/favourites.py and account.py; the server validates every response against them.
// Fields the app does not read yet are left out; unknown fields are ignored (api-contract.md §6).

export interface Favourite {
  city_slug: string;
  created_at: string;
}

export interface FavouriteList {
  favourites: Favourite[];
}

export interface FavouriteSet {
  city_slug: string;
  favourite: boolean;
}

export interface Deleted {
  deleted: boolean;
}
