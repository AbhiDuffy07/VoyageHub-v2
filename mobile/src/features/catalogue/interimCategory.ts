// TEMPORARY: replace with the catalogue's per-place category field (DESIGN.md follow-up 2) once the pipeline
// publishes one. Until then places are sorted by keywords in their real names, ported from the mockups'
// owner-reviewed rules (_design-mockups-v2/scripts/fetch_data.py, 2026-11-28). Summaries are not used: they misfile places.

export type CategoryKey = 'landmarks' | 'beaches' | 'mountains' | 'nature' | 'temples' | 'forts' | 'museums' | 'markets' | 'adventure';

export const CATEGORY_LABELS: Record<CategoryKey, string> = {
  landmarks: 'Landmarks',
  beaches: 'Beaches & islands',
  mountains: 'Mountains & hikes',
  // Interim name until Track 3 finalises categories.
  nature: 'Nature & parks',
  temples: 'Temples & sacred sites',
  forts: 'Forts & palaces',
  museums: 'Museums & art',
  markets: 'Markets & food',
  adventure: 'Adventure & water sports',
};

// JavaScript's \b only knows ASCII letters, so names are folded to ASCII first ("Église" -> "eglise").
const FOLD: Record<string, string> = {
  à: 'a', á: 'a', â: 'a', ä: 'a', ã: 'a', å: 'a', ç: 'c', è: 'e', é: 'e', ê: 'e', ë: 'e', ì: 'i', í: 'i', î: 'i', ï: 'i',
  ñ: 'n', ò: 'o', ó: 'o', ô: 'o', ö: 'o', õ: 'o', ù: 'u', ú: 'u', û: 'u', ü: 'u', ý: 'y', ÿ: 'y', œ: 'oe', æ: 'ae', ß: 'ss',
  '’': "'",
};
const fold = (text: string): string => text.toLowerCase().replace(/[^ -~]/g, ch => FOLD[ch] ?? ch); // anything outside printable ASCII

// Owner fixes by name (folded): checked before the keyword rules.
const OVERRIDES: [string, CategoryKey][] = [
  ['fushimi inari', 'temples'],
  ['galtaji', 'temples'],
  ['galta ji', 'temples'],
  ["trajan's markets", 'landmarks'], // ancient ruins, not a food market
  ['mercat del born', 'landmarks'], // cultural centre in an old market hall
  ['studio park', 'landmarks'],
  ['notre-dame', 'temples'],
  ['notre dame', 'temples'],
  ['sacre-coeur', 'temples'],
  ['chapel bridge', 'landmarks'], // Lucerne's covered bridge, not a chapel
];

// First match wins. Beaches come first: "Fort Kochi Beach" is a beach.
const RULES: [CategoryKey, RegExp][] = [
  ['beaches', /\b(beach|island|islands|lagoon|grotto)\b/],
  ['forts', /\b(fort|forts|palace|palais|palazzo|castle|mahal|citadel|haveli|chateau|qila)\b/],
  [
    'temples',
    /\b(temple|mosque|church|cathedral|monastery|shrine|basilica|gompa|dargah|mandir|ghat|ghats|synagogue|chapel|stupa|gurudwara|abbey|ji|cami|camii|taisha|jingu|dera|masjid|pura|eglise|mosquee|kirche|chiesa|duomo|igreja)\b/,
  ],
  ['museums', /\b(museum|museo|musee|gallery|galleria)\b/],
  ['markets', /\b(market|bazaar|bazar|souk|mercato|mercat|marche)\b/],
  ['adventure', /\b(ropeway|cable car|skycab|kayak|rafting|diving|surf|paragliding|zipline|cruise|aero car)\b/],
  ['mountains', /\b(mount|mountain|peak|glacier|summit|ridge|kangri|loaf|corcovado)\b/],
  [
    'nature',
    /\b(waterfall|falls|lake|lago|garden|gardens|park|forest|botanical|backwater|backwaters|wildlife|zoo|zoological|bamboo|jardin|parc|parque|bois|giardino|giardini)\b/,
  ],
];

// "Hill" or "trail" means a mountain only in a real mountain town, not a city park.
const MOUNTAIN_TOWNS = new Set(['darjeeling', 'leh', 'lucerne', 'aguas-calientes', 'queenstown-new-zealand', 'banff']);
const MOUNTAIN_TOWN_WORDS = /\b(hill|valley|viewpoint|trek|trail)\b/;

const EXCLUDE_NAME = /madame tussaud|sea life|cr7|stadium|stadion|arena|super dome|tennis cent|metro|station|airport|mall\b/;
const EXCLUDE_FILE = /(^|[_\-\s.(:])(sign|signs|signboard|plaque|map|board|logo|poster|plan)([_\-\s.)]|$)/;
const NOT_FOR_CARDS = /cemetery|cimetiere|zoo\b|zoologic|aquarium|studio park|sea life|marijuana|erotica|bird kingdom/;

/** "[[Paris/7th#Q1|Eiffel Tower]]" -> "Eiffel Tower": the catalogue still carries some wiki markup in names. */
export function cleanName(raw: string): string {
  const name = raw
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/''/g, '')
    .trim();
  // "[[Paris/Louvre]]" leaves "Paris/Louvre": a link path, so keep its last part. "Bar / Café" has spaces: a real name.
  const last = name.split('/').pop() ?? name;
  return (name.includes('/') && !last.includes(' ') ? last : name).replace(/\s+/g, ' ');
}

/** The interim category of a place, from its name and catalogue kind; null when nothing fits. */
export function categorise(name: string, kind: string, citySlug: string): CategoryKey | null {
  const folded = fold(name);
  const override = OVERRIDES.find(([key]) => folded.includes(key));
  if (override) {
    return override[1];
  }
  const rule = RULES.find(([, pattern]) => pattern.test(folded));
  if (rule) {
    return rule[0];
  }
  if (MOUNTAIN_TOWNS.has(citySlug) && MOUNTAIN_TOWN_WORDS.test(folded)) {
    return 'mountains';
  }
  return kind === 'see' ? 'landmarks' : null;
}

/** Brand attractions, stadiums, stations, and photos of a sign or map are never shown as a place. */
export function isExcludedPlace(name: string, photoSourceUrl: string): boolean {
  const file = photoSourceUrl.split('File:').pop() ?? '';
  return EXCLUDE_NAME.test(fold(name)) || EXCLUDE_FILE.test(fold(file));
}

/** Real places that still don't belong on a showcase card (Home, Explore, City highlights). */
export function isCardWorthy(name: string): boolean {
  return !NOT_FOR_CARDS.test(fold(name));
}
