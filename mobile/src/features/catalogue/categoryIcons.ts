import {
  IconBeach,
  IconBuildingCastle,
  IconBuildingMonument,
  IconBuildingPavilion,
  IconKayak,
  IconMountain,
  IconPalette,
  IconToolsKitchen2,
  IconTrees,
  type AppIcon,
} from '../../components/icons';
import type { CategoryKey } from './interimCategory';

/** DESIGN.md "Icons › Categories". Temples use a pavilion to stay faith-neutral; Tabler has no museum icon. */
export const CATEGORY_ICONS: Record<CategoryKey, AppIcon> = {
  landmarks: IconBuildingMonument,
  beaches: IconBeach,
  mountains: IconMountain,
  nature: IconTrees,
  temples: IconBuildingPavilion,
  forts: IconBuildingCastle,
  museums: IconPalette,
  markets: IconToolsKitchen2,
  adventure: IconKayak,
};
