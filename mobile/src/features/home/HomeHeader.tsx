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

/** "Duffy Diaz" -> "Duffy". Null when there is no name: the greeting never guesses one from the email address. */
export function firstName(name: string | null | undefined): string | null {
  return name?.trim().split(/\s+/)[0] || null;
}

/** Avatar, greeting (by first name when the sign-in gave one) and location line, then the screen title. */
export function HomeHeader({ locationLine }: HomeHeaderProps) {
  const { colors, rounded, spacing } = useTheme();
  const email = useAppSelector(state => state.auth.email);
  const first = firstName(useAppSelector(state => state.auth.name));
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
          <Text variant="titleMedium">{first ? `Hello, ${first}` : 'Hello'}</Text>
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
