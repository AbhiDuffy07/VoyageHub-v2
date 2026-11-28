import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { formatWeekdayDate } from '../features/trips/dates';
import { elevation } from '../theme/elevation';
import { useTheme, type ColorName } from '../theme/useTheme';
import { Text } from './Text';

export interface DayTab {
  day: number;
  /** "2026-03-12", or null for an undated trip. */
  date: string | null;
}

interface DayTabsProps {
  days: readonly DayTab[];
  selected: number;
  onSelect: (day: number) => void;
}

const COLOUR_COUNT = 7;
const DOT_SIZE = 10;
const MIN_TAB_WIDTH = 72;

/** DESIGN.md "Day lines": days take colours 1–7 in order, and day 8 starts again at colour 1. */
export function dayColourName(day: number): ColorName {
  return `dayLine${((day - 1) % COLOUR_COUNT) + 1}` as ColorName;
}

/** One tab per trip day: the day colour, a caps "DAY", a big numeral and the weekday date. Navy when selected. */
export function DayTabs({ days, selected, onSelect }: DayTabsProps) {
  const { colors, rounded, spacing, scheme } = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      contentContainerStyle={{ gap: spacing[2], paddingVertical: spacing[2] }}
    >
      {days.map(({ day, date }) => {
        const active = day === selected;
        const text: ColorName = active ? 'onHeaderBand' : 'onSurface';
        const subtext: ColorName = active ? 'onHeaderBandVariant' : 'onSurfaceVariant';
        const weekdayDate = date ? formatWeekdayDate(date) : null;
        return (
          <Pressable
            key={day}
            accessibilityRole="tab"
            accessibilityLabel={weekdayDate ? `Day ${day}, ${weekdayDate}` : `Day ${day}`}
            accessibilityState={{ selected: active }}
            onPress={() => onSelect(day)}
            style={[
              styles.tab,
              {
                backgroundColor: active ? colors.headerBand : colors.surfaceContainerLowest,
                borderRadius: rounded.md,
                paddingVertical: spacing[2],
                paddingHorizontal: spacing[3],
                gap: spacing[1],
              },
              elevation(scheme, 1),
            ]}
          >
            <View style={[styles.row, { gap: spacing[1] }]}>
              <View
                testID={`day-dot-${day}`}
                style={{ width: DOT_SIZE, height: DOT_SIZE, borderRadius: rounded.pill, backgroundColor: colors[dayColourName(day)] }}
              />
              <Text variant="labelSmallCaps" color={subtext}>
                DAY
              </Text>
            </View>
            <Text variant="headlineSmall" color={text} style={styles.tabular}>
              {day}
            </Text>
            {weekdayDate ? (
              <Text variant="bodySmall" color={subtext}>
                {weekdayDate}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  tab: { minWidth: MIN_TAB_WIDTH, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  tabular: { fontVariant: ['tabular-nums'] },
});
