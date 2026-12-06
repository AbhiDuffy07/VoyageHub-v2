// The one place that imports Tabler icons (DESIGN.md "Icons": outline, one family only).
// Per-icon deep imports keep Metro from bundling all ~6,000 icons; add an icon here when a screen needs it.
import type { Icon } from '@tabler/icons-react-native';

export type AppIcon = Icon;

export { default as IconAdjustmentsHorizontal } from '@tabler/icons-react-native/IconAdjustmentsHorizontal';
export { default as IconAlertCircle } from '@tabler/icons-react-native/IconAlertCircle';
export { default as IconAlertTriangle } from '@tabler/icons-react-native/IconAlertTriangle';
export { default as IconArrowLeft } from '@tabler/icons-react-native/IconArrowLeft';
export { default as IconArrowRight } from '@tabler/icons-react-native/IconArrowRight';
export { default as IconArrowUpRight } from '@tabler/icons-react-native/IconArrowUpRight';
export { default as IconArrowsExchange } from '@tabler/icons-react-native/IconArrowsExchange';
export { default as IconBeach } from '@tabler/icons-react-native/IconBeach';
export { default as IconBinoculars } from '@tabler/icons-react-native/IconBinoculars';
export { default as IconBuildingArch } from '@tabler/icons-react-native/IconBuildingArch';
export { default as IconBuildingCastle } from '@tabler/icons-react-native/IconBuildingCastle';
export { default as IconBuildingMonument } from '@tabler/icons-react-native/IconBuildingMonument';
export { default as IconBuildingPavilion } from '@tabler/icons-react-native/IconBuildingPavilion';
export { default as IconBuildingStore } from '@tabler/icons-react-native/IconBuildingStore';
export { default as IconBulb } from '@tabler/icons-react-native/IconBulb';
export { default as IconCalendar } from '@tabler/icons-react-native/IconCalendar';
export { default as IconCheck } from '@tabler/icons-react-native/IconCheck';
export { default as IconChevronRight } from '@tabler/icons-react-native/IconChevronRight';
export { default as IconClock } from '@tabler/icons-react-native/IconClock';
export { default as IconCloud } from '@tabler/icons-react-native/IconCloud';
export { default as IconCloudFog } from '@tabler/icons-react-native/IconCloudFog';
export { default as IconCloudRain } from '@tabler/icons-react-native/IconCloudRain';
export { default as IconCloudStorm } from '@tabler/icons-react-native/IconCloudStorm';
export { default as IconCompass } from '@tabler/icons-react-native/IconCompass';
export { default as IconExternalLink } from '@tabler/icons-react-native/IconExternalLink';
export { default as IconHeart } from '@tabler/icons-react-native/IconHeart';
export { default as IconHeartFilled } from '@tabler/icons-react-native/IconHeartFilled';
export { default as IconHome2 } from '@tabler/icons-react-native/IconHome2';
export { default as IconInfoCircle } from '@tabler/icons-react-native/IconInfoCircle';
export { default as IconKayak } from '@tabler/icons-react-native/IconKayak';
export { default as IconLayoutCards } from '@tabler/icons-react-native/IconLayoutCards';
export { default as IconLocation } from '@tabler/icons-react-native/IconLocation';
export { default as IconLogout } from '@tabler/icons-react-native/IconLogout';
export { default as IconLuggage } from '@tabler/icons-react-native/IconLuggage';
export { default as IconMap } from '@tabler/icons-react-native/IconMap';
export { default as IconMap2 } from '@tabler/icons-react-native/IconMap2';
export { default as IconMapPin } from '@tabler/icons-react-native/IconMapPin';
export { default as IconMapPinOff } from '@tabler/icons-react-native/IconMapPinOff';
export { default as IconMasksTheater } from '@tabler/icons-react-native/IconMasksTheater';
export { default as IconMinus } from '@tabler/icons-react-native/IconMinus';
export { default as IconMountain } from '@tabler/icons-react-native/IconMountain';
export { default as IconPalette } from '@tabler/icons-react-native/IconPalette';
export { default as IconPhoto } from '@tabler/icons-react-native/IconPhoto';
export { default as IconPhotoOff } from '@tabler/icons-react-native/IconPhotoOff';
export { default as IconPlaneDeparture } from '@tabler/icons-react-native/IconPlaneDeparture';
export { default as IconPlant2 } from '@tabler/icons-react-native/IconPlant2';
export { default as IconPlus } from '@tabler/icons-react-native/IconPlus';
export { default as IconRollercoaster } from '@tabler/icons-react-native/IconRollercoaster';
export { default as IconRoute } from '@tabler/icons-react-native/IconRoute';
export { default as IconSearch } from '@tabler/icons-react-native/IconSearch';
export { default as IconSearchOff } from '@tabler/icons-react-native/IconSearchOff';
export { default as IconSnowflake } from '@tabler/icons-react-native/IconSnowflake';
export { default as IconSun } from '@tabler/icons-react-native/IconSun';
export { default as IconSunMoon } from '@tabler/icons-react-native/IconSunMoon';
export { default as IconTrash } from '@tabler/icons-react-native/IconTrash';
export { default as IconTrees } from '@tabler/icons-react-native/IconTrees';
export { default as IconUserCircle } from '@tabler/icons-react-native/IconUserCircle';
export { default as IconUsers } from '@tabler/icons-react-native/IconUsers';
export { default as IconWalk } from '@tabler/icons-react-native/IconWalk';
export { default as IconWallet } from '@tabler/icons-react-native/IconWallet';
export { default as IconWorld } from '@tabler/icons-react-native/IconWorld';
export { default as IconX } from '@tabler/icons-react-native/IconX';

const LARGE_ICON_SIZE = 22;
const LARGE_STROKE = 1.8;
const SMALL_STROKE = 2;

/** DESIGN.md: stroke 1.8 at 22–24 dp, 2 at 15–20 dp. */
export function strokeFor(size: number): number {
  return size >= LARGE_ICON_SIZE ? LARGE_STROKE : SMALL_STROKE;
}
