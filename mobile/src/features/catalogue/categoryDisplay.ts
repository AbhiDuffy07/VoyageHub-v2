import {
  IconBeach,
  IconBinoculars,
  IconBuildingArch,
  IconBuildingCastle,
  IconBuildingMonument,
  IconBuildingPavilion,
  IconBuildingStore,
  IconKayak,
  IconMasksTheater,
  IconMountain,
  IconPalette,
  IconPlant2,
  IconRollercoaster,
  IconTrees,
  type AppIcon,
} from '../../components/icons';
import type { CategoryKey } from '../../services/catalogue/categories';

/** The one place category ids become words. Sentence case (DESIGN.md), shorter than the pipeline's own labels. */
export const CATEGORY_LABELS: Record<CategoryKey, string> = {
  beaches: 'Beaches & coast',
  religious: 'Temples & sacred sites',
  mountains: 'Mountains & hikes',
  castles_palaces: 'Forts & palaces',
  nature: 'Nature & wildlife',
  parks_gardens: 'Parks & gardens',
  museums: 'Museums & art',
  historic_sites: 'Historic sites',
  landmarks: 'Landmarks',
  viewpoints: 'Viewpoints',
  markets: 'Markets & bazaars',
  adventure: 'Adventure & activities',
  performing_arts: 'Theatres & shows',
  entertainment: 'Zoos & theme parks',
};

/** DESIGN.md "Icons › Categories". Temples use a pavilion to stay faith-neutral; Tabler has no museum icon. */
export const CATEGORY_ICONS: Record<CategoryKey, AppIcon> = {
  beaches: IconBeach,
  religious: IconBuildingPavilion,
  mountains: IconMountain,
  castles_palaces: IconBuildingCastle,
  nature: IconTrees,
  parks_gardens: IconPlant2,
  museums: IconPalette,
  historic_sites: IconBuildingArch,
  landmarks: IconBuildingMonument,
  viewpoints: IconBinoculars,
  markets: IconBuildingStore,
  adventure: IconKayak,
  performing_arts: IconMasksTheater,
  entertainment: IconRollercoaster,
};
