import { Pressable, StyleSheet, View } from 'react-native';
import { elevation } from '../theme/elevation';
import { useTheme } from '../theme/useTheme';
import { strokeFor, type AppIcon } from './icons';
import { Text } from './Text';

interface ChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** A category icon, shown on a 28dp disc. */
  icon?: AppIcon;
  /** A real count ("Nature & parks 72"). Left out when the number is not known. */
  count?: number;
}

// DESIGN.md Chips: 40dp visible, hit area extended to 48dp ((48 - 40) / 2 above and below).
const HEIGHT = 40;
const DISC = 28;
const DISC_INSET = (HEIGHT - DISC) / 2;
const ICON_SIZE = 16;
// A short label ("Zoo") would otherwise leave the chip narrower than the 48dp touch target.
const MIN_WIDTH = 48;
const HIT_SLOP = { top: 4, bottom: 4, left: 0, right: 0 };
const DISC_TINT = 0.18;
const COUNT_OPACITY = 0.7;
const DARK_BORDER = 1;

export function Chip({ label, selected, onPress, icon: Icon, count }: ChipProps) {
  const { colors, rounded, spacing, scheme } = useTheme();
  const ink = selected ? colors.onNavActive : colors.onSurface;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      hitSlop={HIT_SLOP}
      onPress={onPress}
      style={[
        styles.base,
        {
          backgroundColor: selected ? colors.navActive : colors.surfaceContainerLowest,
          borderRadius: rounded.pill,
          paddingLeft: Icon ? DISC_INSET : spacing[4],
          paddingRight: spacing[3],
          gap: spacing[2],
        },
        !selected && elevation(scheme, 1),
        !selected && scheme === 'dark' && { borderWidth: DARK_BORDER, borderColor: colors.outlineVariant },
      ]}
    >
      {Icon ? (
        <View style={[styles.disc, { borderRadius: rounded.pill }]}>
          <View
            style={[StyleSheet.absoluteFill, selected && styles.discTint, { borderRadius: rounded.pill, backgroundColor: selected ? ink : colors.surfaceContainer }]}
          />
          <Icon size={ICON_SIZE} strokeWidth={strokeFor(ICON_SIZE)} color={ink} />
        </View>
      ) : null}
      <Text variant="labelLarge" color={selected ? 'onNavActive' : 'onSurface'}>
        {label}
      </Text>
      {count !== undefined ? (
        <Text variant="labelLarge" color={selected ? 'onNavActive' : 'onSurfaceVariant'} style={styles.count}>
          {count}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: HEIGHT, minWidth: MIN_WIDTH, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  disc: { width: DISC, height: DISC, alignItems: 'center', justifyContent: 'center' },
  discTint: { opacity: DISC_TINT },
  count: { opacity: COUNT_OPACITY, fontVariant: ['tabular-nums'] },
});
