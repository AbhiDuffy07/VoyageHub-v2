// The one place that imports Tabler icons (DESIGN.md "Icons": outline, one family only).
// Per-icon deep imports keep Metro from bundling all ~6,000 icons; add an icon here when a screen needs it.
import type { Icon } from '@tabler/icons-react-native';

export type AppIcon = Icon;

export { default as IconAlertCircle } from '@tabler/icons-react-native/IconAlertCircle';
export { default as IconArrowRight } from '@tabler/icons-react-native/IconArrowRight';
export { default as IconArrowUpRight } from '@tabler/icons-react-native/IconArrowUpRight';
export { default as IconBulb } from '@tabler/icons-react-native/IconBulb';
export { default as IconHeart } from '@tabler/icons-react-native/IconHeart';
export { default as IconHeartFilled } from '@tabler/icons-react-native/IconHeartFilled';
export { default as IconHome2 } from '@tabler/icons-react-native/IconHome2';
export { default as IconInfoCircle } from '@tabler/icons-react-native/IconInfoCircle';
export { default as IconLuggage } from '@tabler/icons-react-native/IconLuggage';
export { default as IconMap } from '@tabler/icons-react-native/IconMap';
export { default as IconMapPin } from '@tabler/icons-react-native/IconMapPin';
export { default as IconMapPinOff } from '@tabler/icons-react-native/IconMapPinOff';
export { default as IconMinus } from '@tabler/icons-react-native/IconMinus';
export { default as IconPhotoOff } from '@tabler/icons-react-native/IconPhotoOff';
export { default as IconPlaneDeparture } from '@tabler/icons-react-native/IconPlaneDeparture';
export { default as IconPlus } from '@tabler/icons-react-native/IconPlus';
export { default as IconRoute } from '@tabler/icons-react-native/IconRoute';
export { default as IconSearch } from '@tabler/icons-react-native/IconSearch';
export { default as IconSearchOff } from '@tabler/icons-react-native/IconSearchOff';
export { default as IconUserCircle } from '@tabler/icons-react-native/IconUserCircle';
export { default as IconWorld } from '@tabler/icons-react-native/IconWorld';

const LARGE_ICON_SIZE = 22;
const LARGE_STROKE = 1.8;
const SMALL_STROKE = 2;

/** DESIGN.md: stroke 1.8 at 22–24 dp, 2 at 15–20 dp. */
export function strokeFor(size: number): number {
  return size >= LARGE_ICON_SIZE ? LARGE_STROKE : SMALL_STROKE;
}
