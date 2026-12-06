import { useEffect, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { formatWeekdayDate } from '../features/trips/dates';
import { CONDITION_WORDS } from '../features/trips/dayView';
import type { Condition, WeatherDay } from '../services/backendTypes';
import { elevation } from '../theme/elevation';
import { useTheme, type ColorName } from '../theme/useTheme';
import { IconCloud, IconCloudFog, IconCloudRain, IconCloudStorm, IconSnowflake, IconSun, strokeFor, type AppIcon } from './icons';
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
  /** Weather by date. A day with no entry gets no chip (never a guess). */
  weather?: ReadonlyMap<string, WeatherDay>;
}

const COLOUR_COUNT = 7;
/** DESIGN.md Trip: up to 4 days share the width; longer trips scroll sideways. */
const SHARED_WIDTH_MAX = 4;
const SCROLL_TAB_WIDTH = 104;
// Up to four tabs share one row: their words grow with the user's font size only so far, so dates are not cut.
const TAB_TEXT_GROWTH = 1.3;
const WEATHER_ICON = 16;
const LOW_OPACITY = 0.6;

const WEATHER_ICONS: Record<Condition, AppIcon> = {
  clear: IconSun,
  partly_cloudy: IconCloud,
  cloudy: IconCloud,
  fog: IconCloudFog,
  drizzle: IconCloudRain,
  rain: IconCloudRain,
  snow: IconSnowflake,
  thunderstorm: IconCloudStorm,
};

/** DESIGN.md "Day lines": days take colours 1–7 in order, and day 8 starts again at colour 1. */
export function dayColourName(day: number): ColorName {
  return `dayLine${((day - 1) % COLOUR_COUNT) + 1}` as ColorName;
}

const degrees = (celsius: number) => `${Math.round(celsius)}°`;

function WeatherChip({ weather, color }: { weather: WeatherDay; color: ColorName }) {
  const { colors, spacing } = useTheme();
  const Icon = weather.condition ? WEATHER_ICONS[weather.condition] : null;
  return (
    <View testID={`weather-${weather.date}`} style={[styles.row, { gap: spacing[1] }]}>
      {Icon ? <Icon size={WEATHER_ICON} strokeWidth={strokeFor(WEATHER_ICON)} color={colors[color]} /> : null}
      <Text variant="labelMedium" color={color} style={styles.tabular} maxFontSizeMultiplier={TAB_TEXT_GROWTH}>
        {degrees(weather.temp_max_c)}
      </Text>
      <Text variant="labelMedium" color={color} style={[styles.tabular, { opacity: LOW_OPACITY }]} maxFontSizeMultiplier={TAB_TEXT_GROWTH}>
        {`/${degrees(weather.temp_min_c)}`}
      </Text>
    </View>
  );
}

function spokenWeather(weather: WeatherDay): string {
  const kind = weather.mode === 'forecast' ? 'forecast' : 'typical';
  const words = weather.condition ? `${CONDITION_WORDS[weather.condition]}, ` : '';
  return `${kind}: ${words}high ${degrees(weather.temp_max_c)}, low ${degrees(weather.temp_min_c)}`;
}

/** One tab per trip day: "Day N", the weekday date and the weather chip. Ink with lime text when selected. */
export function DayTabs({ days, selected, onSelect, weather }: DayTabsProps) {
  const { colors, rounded, spacing, scheme } = useTheme();
  const shared = days.length <= SHARED_WIDTH_MAX;
  const scroller = useRef<ScrollViewInstance>(null);
  const offsets = useRef(new Map<number, number>());

  // Long trips: keep the selected day in view, with a little of the previous tab showing.
  useEffect(() => {
    const x = offsets.current.get(selected);
    if (!shared && x !== undefined) {
      scroller.current?.scrollTo({ x: Math.max(x - spacing.gutter, 0), animated: true });
    }
  }, [selected, shared, spacing.gutter]);

  const tabs = days.map(({ day, date }) => {
    const active = day === selected;
    const text: ColorName = active ? 'onNavActive' : 'onSurface';
    const subtext: ColorName = active ? 'onNavActive' : 'onSurfaceVariant';
    const weekdayDate = date ? formatWeekdayDate(date) : null;
    const dayWeather = date ? weather?.get(date) : undefined;
    const label = [`Day ${day}`, weekdayDate, dayWeather ? spokenWeather(dayWeather) : null].filter(Boolean).join(', ');
    return (
      <Pressable
        key={day}
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{ selected: active }}
        onPress={() => onSelect(day)}
        onLayout={event => offsets.current.set(day, event.nativeEvent.layout.x)}
        style={[
          styles.tab,
          shared ? styles.fill : { width: SCROLL_TAB_WIDTH },
          { backgroundColor: active ? colors.navActive : colors.surfaceContainerLowest, borderRadius: rounded.md, padding: spacing[2], gap: spacing[1] },
          elevation(scheme, 1),
        ]}
      >
        <Text variant="titleMedium" color={text} maxFontSizeMultiplier={TAB_TEXT_GROWTH}>{`Day ${day}`}</Text>
        {weekdayDate ? (
          <Text variant="bodySmall" color={subtext} numberOfLines={1} maxFontSizeMultiplier={TAB_TEXT_GROWTH}>
            {weekdayDate}
          </Text>
        ) : null}
        {dayWeather ? <WeatherChip weather={dayWeather} color={text} /> : null}
      </Pressable>
    );
  });

  if (shared) {
    return (
      <View accessibilityRole="tablist" style={[styles.row, { gap: spacing[2] }]}>
        {tabs}
      </View>
    );
  }
  return (
    <ScrollView
      ref={scroller}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      contentContainerStyle={{ gap: spacing[2], paddingVertical: spacing[1] }}
    >
      {tabs}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  tab: { alignItems: 'center', justifyContent: 'center' },
  fill: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  tabular: { fontVariant: ['tabular-nums'] },
});
