import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button } from '../../components/Button';
import { IconChevronRight, IconLogout, IconSunMoon, IconTrash, strokeFor, type AppIcon } from '../../components/icons';
import { Screen } from '../../components/Screen';
import { Skeleton } from '../../components/Skeleton';
import { formatCount } from '../../components/formatCount';
import { Text } from '../../components/Text';
import type { RootStackParamList } from '../../navigation/types';
import { useGetFavouritesQuery, useGetTripsInfiniteQuery } from '../../services/backendApi';
import { useGetFavouritePlacesQuery } from '../../services/favouritePlacesApi';
import { useAppSelector } from '../../store';
import { elevation } from '../../theme/elevation';
import { useTheme, type ColorName } from '../../theme/useTheme';
import { signOut } from '../auth/authApi';

const AVATAR = 72;
const ICON = 22;
const STAT_HEIGHT = 32;
const HAIRLINE = 1;

const SIGN_IN_METHODS: Record<string, string> = { google: 'Signed in with Google', email: 'Signed in with an email code' };

/** The letter on the avatar: the name's first letter, or the email's; never a photo placeholder (DESIGN.md). */
export function initial(name: string | null, email: string | null): string {
  // The first letter of any script, so a leading emoji or symbol never leaves half a character.
  const letter = /\p{L}/u.exec(name?.trim() || email || '')?.[0];
  return letter ? letter.toLocaleUpperCase() : '?';
}

function Group({ children }: { children: ReactNode }) {
  const { colors, rounded, scheme } = useTheme();
  return (
    <View
      style={[
        styles.clip,
        { borderRadius: rounded.card, backgroundColor: colors.surfaceContainerLowest },
        elevation(scheme, 1),
        scheme === 'dark' && { borderWidth: HAIRLINE, borderColor: colors.outlineVariant },
      ]}
    >
      {children}
    </View>
  );
}

interface RowProps {
  icon: AppIcon;
  label: string;
  value?: string;
  onPress?: () => void;
  color?: ColorName;
  chevron?: boolean;
  divider?: boolean;
}

function Row({ icon: Icon, label, value, onPress, color = 'onSurface', chevron = false, divider = false }: RowProps) {
  const { colors, spacing } = useTheme();
  const content = (
    <View style={[styles.row, { gap: spacing[4], padding: spacing[4] }, divider && { borderTopWidth: HAIRLINE, borderTopColor: colors.outlineVariant }]}>
      <Icon size={ICON} strokeWidth={strokeFor(ICON)} color={colors[color]} />
      <Text variant="bodyLarge" color={color} style={styles.fill}>
        {label}
      </Text>
      {value ? <Text color="onSurfaceVariant">{value}</Text> : null}
      {chevron ? <IconChevronRight size={ICON} strokeWidth={strokeFor(ICON)} color={colors.onSurfaceVariant} /> : null}
    </View>
  );
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={value ? `${label}: ${value}` : label}>
        {content}
      </View>
    );
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}>
      {content}
    </Pressable>
  );
}

function Stat({ count, label, loading, onPress }: { count: string | null; label: string; loading: boolean; onPress: () => void }) {
  const { colors, rounded, spacing, scheme } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${count ?? 'not available'}`}
      onPress={onPress}
      style={[
        styles.fill,
        { gap: spacing[1], padding: spacing[4], borderRadius: rounded.card, backgroundColor: colors.surfaceContainerLowest },
        elevation(scheme, 1),
        scheme === 'dark' && { borderWidth: HAIRLINE, borderColor: colors.outlineVariant },
      ]}
    >
      {loading ? (
        <Skeleton height={STAT_HEIGHT} />
      ) : (
        <Text variant="headlineSmall" style={styles.tabular} color={count === null ? 'onSurfaceVariant' : 'onSurface'}>
          {count ?? '–'}
        </Text>
      )}
      <Text variant="bodySmall" color="onSurfaceVariant">
        {label}
      </Text>
    </Pressable>
  );
}

/** Two real counts, each opening its list. A count that failed to load shows a dash, never 0; a partly loaded trip list shows "20+". */
function Stats() {
  const { spacing } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const trips = useGetTripsInfiniteQuery();
  const places = useGetFavouritePlacesQuery();
  const cities = useGetFavouritesQuery();
  const tripCount = trips.data ? trips.data.pages.reduce((total, page) => total + page.trips.length, 0) : null;
  // One list for cities and places (Favourites screen), so one count: shown only when both lists are known.
  const favouriteCount = places.data && cities.data ? places.data.length + cities.data.length : null;
  return (
    <View style={[styles.stats, { gap: spacing[3] }]}>
      <Stat
        label="Trips"
        loading={trips.isLoading}
        count={tripCount === null ? null : `${formatCount(tripCount)}${trips.hasNextPage ? '+' : ''}`}
        onPress={() => navigation.navigate('MainTabs', { screen: 'Trips' })}
      />
      <Stat
        label="Favourites"
        loading={places.isLoading || cities.isLoading}
        count={favouriteCount === null ? null : formatCount(favouriteCount)}
        onPress={() => navigation.navigate('Favourites')}
      />
    </View>
  );
}

/** Mockup 20 Profile: who is signed in, three real counts, and the settings that exist in v1. */
export function ProfileScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { colors, rounded, spacing } = useTheme();
  const { status, email, name, provider } = useAppSelector(state => state.auth);
  const [error, setError] = useState<string | null>(null);

  async function handleSignOut() {
    setError(null);
    const result = await signOut();
    if (!result.ok) {
      setError(result.message);
    }
  }

  // shortcut: the theme follows the system (useTheme); a Light/Dark choice comes with the theme setting, not in v1.
  const theme = (
    <Group>
      <Row icon={IconSunMoon} label="Theme" value="System" />
    </Group>
  );

  return (
    <Screen title="Profile" clearNav testID="screen-profile">
      <ScrollView contentContainerStyle={{ gap: spacing[4], paddingBottom: spacing[4] }}>
        {status === 'signedIn' ? (
          <>
            <View style={[styles.row, { gap: spacing[4] }]}>
              <View style={[styles.centre, { width: AVATAR, height: AVATAR, borderRadius: rounded.pill, backgroundColor: colors.navActive }]} accessible={false}>
                <Text variant="headlineSmall" color="onNavActive">
                  {initial(name, email)}
                </Text>
              </View>
              <View style={styles.fill}>
                <Text variant="titleLarge" numberOfLines={2}>
                  {name ?? email ?? 'Signed in'}
                </Text>
                {name && email ? (
                  <Text color="onSurfaceVariant" numberOfLines={1} ellipsizeMode="middle">
                    {email}
                  </Text>
                ) : null}
                {provider && SIGN_IN_METHODS[provider] ? (
                  <Text variant="bodySmall" color="onSurfaceVariant">
                    {SIGN_IN_METHODS[provider]}
                  </Text>
                ) : null}
              </View>
            </View>
            <Stats />
            {theme}
            {error ? (
              <Text color="error" accessibilityRole="alert">
                {error}
              </Text>
            ) : null}
            <Group>
              <Row icon={IconLogout} label="Sign out" onPress={handleSignOut} chevron />
              <Row icon={IconTrash} label="Delete account" color="error" onPress={() => navigation.navigate('DeleteAccount')} divider />
            </Group>
          </>
        ) : null}
        {status === 'signedOut' ? (
          <>
            <Text color="onSurfaceVariant">Sign in to save trips and generate plans.</Text>
            <Button label="Sign in" onPress={() => navigation.navigate('Login')} />
            {theme}
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  // Stretch: with large text one label wraps and the others don't; the cards keep one height.
  stats: { flexDirection: 'row', alignItems: 'stretch' },
  fill: { flex: 1 },
  centre: { alignItems: 'center', justifyContent: 'center' },
  clip: { overflow: 'hidden' },
  tabular: { fontVariant: ['tabular-nums'] },
});
