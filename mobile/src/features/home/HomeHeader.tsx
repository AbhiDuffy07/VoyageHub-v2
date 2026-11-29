import { StyleSheet, View } from 'react-native';
import { IconLocation, IconUserCircle, strokeFor } from '../../components/icons';
import { Text } from '../../components/Text';
import { useAppSelector } from '../../store';
import { useTheme } from '../../theme/useTheme';

interface HomeHeaderProps {
  /** "Mysore, India · example location", or "Near Mysore, India". */
  locationLine: string;
}

const AVATAR = 46;
const AVATAR_ICON = 26;
const PIN = 14;

/**
 * Avatar, greeting and location line, then the screen title. The greeting has no name: the app does not
 * know one yet (no profile name is loaded), so it never guesses one from the email address.
 */
export function HomeHeader({ locationLine }: HomeHeaderProps) {
  const { colors, rounded, spacing } = useTheme();
  const email = useAppSelector(state => state.auth.email);
  const initial = email?.trim().charAt(0).toUpperCase();
  return (
    <View style={{ gap: spacing[4], paddingHorizontal: spacing.gutter }}>
      <View style={[styles.row, { gap: spacing[3] }]}>
        <View
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={[styles.avatar, { borderRadius: rounded.pill, backgroundColor: colors.navActive }]}
        >
          {initial ? (
            <Text variant="titleMedium" color="onNavActive">
              {initial}
            </Text>
          ) : (
            <IconUserCircle size={AVATAR_ICON} strokeWidth={strokeFor(AVATAR_ICON)} color={colors.onNavActive} />
          )}
        </View>
        <View style={[styles.fill, { gap: spacing[1] }]}>
          <Text variant="titleMedium">Hello</Text>
          <View style={[styles.row, { gap: spacing[1] }]}>
            <IconLocation size={PIN} strokeWidth={strokeFor(PIN)} color={colors.onSurfaceVariant} />
            <Text variant="bodySmall" color="onSurfaceVariant" numberOfLines={1} style={styles.fill}>
              {locationLine}
            </Text>
          </View>
        </View>
      </View>
      <Text variant="displaySmall" accessibilityRole="header">
        Where to today?
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  fill: { flex: 1 },
  avatar: { width: AVATAR, height: AVATAR, alignItems: 'center', justifyContent: 'center' },
});
