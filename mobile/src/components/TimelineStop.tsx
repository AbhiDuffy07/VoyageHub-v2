import { IconMapPinOff } from './icons';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { dayColourName } from './DayTabs';
import { Text } from './Text';

interface TimelineStopProps {
  /** The stop's number on the day, or null when it has no known location (shows an icon instead). */
  number: number | null;
  /** The trip day (1-based): picks the rail and ring colour. */
  day: number;
  /** The last stop ends the rail. */
  last?: boolean;
  children: ReactNode;
}

// DESIGN.md: a 4dp rail, and a station ring with a 4dp day-colour border.
const RAIL_WIDTH = 4;
const RING_SIZE = 32;
const RING_BORDER = 4;
// The number sits in a fixed 32 dp ring: it grows with the user's font size only a little.
const RING_TEXT_GROWTH = 1.2;
const ICON_SIZE = 16;

/**
 * A stop on a day's timeline: a day-colour rail, a ring holding the number (dark on a card fill, so it reads on
 * every day colour), and the stop's content beside it.
 */
export function TimelineStop({ number, day, last = false, children }: TimelineStopProps) {
  const { colors, rounded, spacing } = useTheme();
  const dayColour = colors[dayColourName(day)];
  return (
    <View style={styles.row}>
      <View style={[styles.track, { width: RING_SIZE }]}>
        <View
          testID="stop-ring"
          accessible={number === null}
          accessibilityLabel={number === null ? 'No location yet' : undefined}
          style={[
            styles.ring,
            {
              width: RING_SIZE,
              height: RING_SIZE,
              borderRadius: rounded.pill,
              borderWidth: RING_BORDER,
              borderColor: dayColour,
              backgroundColor: colors.surfaceContainerLowest,
            },
          ]}
        >
          {number === null ? (
            <IconMapPinOff size={ICON_SIZE} color={colors.onSurface} />
          ) : (
            <Text variant="labelMedium" style={styles.tabular} maxFontSizeMultiplier={RING_TEXT_GROWTH}>
              {number}
            </Text>
          )}
        </View>
        {last ? null : <View testID="stop-rail" style={[styles.rail, { width: RAIL_WIDTH, backgroundColor: dayColour }]} />}
      </View>
      <View style={[styles.content, { paddingBottom: spacing[4], paddingLeft: spacing[3] }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  track: { alignItems: 'center' },
  ring: { alignItems: 'center', justifyContent: 'center' },
  rail: { flex: 1 },
  content: { flex: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
});
