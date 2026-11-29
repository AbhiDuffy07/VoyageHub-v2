import { useNavigation } from '@react-navigation/native';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { IconArrowUpRight, strokeFor } from '../../components/icons';
import { PhotoCard } from '../../components/PhotoCard';
import { useTheme } from '../../theme/useTheme';
import { FavouriteButton } from '../city/FavouriteButton';
import type { ShowcaseCity } from '../catalogue/showcase';

// DESIGN.md City card: 268 x 188, with an ink "open" circle.
const WIDTH = 268;
const HEIGHT = 188;
const OPEN = 36;
const OPEN_ICON = 18;

/** A featured city: its hero photo, "Country · N places" (the one real place count), and its city heart. */
export const CityPhotoCard = memo(function CityPhotoCardView({ city }: { city: ShowcaseCity }) {
  const { colors, rounded } = useTheme();
  const navigation = useNavigation();
  const count = city.placeCount === 1 ? '1 place' : `${city.placeCount} places`;
  return (
    <PhotoCard
      photo={city.photo}
      title={city.title}
      subtitle={city.countryName ? `${city.countryName} · ${count}` : count}
      subtitleIcon={null}
      titleVariant="titleMedium"
      width={WIDTH}
      height={HEIGHT}
      heart={<FavouriteButton slug={city.slug} title={city.title} onPhoto />}
      trailing={
        <View style={[styles.open, { borderRadius: rounded.pill, backgroundColor: colors.navActive }]}>
          <IconArrowUpRight size={OPEN_ICON} strokeWidth={strokeFor(OPEN_ICON)} color={colors.onNavActive} />
        </View>
      }
      onPress={() => navigation.navigate('City', { slug: city.slug, title: city.title })}
    />
  );
});

const styles = StyleSheet.create({ open: { width: OPEN, height: OPEN, alignItems: 'center', justifyContent: 'center' } });
