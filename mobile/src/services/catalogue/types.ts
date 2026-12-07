// The published catalogue files (schema version 1), as the app uses them. The contract is the
// pipeline repo's schemas/city.schema.json and schemas/index.schema.json; fields the app does not
// read yet (time zone, days, block costs, place summaries) are left out on purpose.

import type { CategoryKey } from './categories';

export type Tier = 'plannable' | 'browse_only' | 'not_ready';

export interface Credit {
  author: string | null;
  licence: string;
  /** The licence text, always https. Null for public domain, or when the file has none. */
  licence_url: string | null;
  attribution: string;
  /** Always https (checked when the file is read). */
  source_url: string;
}

export interface Photo {
  /** Always https (checked when the file is read). */
  thumb_url: string;
  width: number | null;
  height: number | null;
  credit: Credit;
  /** A city hero borrowed from one of its places names that place. */
  caption: string | null;
}

export interface CreditedText {
  text: string;
  credit: Credit;
}

export interface IndexCity {
  slug: string;
  title: string;
  country_iso: string | null;
  /** "India". Optional in the catalogue until the pipeline publishes it. */
  country_name: string | null;
  tier: Tier;
  hero: Photo | null;
  /** The city's centre, both or neither (the published index has them for almost every city). */
  lat: number | null;
  long: number | null;
}

export interface Place {
  key: string;
  /** Raw catalogue name; may still carry wiki markup (see interimCategory.cleanName). */
  name: string;
  /** Wikivoyage listing kind: "see", "do", "eat"… Null when the file has none. */
  kind: string | null;
  /** Real coordinates, both or neither: a place without them is a card, never a map pin. */
  lat: number | null;
  long: number | null;
  photo: Photo | null;
  /**
   * The catalogue's category. undefined: the file has no such field (or an id this app doesn't know), so the
   * app sorts the place itself (interimCategory). null: the catalogue says the place has no category.
   */
  category?: CategoryKey | null;
  /** A second category the place also belongs to (a palace with a museum inside); null when none. */
  category_secondary?: CategoryKey | null;
}

export interface Block {
  id: string;
  slot: string;
  /** The block's length; null when the file has none (the planner skips such a block). */
  minutes: number | null;
  title: string | null;
  intro: string | null;
  stops: { name: string }[];
}

export interface PriceBand {
  kind: string;
  group: string;
  currency: string;
  low_minor: number;
  high_minor: number;
  n_prices: number | null;
}

export interface RideApp {
  name: string;
  /** Always https (checked when the file is read). */
  url: string;
}

export interface GettingAround {
  excerpt: CreditedText | null;
  ride_apps: { apps: RideApp[]; note: string } | null;
}

export interface CityFile {
  slug: string;
  title: string;
  country_iso: string | null;
  country_name: string | null;
  tier: Tier;
  summary: CreditedText | null;
  hero: Photo | null;
  getting_around: GettingAround;
  places: Place[];
  blocks: Block[];
  price_bands: PriceBand[];
}
