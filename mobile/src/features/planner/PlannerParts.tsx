import type { ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View, type AccessibilityActionEvent } from 'react-native';
import { Button } from '../../components/Button';
import { CatalogueImage } from '../../components/CatalogueImage';
import { IconButton } from '../../components/IconButton';
import { IconMinus, IconPlus, IconX, strokeFor, type AppIcon } from '../../components/icons';
import { Text } from '../../components/Text';
import type { IndexCity } from '../../services/catalogue/types';
import { elevation } from '../../theme/elevation';
import { useTheme } from '../../theme/useTheme';
import { countryName } from '../catalogue/search';

export const STEP_COUNT = 5;
const SEGMENT_HEIGHT = 6;
const THUMB = 56;
// From this font scale "Change" moves under the city name, so "Destination" is never broken mid-word (as SectionHeader).
const LARGE_TEXT_SCALE = 1.3;
const BIG_BUTTON = 56;
const BIG_ICON = 24;
const ROW_ICON = 22;
const NUMBER_DISC = 32;
const HAIRLINE = 1;

/** DESIGN.md Planner header: close, "Plan with AI" with "Step N of 5", and a five-segment progress bar. */
export function PlannerHeader({ step, onClose }: { step: number; onClose: () => void }) {
  const { colors, rounded, spacing } = useTheme();
  return (
    <View style={{ gap: spacing[3] }}>
      <View style={styles.row}>
        <IconButton icon={IconX} label="Close the planner" onPress={onClose} />
        <View style={[styles.fill, styles.centre]} accessible accessibilityRole="header" accessibilityLabel={`Plan with AI, step ${step} of ${STEP_COUNT}`}>
          <Text variant="titleMedium">Plan with AI</Text>
          <Text variant="bodySmall" color="onSurfaceVariant">{`Step ${step} of ${STEP_COUNT}`}</Text>
        </View>
        {/* Balances the close button so the title stays centred. */}
        <View style={{ width: BIG_BUTTON - spacing[2] }} />
      </View>
      <View style={[styles.row, { gap: spacing[1] }]}>
        {Array.from({ length: STEP_COUNT }, (_, i) => (
          <View
            key={i}
            style={[styles.fill, { height: SEGMENT_HEIGHT, borderRadius: rounded.pill, backgroundColor: i < step ? colors.primary : colors.surfaceContainerHigh }]}
          />
        ))}
      </View>
    </View>
  );
}

/** The chosen destination on every step after the first, with "Change". */
export function DestinationCard({ city, onChange }: { city: IndexCity; onChange: () => void }) {
  const { colors, rounded, spacing, scheme } = useTheme();
  const country = countryName(city);
  const largeText = useWindowDimensions().fontScale >= LARGE_TEXT_SCALE;
  const change = <Button label="Change" variant="text" onPress={onChange} />;
  return (
    <View
      style={[
        styles.row,
        { gap: spacing[3], padding: spacing[2], paddingRight: spacing[4], borderRadius: rounded.card, backgroundColor: colors.surfaceContainerLowest },
        elevation(scheme, 1),
        scheme === 'dark' && { borderWidth: HAIRLINE, borderColor: colors.outlineVariant },
      ]}
    >
      <View style={[styles.clip, { width: THUMB, height: THUMB, borderRadius: rounded.md }]}>
        <CatalogueImage photo={city.hero} fill />
      </View>
      <View style={styles.fill}>
        <Text variant="bodySmall" color="onSurfaceVariant">
          Destination
        </Text>
        <Text variant="titleMedium">{country ? `${city.title}, ${country}` : city.title}</Text>
        {largeText ? <View style={styles.start}>{change}</View> : null}
      </View>
      {largeText ? null : change}
    </View>
  );
}

interface BigStepperProps {
  /** Plural noun ("days"); also names the buttons and the screen-reader control. */
  noun: string;
  singular: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}

/** The Days step's big stepper (mockup 16). Screen readers get one adjustable control, like Stepper. */
export function BigStepper({ noun, singular, value, min, max, onChange }: BigStepperProps) {
  const { colors, rounded, spacing, scheme } = useTheme();
  const handleAction = (event: AccessibilityActionEvent) => {
    if (event.nativeEvent.actionName === 'increment' && value < max) {
      onChange(value + 1);
    } else if (event.nativeEvent.actionName === 'decrement' && value > min) {
      onChange(value - 1);
    }
  };
  const round = (icon: AppIcon, label: string, disabled: boolean, primary: boolean, delta: number) => {
    const Icon = icon;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => onChange(value + delta)}
        style={[
          styles.centre,
          { width: BIG_BUTTON, height: BIG_BUTTON, borderRadius: rounded.pill, backgroundColor: primary ? colors.navActive : colors.surfaceContainer },
          disabled && styles.disabled,
        ]}
      >
        <Icon size={BIG_ICON} strokeWidth={strokeFor(BIG_ICON)} color={primary ? colors.onNavActive : colors.onSurface} />
      </Pressable>
    );
  };
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={noun}
      accessibilityValue={{ now: value, min, max }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={handleAction}
      style={[
        styles.row,
        { padding: spacing[5], borderRadius: rounded.card, backgroundColor: colors.surfaceContainerLowest },
        elevation(scheme, 1),
        scheme === 'dark' && { borderWidth: HAIRLINE, borderColor: colors.outlineVariant },
      ]}
    >
      {round(IconMinus, `Fewer ${noun}`, value <= min, false, -1)}
      <View style={[styles.fill, styles.centre]}>
        <Text variant="displayMedium" style={styles.tabular}>
          {value}
        </Text>
        <Text color="onSurfaceVariant">{value === 1 ? singular : noun}</Text>
      </View>
      {round(IconPlus, `More ${noun}`, value >= max, true, 1)}
    </View>
  );
}

/** The steps still to come, listed under the current one (mockup 16). */
export function UpcomingSteps({ steps }: { steps: { number: number; title: string; icon: AppIcon }[] }) {
  const { colors, rounded, spacing } = useTheme();
  if (steps.length === 0) {
    return null;
  }
  return (
    <View>
      {steps.map(({ number, title, icon: Icon }) => (
        <View key={number} style={[styles.row, { gap: spacing[4], paddingVertical: spacing[3], borderTopWidth: HAIRLINE, borderTopColor: colors.outlineVariant }]}>
          <View style={[styles.centre, { width: NUMBER_DISC, height: NUMBER_DISC, borderRadius: rounded.pill, backgroundColor: colors.surfaceContainer }]}>
            <Text variant="labelLarge">{String(number)}</Text>
          </View>
          <Text color="onSurfaceVariant" style={styles.fill}>
            {title}
          </Text>
          <Icon size={ROW_ICON} strokeWidth={strokeFor(ROW_ICON)} color={colors.onSurfaceVariant} />
        </View>
      ))}
    </View>
  );
}

/** One question per step, in plain words. */
export function Question({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing[4] }}>
      <View style={{ gap: spacing[1] }}>
        <Text variant="headlineSmall" accessibilityRole="header">
          {title}
        </Text>
        {hint ? <Text color="onSurfaceVariant">{hint}</Text> : null}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  start: { alignSelf: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center' },
  fill: { flex: 1 },
  centre: { alignItems: 'center', justifyContent: 'center' },
  clip: { overflow: 'hidden' },
  disabled: { opacity: 0.38 },
  tabular: { fontVariant: ['tabular-nums'] },
});
