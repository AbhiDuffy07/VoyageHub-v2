// The place categories the catalogue publishes (voyagehub-catalogue config/categories.toml), in the order
// the app shows them. Display labels and icons live in features/catalogue/categoryDisplay.ts.

export const CATEGORY_IDS = [
  'beaches',
  'religious',
  'mountains',
  'castles_palaces',
  'nature',
  'parks_gardens',
  'museums',
  'historic_sites',
  'landmarks',
  'viewpoints',
  'markets',
  'adventure',
  'performing_arts',
  'entertainment',
] as const;

export type CategoryKey = (typeof CATEGORY_IDS)[number];

// The pipeline's config calls it "adventure"; the owner's list says "activities". Both mean the same category.
const ALIASES: Readonly<Record<string, CategoryKey>> = { activities: 'adventure' };

/** A catalogue category id, or undefined for anything this app does not know (never shown raw). */
export function readCategory(value: unknown): CategoryKey | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  return (CATEGORY_IDS as readonly string[]).includes(value) ? (value as CategoryKey) : ALIASES[value];
}
