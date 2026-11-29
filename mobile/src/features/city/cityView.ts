import type { CategoryKey } from '../../services/catalogue/categories';
import type { CityFile, Credit, Photo } from '../../services/catalogue/types';
import type { CategoryFilter } from '../catalogue/CategoryChips';
import { CATEGORY_ORDER, cityPlaces } from '../catalogue/showcase';
import type { ShowcasePlace } from '../catalogue/showcasePlaces';

const THUMBS = 3;
const TOP_CATEGORIES = 2;

export interface CityHero {
  photo: Photo;
  /** What the photo shows, for its credit and screen readers. */
  name: string;
}

export interface OverviewRow {
  key: CategoryKey;
  /** The places shown in the row: by main category, without the hero or the thumbnails. */
  places: ShowcasePlace[];
  /** The full count behind the row's "›" (the same number as its Attractions chip). */
  count: number;
}

export interface CityView {
  /** Every place the app shows for this city: the Attractions "All" grid. */
  places: ShowcasePlace[];
  /** The one place count: info bar = gallery tile = "All" chip = Home's city card. */
  placeCount: number;
  hero: CityHero | null;
  thumbs: ShowcasePlace[];
  /** For the info bar ("Most: museums, landmarks"), by main category. */
  topCategories: CategoryKey[];
  /** Places per category, main or secondary. Only categories with places are in it. */
  categoryCounts: Map<CategoryKey, number>;
  /** Categories with places, in the app's order: the Attractions chips. */
  categories: CategoryKey[];
  overviewRows: OverviewRow[];
}

/** A place belongs to a chip by its main or its secondary category. */
export function inCategory(place: ShowcasePlace, filter: CategoryFilter): boolean {
  return filter === 'all' || place.category === filter || place.secondaryCategory === filter;
}

function heroOf(file: CityFile, hero: ShowcasePlace | null, shown: ShowcasePlace[]): CityHero | null {
  if (hero) {
    return { photo: hero.photo, name: hero.name };
  }
  if (file.hero) {
    return { photo: file.hero, name: file.hero.caption ?? file.title };
  }
  return shown[0] ? { photo: shown[0].photo, name: shown[0].name } : null;
}

export function buildCityView(file: CityFile): CityView {
  const { shown, hero } = cityPlaces(file);
  const cityHero = heroOf(file, hero, shown);
  // DESIGN.md: no place twice on one screen, gallery thumbnails included.
  const thumbs = shown.filter(p => p.key !== hero?.key && p.photo.thumb_url !== cityHero?.photo.thumb_url).slice(0, THUMBS);
  const onTop = new Set([hero?.key, ...thumbs.map(p => p.key)]);

  const categoryCounts = new Map<CategoryKey, number>();
  const mainCounts = new Map<CategoryKey, number>();
  for (const place of shown) {
    mainCounts.set(place.category, (mainCounts.get(place.category) ?? 0) + 1);
    for (const key of new Set([place.category, place.secondaryCategory])) {
      if (key) {
        categoryCounts.set(key, (categoryCounts.get(key) ?? 0) + 1);
      }
    }
  }
  const categories = CATEGORY_ORDER.filter(key => categoryCounts.has(key));
  // Ties keep the app's category order (sort is stable).
  const topCategories = CATEGORY_ORDER.filter(key => mainCounts.has(key))
    .sort((a, b) => (mainCounts.get(b) ?? 0) - (mainCounts.get(a) ?? 0))
    .slice(0, TOP_CATEGORIES);
  const overviewRows = categories
    .map(key => ({ key, places: shown.filter(p => p.category === key && !onTop.has(p.key)), count: categoryCounts.get(key) ?? 0 }))
    .filter(row => row.places.length > 0);

  return { places: shown, placeCount: shown.length, hero: cityHero, thumbs, topCategories, categoryCounts, categories, overviewRows };
}

/** Source text as people read it: "105.4 km2" → "105.4 km²". Only after a number, so names are left alone. */
export function readableText(text: string): string {
  return text.replace(/(\d\s?(?:sq\s)?)(km|mi|m)2\b/g, '$1$2²');
}

/** "Based on Wikipedia · CC BY-SA 4.0"; any other source keeps its full attribution. */
export function creditLine(credit: Credit): string {
  const host = /^https:\/\/([^/?#]+)/.exec(credit.source_url)?.[1] ?? '';
  if (/(^|\.)wikipedia\.org$/.test(host)) {
    return `Based on Wikipedia · ${credit.licence}`;
  }
  if (/(^|\.)wikivoyage\.org$/.test(host)) {
    return `Based on Wikivoyage · ${credit.licence}`;
  }
  return credit.attribution;
}
