import { useNavigation } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { CatalogueImage } from '../../components/CatalogueImage';
import { CreditSheet } from '../../components/CreditSheet';
import { GlassView } from '../../components/GlassView';
import { IconButton } from '../../components/IconButton';
import { IconArrowUpRight, IconInfoCircle, IconMapPin, strokeFor } from '../../components/icons';
import { Text } from '../../components/Text';
import { elevation } from '../../theme/elevation';
import { useReduceMotion } from '../../theme/useReduceMotion';
import { useTheme } from '../../theme/useTheme';
import { PlaceHeartButton } from '../catalogue/PlaceHeartButton';
import { placeSubtitle, toPlaceRef } from '../catalogue/placeText';
import type { ShowcasePlace } from '../catalogue/showcasePlaces';

interface HeroCarouselProps {
  heroes: ShowcasePlace[];
  index: number;
  onIndexChange: (index: number) => void;
  /** Dark mode: the photo is the full-bleed backdrop behind the header, so pages carry only the label. */
  immersive: boolean;
}

// DESIGN.md Home hero: a 392dp photo card in light mode; in dark mode the label sits near the backdrop's bottom edge.
const CARD_HEIGHT = 392;
const IMMERSIVE_HEIGHT = 268;
const ROTATE_MS = 6000;
const OPEN_SIZE = 52;
const OPEN_ICON = 24;
const PIN = 15;
const DOT = 6;
const ACTIVE_DOT = 22;
const SUBTITLE_OPACITY = 0.82;

function HeroLabel({ place }: { place: ShowcasePlace }) {
  const { colors, rounded, spacing } = useTheme();
  return (
    <GlassView pointerEvents="none" style={[styles.label, { padding: spacing[4], gap: spacing[3] }]}>
      <View style={[styles.fill, { gap: spacing[1] }]}>
        <Text variant="titleLarge" color="onGlass" numberOfLines={2}>
          {place.name}
        </Text>
        <View style={[styles.row, { gap: spacing[1] }]}>
          <IconMapPin size={PIN} strokeWidth={strokeFor(PIN)} color={colors.onGlass} />
          <Text variant="bodyMedium" color="onGlass" numberOfLines={1} style={[styles.fill, styles.dim]}>
            {placeSubtitle(place)}
          </Text>
        </View>
      </View>
      <View style={[styles.open, { borderRadius: rounded.pill, backgroundColor: colors.accent }]}>
        <IconArrowUpRight size={OPEN_ICON} strokeWidth={strokeFor(OPEN_ICON)} color={colors.onAccent} />
      </View>
    </GlassView>
  );
}

function HeroPage({ place, position, total, immersive }: { place: ShowcasePlace; position: number; total: number; immersive: boolean }) {
  const { colors, rounded, spacing, scheme } = useTheme();
  const navigation = useNavigation();
  const [creditOpen, setCreditOpen] = useState(false);
  const ref = useMemo(() => toPlaceRef(place), [place]);
  const open = () => navigation.navigate('City', { slug: place.citySlug, title: place.cityTitle });
  const label = `${place.name}, ${placeSubtitle(place)}. Featured place ${position} of ${total}`;
  const radius = rounded.sheet; // DESIGN.md Shapes: the Home hero uses 32dp corners
  return (
    <View
      style={[
        { height: immersive ? IMMERSIVE_HEIGHT : CARD_HEIGHT, borderRadius: radius },
        !immersive && { backgroundColor: colors.photoPlaceholder },
        !immersive && elevation(scheme, 2),
      ]}
    >
      <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint="Opens the city" onPress={open} style={styles.fill}>
        {immersive ? null : (
          <View style={[styles.fill, styles.clip, { borderRadius: radius }]}>
            <CatalogueImage photo={place.photo} fill />
          </View>
        )}
      </Pressable>
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { padding: spacing[3] }]}>
        <View pointerEvents="box-none" style={styles.top}>
          <IconButton compact onPhoto icon={IconInfoCircle} label={`Photo credit for ${place.name}`} onPress={() => setCreditOpen(true)} />
          <PlaceHeartButton place={ref} />
        </View>
        <HeroLabel place={place} />
      </View>
      <CreditSheet visible={creditOpen} onClose={() => setCreditOpen(false)} photo={place.photo} name={place.name} />
    </View>
  );
}

/** Home's rotating hero: one iconic real sight per featured city, with page dots. */
export function HeroCarousel({ heroes, index, onIndexChange, immersive }: HeroCarouselProps) {
  const { colors, rounded, spacing } = useTheme();
  const { width } = useWindowDimensions();
  const list = useRef<FlatList<ShowcasePlace>>(null);
  // A finger on the hero (dragging it, or tapping its heart or ⓘ) holds the current sight still.
  const [held, setHeld] = useState(false);
  const reduceMotion = useReduceMotion();
  const count = heroes.length;

  // Rotates every 6 s; never while a finger is on it, and never with reduced motion (DESIGN.md Home hero).
  // Releasing restarts the full 6 s, so a sight never changes right after a tap.
  useEffect(() => {
    if (count < 2 || held || reduceMotion !== false) {
      return undefined;
    }
    const timer = setTimeout(() => {
      const next = (index + 1) % count;
      list.current?.scrollToIndex({ index: next, animated: true });
      onIndexChange(next);
    }, ROTATE_MS);
    return () => clearTimeout(timer);
  }, [count, held, index, onIndexChange, reduceMotion]);

  const settle = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      setHeld(false);
      const page = Math.round(event.nativeEvent.contentOffset.x / width);
      if (page !== index && page >= 0 && page < count) {
        onIndexChange(page);
      }
    },
    [count, index, onIndexChange, width],
  );

  return (
    <View
      testID="home-hero-area"
      style={{ gap: spacing[1] }}
      onTouchStart={() => setHeld(true)}
      onTouchEnd={() => setHeld(false)}
      onTouchCancel={() => setHeld(false)}
    >
      <FlatList
        ref={list}
        testID="home-hero"
        data={heroes}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={item => `${item.citySlug}/${item.key}`}
        getItemLayout={(_data, i) => ({ length: width, offset: width * i, index: i })}
        onScrollBeginDrag={() => setHeld(true)}
        onMomentumScrollEnd={settle}
        // Room for the card's level-2 shadow, which the list would otherwise cut off in a hard line.
        contentContainerStyle={{ paddingTop: spacing[2], paddingBottom: spacing[6] }}
        renderItem={({ item, index: i }) => (
          <View style={{ width, paddingHorizontal: spacing.gutter }}>
            <HeroPage place={item} position={i + 1} total={count} immersive={immersive} />
          </View>
        )}
      />
      {count > 1 ? (
        <View style={[styles.dots, { gap: spacing[1] }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {heroes.map((hero, i) => (
            <View
              key={`${hero.citySlug}/${hero.key}`}
              style={{
                width: i === index ? ACTIVE_DOT : DOT,
                height: DOT,
                borderRadius: rounded.pill,
                backgroundColor: i === index ? colors.onSurface : colors.outline,
              }}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  clip: { overflow: 'hidden' },
  top: { flex: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  label: { flexDirection: 'row', alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  open: { width: OPEN_SIZE, height: OPEN_SIZE, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  dim: { opacity: SUBTITLE_OPACITY },
});
