import { StyleSheet, View } from 'react-native';
import { Button } from '../../components/Button';
import { SourceCredit } from '../../components/SourceCredit';
import { Text } from '../../components/Text';
import type { GettingAround as GettingAroundData } from '../../services/catalogue/types';
import { openLink } from '../../services/openLink';
import { useTheme } from '../../theme/useTheme';

// Shared with the planner and trips (their photos and day plans).
export const HERO_RATIO = 3 / 2;
export const GROUP_LABELS: Record<string, string> = { resident: 'Residents', foreigner: 'Foreign visitors', all: 'Everyone' };
export const SLOT_LABELS: Record<string, string> = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', full_day: 'Full day' };

// Unknown values from a newer pipeline still read as words ("full_day" → "Full day").
export const label = (labels: Record<string, string>, value: string) =>
  labels[value] ?? value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, ' ');

/** City › Overview: how to get around, compact, with its source credit. Shown only when the catalogue has it. */
export function GettingAround({ data }: { data: GettingAroundData }) {
  const { spacing } = useTheme();
  const { excerpt, ride_apps: rideApps } = data;
  if (!excerpt && !rideApps) {
    return null;
  }
  return (
    <View style={{ gap: spacing[2], paddingHorizontal: spacing.gutter }}>
      <Text variant="titleLarge" accessibilityRole="header">
        Getting around
      </Text>
      {excerpt ? (
        <>
          <Text variant="bodyMedium" numberOfLines={4}>
            {excerpt.text}
          </Text>
          <SourceCredit credit={excerpt.credit} subject="Getting around" />
        </>
      ) : null}
      {rideApps ? (
        <View style={{ gap: spacing[1] }}>
          <Text variant="titleSmall">Ride apps</Text>
          <View style={[styles.wrap, { gap: spacing[2] }]}>
            {rideApps.apps.map(app => (
              <Button key={app.url} label={app.name} variant="tonal" onPress={() => openLink(app.url)} />
            ))}
          </View>
          {rideApps.note ? (
            <Text variant="bodySmall" color="onSurfaceVariant">
              {rideApps.note}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { flexDirection: 'row', flexWrap: 'wrap' } });
