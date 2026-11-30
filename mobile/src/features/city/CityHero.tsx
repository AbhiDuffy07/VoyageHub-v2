import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CatalogueImage } from '../../components/CatalogueImage';
import { CreditSheet } from '../../components/CreditSheet';
import { GlassView } from '../../components/GlassView';
import { IconButton } from '../../components/IconButton';
import { IconArrowLeft, IconBuildingMonument, IconInfoCircle, IconMapPin, strokeFor } from '../../components/icons';
import { Text } from '../../components/Text';
import type { CityFile, Photo } from '../../services/catalogue/types';
import { heroFade, statusFade } from '../../theme/gradient';
import { useTheme } from '../../theme/useTheme';
import { CATEGORY_ICONS, CATEGORY_LABELS } from '../catalogue/categoryDisplay';
import type { CityView } from './cityView';
import { FavouriteButton } from './FavouriteButton';

interface CityHeroProps {
  city: CityFile;
  view: CityView;
  height: number;
  /** The "N places" tile opens the full gallery: the Attractions tab. */
  onOpenGallery: () => void;
}

// DESIGN.md City: three 62 dp thumbnails, then the place-count tile on dark glass.
const THUMB = 62;
const TILE_HEIGHT = 78;
const THUMB_BORDER = 2;
const FACT_ICON = 16;
// The tile is a fixed 62 dp square: its words may grow a little, and the info bar (which grows freely) repeats the count.
const TILE_TEXT_GROWTH = 1.2;
// Large text makes the info bar taller; one thumbnail fewer keeps the column clear of it.
const LARGE_TEXT_SCALE = 1.3;

const placesText = (count: number) => (count === 1 ? 'place' : 'places');

function Fact({ icon: Icon, text }: { icon: typeof IconMapPin; text: string }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={[styles.row, { gap: spacing[2] }]}>
      <Icon size={FACT_ICON} strokeWidth={strokeFor(FACT_ICON)} color={colors.onGlassInk} />
      <Text variant="labelLarge" color="onGlassInk">
        {text}
      </Text>
    </View>
  );
}

/** City hero: the main sight full-bleed, glass buttons, the gallery column and the info bar (real facts only). */
export function CityHero({ city, view, height, onOpenGallery }: CityHeroProps) {
  const { colors, rounded, spacing, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  // One credit sheet for the hero and the thumbnails: small photos show their credit here (DESIGN.md "Photo credit").
  const [credit, setCredit] = useState<{ photo: Photo; name: string } | null>(null);
  const { hero, placeCount, topCategories } = view;
  const largeText = useWindowDimensions().fontScale >= LARGE_TEXT_SCALE;
  const thumbs = largeText ? view.thumbs.slice(0, view.thumbs.length - 1) : view.thumbs;
  const TopIcon = topCategories[0] ? CATEGORY_ICONS[topCategories[0]] : IconBuildingMonument;

  return (
    <View testID="city-hero" style={{ height, backgroundColor: colors.photoPlaceholder }}>
      <CatalogueImage photo={hero?.photo ?? null} fill accessibilityLabel={hero ? `Photo of ${hero.name}` : undefined} />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundImage: scheme === 'dark' ? heroFade(colors.surface) : statusFade(colors.onSurface) }]} />

      <View pointerEvents="box-none" style={[styles.top, { top: insets.top + spacing[2], left: spacing.gutter, right: spacing.gutter }]}>
        <View pointerEvents="box-none" style={{ gap: spacing[3] }}>
          <IconButton onPhoto icon={IconArrowLeft} label="Back" onPress={() => navigation.goBack()} />
          {hero ? (
            <View style={styles.creditSlot}>
              <IconButton compact onPhoto icon={IconInfoCircle} label={`Photo credit for ${hero.name}`} onPress={() => setCredit(hero)} />
            </View>
          ) : null}
        </View>
        <View pointerEvents="box-none" style={[styles.column, { gap: spacing[3] }]}>
          <FavouriteButton slug={city.slug} title={city.title} onPhoto />
          {thumbs.map(place => (
            <Pressable
              key={place.key}
              accessibilityRole="button"
              accessibilityLabel={`Photo of ${place.name} and its credit`}
              onPress={() => setCredit({ photo: place.photo, name: place.name })}
              style={[styles.thumb, { borderRadius: rounded.md + THUMB_BORDER, borderColor: colors.glass }]}
            >
              <View style={[styles.fill, styles.clip, { borderRadius: rounded.md }]}>
                <CatalogueImage photo={place.photo} fill />
              </View>
            </Pressable>
          ))}
          {placeCount > 0 ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`All ${placeCount} ${placesText(placeCount)}`} onPress={onOpenGallery}>
              <GlassView tone="ink" radius="md" style={[styles.tile, styles.centre]}>
                <Text variant="titleMedium" color="onGlassInk" maxFontSizeMultiplier={TILE_TEXT_GROWTH} style={styles.tabular}>
                  {placeCount}
                </Text>
                <Text variant="labelMedium" color="onGlassInk" maxFontSizeMultiplier={TILE_TEXT_GROWTH}>
                  {placesText(placeCount)}
                </Text>
              </GlassView>
            </Pressable>
          ) : null}
        </View>
      </View>

      <GlassView
        tone="ink"
        style={[styles.info, { left: spacing.gutter, right: spacing.gutter, bottom: spacing.sheetOverlap + spacing[4], padding: spacing[5], gap: spacing[2] }]}
      >
        <Text variant="displaySmall" color="onGlassInk" accessibilityRole="header" numberOfLines={2}>
          {city.title}
        </Text>
        <View style={[styles.row, styles.wrap, { columnGap: spacing[5], rowGap: spacing[2] }]}>
          {city.country_name ? <Fact icon={IconMapPin} text={city.country_name} /> : null}
          <Fact icon={IconBuildingMonument} text={`${placeCount} ${placesText(placeCount)}`} />
        </View>
        {topCategories.length > 0 ? (
          <Fact icon={TopIcon} text={`Most: ${topCategories.map(key => CATEGORY_LABELS[key].toLowerCase()).join(', ')}`} />
        ) : null}
      </GlassView>

      {credit ? <CreditSheet visible onClose={() => setCredit(null)} photo={credit.photo} name={credit.name} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  clip: { overflow: 'hidden' },
  centre: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  wrap: { flexWrap: 'wrap' },
  top: { position: 'absolute', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  creditSlot: { alignItems: 'center', width: 44 },
  column: { alignItems: 'center' },
  thumb: { width: THUMB, height: THUMB, borderWidth: THUMB_BORDER },
  tile: { width: THUMB, height: TILE_HEIGHT },
  info: { position: 'absolute' },
  tabular: { fontVariant: ['tabular-nums'] },
});
