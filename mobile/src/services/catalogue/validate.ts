import type {
  Block,
  CityFile,
  Credit,
  CreditedText,
  GettingAround,
  IndexCity,
  Photo,
  Place,
  PriceBand,
  RideApp,
  Tier,
} from './types';
import { readCategory } from './categories';

// The catalogue is our own pipeline's output, but it reaches the app over the network: everything is
// checked here before a screen sees it. A broken file throws; a broken item inside a list is dropped;
// a link that is not https is dropped, so the app never opens or loads anything else.

export class CatalogueFormatError extends Error {}

type Json = Record<string, unknown>;

const SCHEMA_VERSION = 1;
export const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const SHARD_FILE = /^\/?(v1\/index\/[a-z0-9]+(-[a-z0-9]+)*\.json)$/;
// The pipeline hotlinks Commons photos from these hosts only; anything else could track users by IP.
const PHOTO_URL = /^https:\/\/(thumb|upload)\.wikimedia\.org\/\S*$/i;
const CURRENCY = /^[A-Z]{3}$/;
const TIERS: readonly Tier[] = ['plannable', 'browse_only', 'not_ready'];

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
const textOrNull = (value: unknown): string | null => (isText(value) ? value : null);
const numberOrNull = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const isMinor = (value: unknown): value is number => Number.isSafeInteger(value);
const isTier = (value: unknown): value is Tier => TIERS.includes(value as Tier);

/** https with a plain host name: no "user@" part, which could show one site's name and open another. */
export function isHttpsUrl(value: unknown): value is string {
  return typeof value === 'string' && /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?([/?#]\S*)?$/i.test(value);
}

/** Keeps the good items of a list; a value that is not a list gives an empty one. */
function each<T>(value: unknown, read: (item: unknown) => T | null): T[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map(read).filter((item): item is T => item !== null);
}

function requireFile(raw: unknown, what: string): Json {
  if (!isObject(raw)) {
    throw new CatalogueFormatError(`${what} is not a JSON object`);
  }
  if (raw.schema_version !== SCHEMA_VERSION) {
    throw new CatalogueFormatError(`${what} has schema version ${String(raw.schema_version)}, expected ${SCHEMA_VERSION}`);
  }
  return raw;
}

// The catalogue still has a few "http://creativecommons.org/..." links; that site serves https, so they are upgraded.
const CREATIVE_COMMONS_HTTP = /^http:\/\/((www\.)?creativecommons\.org\/)/i;

/** A licence link the app may open: https only. A bad link is dropped (the licence name still shows, as text). */
function readLicenceUrl(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const url = value.replace(CREATIVE_COMMONS_HTTP, 'https://$1');
  return isHttpsUrl(url) ? url : null;
}

function readCredit(raw: unknown): Credit | null {
  if (!isObject(raw) || !isText(raw.licence) || !isText(raw.attribution) || !isHttpsUrl(raw.source_url)) {
    return null;
  }
  return {
    author: textOrNull(raw.author),
    licence: raw.licence,
    licence_url: readLicenceUrl(raw.licence_url),
    attribution: raw.attribution,
    source_url: raw.source_url,
  };
}

function readPhoto(raw: unknown): Photo | null {
  if (!isObject(raw) || typeof raw.thumb_url !== 'string' || !PHOTO_URL.test(raw.thumb_url)) {
    return null;
  }
  const credit = readCredit(raw.credit);
  if (!credit) {
    return null; // never shown without its credit
  }
  return {
    thumb_url: raw.thumb_url,
    width: numberOrNull(raw.width),
    height: numberOrNull(raw.height),
    credit,
    caption: textOrNull(raw.caption),
  };
}

function readCreditedText(raw: unknown): CreditedText | null {
  if (!isObject(raw) || !isText(raw.text)) {
    return null;
  }
  const credit = readCredit(raw.credit);
  return credit ? { text: raw.text, credit } : null;
}

function readIndexCity(raw: unknown): IndexCity | null {
  if (!isObject(raw) || typeof raw.slug !== 'string' || !SLUG.test(raw.slug) || !isText(raw.title) || !isTier(raw.tier)) {
    return null;
  }
  const { lat, long } = readCoordinates(raw.lat, raw.long);
  return { slug: raw.slug, title: raw.title, country_iso: textOrNull(raw.country_iso), country_name: textOrNull(raw.country_name), tier: raw.tier, hero: readPhoto(raw.hero), lat, long };
}

export type ParsedIndex = { kind: 'cities'; cities: IndexCity[] } | { kind: 'shards'; files: string[] };

/** index.json (and each shard file): either the cities, or the shard files that hold them. */
export function parseIndex(raw: unknown): ParsedIndex {
  const file = requireFile(raw, 'index.json');
  if (Array.isArray(file.cities)) {
    return { kind: 'cities', cities: each(file.cities, readIndexCity) };
  }
  if (Array.isArray(file.shards)) {
    const files = file.shards.map(shard => {
      const match = isObject(shard) && typeof shard.file === 'string' ? SHARD_FILE.exec(shard.file) : null;
      if (!match) {
        // A shard we cannot load would silently hide a whole country, so this fails the index.
        throw new CatalogueFormatError('index shard path is not a catalogue index file');
      }
      return match[1];
    });
    return { kind: 'shards', files };
  }
  throw new CatalogueFormatError('index.json has neither cities nor shards');
}

const MAX_LATITUDE = 90;
const MAX_LONGITUDE = 180;

/** Both coordinates, each a finite number on Earth, or neither. */
function readCoordinates(lat: unknown, long: unknown): { lat: number | null; long: number | null } {
  const la = numberOrNull(lat);
  const lo = numberOrNull(long);
  if (la === null || lo === null || Math.abs(la) > MAX_LATITUDE || Math.abs(lo) > MAX_LONGITUDE) {
    return { lat: null, long: null };
  }
  return { lat: la, long: lo };
}

function readPlace(raw: unknown): Place | null {
  if (!isObject(raw) || !isText(raw.key) || !isText(raw.name)) {
    return null;
  }
  return {
    key: raw.key,
    name: raw.name,
    kind: textOrNull(raw.kind),
    ...readCoordinates(raw.lat, raw.long),
    photo: readPhoto(raw.photo),
    // A published null is a real answer ("no category"); a missing field or an unknown id is not, so the app decides.
    category: raw.category === null ? null : readCategory(raw.category),
    category_secondary: readCategory(raw.category_secondary) ?? null,
  };
}

function readBlock(raw: unknown): Block | null {
  if (!isObject(raw) || !isText(raw.id) || !isText(raw.slot)) {
    return null;
  }
  const stops = each(raw.stops, stop => (isObject(stop) && isText(stop.name) ? { name: stop.name } : null));
  const minutes = typeof raw.minutes === 'number' && Number.isFinite(raw.minutes) && raw.minutes > 0 ? raw.minutes : null;
  return { id: raw.id, slot: raw.slot, minutes, title: textOrNull(raw.title), intro: textOrNull(raw.intro), stops };
}

function readPriceBand(raw: unknown): PriceBand | null {
  if (
    !isObject(raw) ||
    !isText(raw.kind) ||
    !isText(raw.group) ||
    typeof raw.currency !== 'string' ||
    !CURRENCY.test(raw.currency) ||
    !isMinor(raw.low_minor) ||
    !isMinor(raw.high_minor) ||
    raw.low_minor < 0 ||
    raw.high_minor < raw.low_minor
  ) {
    return null; // a band without a whole, ordered range is not shown at all
  }
  return {
    kind: raw.kind,
    group: raw.group,
    currency: raw.currency,
    low_minor: raw.low_minor,
    high_minor: raw.high_minor,
    n_prices: isMinor(raw.n_prices) ? raw.n_prices : null,
  };
}

function readRideApp(raw: unknown): RideApp | null {
  return isObject(raw) && isText(raw.name) && isHttpsUrl(raw.url) ? { name: raw.name, url: raw.url } : null;
}

function readGettingAround(raw: unknown): GettingAround {
  if (!isObject(raw)) {
    return { excerpt: null, ride_apps: null };
  }
  const rides = isObject(raw.ride_apps) ? raw.ride_apps : null;
  const apps = rides ? each(rides.apps, readRideApp) : [];
  return {
    excerpt: readCreditedText(raw.excerpt),
    ride_apps: rides && apps.length > 0 ? { apps, note: textOrNull(rides.note) ?? '' } : null,
  };
}

/** cities/<slug>.json. Throws if the file is not the city that was asked for. */
export function parseCity(raw: unknown, slug: string): CityFile {
  const file = requireFile(raw, `cities/${slug}.json`);
  if (file.slug !== slug) {
    throw new CatalogueFormatError(`city file slug ${String(file.slug)} does not match ${slug}`);
  }
  if (!isText(file.title) || !isTier(file.tier)) {
    throw new CatalogueFormatError(`cities/${slug}.json has no title or no valid tier`);
  }
  return {
    slug,
    title: file.title,
    country_iso: textOrNull(file.country_iso),
    country_name: textOrNull(file.country_name),
    tier: file.tier,
    summary: readCreditedText(file.summary),
    hero: readPhoto(file.hero),
    getting_around: readGettingAround(file.getting_around),
    places: each(file.places, readPlace),
    blocks: each(file.blocks, readBlock),
    price_bands: each(file.price_bands, readPriceBand),
  };
}
