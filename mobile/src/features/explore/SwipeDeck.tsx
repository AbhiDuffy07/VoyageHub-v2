import { useNavigation } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { interpolate, runOnJS, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { Button } from '../../components/Button';
import { CatalogueImage } from '../../components/CatalogueImage';
import { CreditSheet } from '../../components/CreditSheet';
import { GlassView } from '../../components/GlassView';
import { IconButton } from '../../components/IconButton';
import { IconArrowRight, IconHeart, IconInfoCircle, IconMapPin, IconX, strokeFor } from '../../components/icons';
import { Text } from '../../components/Text';
import { elevation } from '../../theme/elevation';
import { useReduceMotion } from '../../theme/useReduceMotion';
import { useTheme } from '../../theme/useTheme';
import { CATEGORY_ICONS } from '../catalogue/categoryIcons';
import { CATEGORY_LABELS } from '../catalogue/interimCategory';
import { PlaceHeartButton } from '../catalogue/PlaceHeartButton';
import { placeSubtitle, toPlaceRef } from '../catalogue/placeText';
import type { ShowcasePlace } from '../catalogue/showcasePlaces';
import { useSavedPlace } from '../catalogue/useSavedPlace';

interface SwipeDeckProps {
  places: ShowcasePlace[];
  /** Changes when the deck is replaced (another category), so it starts again from the first card. */
  deckKey: string;
}

// DESIGN.md Explore card stack: front card 340 x 462 (scaled to the screen), 32dp corners, two cards peeking.
const CARD_RATIO = 462 / 340;
const SIDE_INSET = 36;
const TOP_INSET = 30;
const MAX_TILT = 8;
// DESIGN.md motion `stack-swipe`: spring damping 18, stiffness 180; dismissed at 35% of the width or above 800 dp/s.
const SPRING = { damping: 18, stiffness: 180 };
const DISMISS_SHARE = 0.35;
const DISMISS_VELOCITY = 800;
const FLY_MS = 220;
const FADE_MS = 150;
// The two peeking cards: rotation, sideways shift and inset, from the mockup.
const PEEKS = [
  { rotate: -6, shift: -26, inset: 8 },
  { rotate: 8, shift: 30, inset: 0 },
] as const;
const CONTROL = 64;
const CONTROL_ICON = 26;
const TAG_ICON = 15;
const PIN = 15;
const SEE_MORE_DISC = 40;
const SUBTITLE_OPACITY = 0.82;

type Direction = 'left' | 'right';

function FrontCardFace({ place }: { place: ShowcasePlace }) {
  const { colors, rounded, spacing } = useTheme();
  const navigation = useNavigation();
  const [creditOpen, setCreditOpen] = useState(false);
  const ref = useMemo(() => toPlaceRef(place), [place]);
  const CategoryIcon = CATEGORY_ICONS[place.category];
  return (
    <>
      <View style={[StyleSheet.absoluteFill, styles.clip, { borderRadius: rounded.sheet }]}>
        <CatalogueImage photo={place.photo} fill accessibilityLabel={place.name} />
      </View>
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { padding: spacing[3] }]}>
        <View pointerEvents="box-none" style={styles.top}>
          <IconButton compact onPhoto icon={IconInfoCircle} label={`Photo credit for ${place.name}`} onPress={() => setCreditOpen(true)} />
          <PlaceHeartButton place={ref} />
        </View>
        <GlassView style={{ padding: spacing[4], gap: spacing[2] }}>
          <View style={[styles.tag, { gap: spacing[1], paddingHorizontal: spacing[3], borderRadius: rounded.pill, backgroundColor: colors.surfaceContainerLowest }]}>
            <CategoryIcon size={TAG_ICON} strokeWidth={strokeFor(TAG_ICON)} color={colors.onSurface} />
            <Text variant="labelMedium">{CATEGORY_LABELS[place.category]}</Text>
          </View>
          <Text variant="headlineSmall" color="onGlass" numberOfLines={2}>
            {place.name}
          </Text>
          <View style={[styles.row, { gap: spacing[1] }]}>
            <IconMapPin size={PIN} strokeWidth={strokeFor(PIN)} color={colors.onGlass} />
            <Text variant="bodyMedium" color="onGlass" numberOfLines={1} style={[styles.fill, styles.dim]}>
              {placeSubtitle(place)}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`See more about ${place.name}`}
            accessibilityHint={`Opens ${place.cityTitle}`}
            onPress={() => navigation.navigate('City', { slug: place.citySlug, title: place.cityTitle })}
            style={[
              styles.seeMore,
              { borderRadius: rounded.pill, backgroundColor: colors.primary, paddingLeft: spacing[5], paddingRight: spacing[1], marginTop: spacing[2] },
            ]}
          >
            <Text variant="labelLarge" color="onPrimary">
              See more
            </Text>
            <View style={[styles.disc, { borderRadius: rounded.pill, backgroundColor: colors.accent }]}>
              <IconArrowRight size={PIN + 5} strokeWidth={strokeFor(PIN + 5)} color={colors.onAccent} />
            </View>
          </Pressable>
        </GlassView>
      </View>
      <CreditSheet visible={creditOpen} onClose={() => setCreditOpen(false)} photo={place.photo} name={place.name} />
    </>
  );
}

/** Explore's card stack: swipe right (or ♥) saves, swipe left (or ✕) skips. Buttons do everything a swipe does. */
export function SwipeDeck({ places, deckKey }: SwipeDeckProps) {
  const { colors, rounded, spacing, scheme } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const reduceMotion = useReduceMotion() !== false; // until the setting is read, don't fly cards around
  const [position, setPosition] = useState(0);
  const [area, setArea] = useState({ width: 0, height: 0 });
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const fade = useSharedValue(1);
  // True from the moment a card starts leaving until the next one is in front. Swipes and button presses made
  // meanwhile are ignored, so one action moves exactly one card (and saves at most one place).
  const leaving = useSharedValue(false);

  useEffect(() => {
    setPosition(0);
    leaving.value = false;
  }, [deckKey, leaving]);

  const current = places[position];
  const saved = useSavedPlace(current ? toPlaceRef(current) : { citySlug: '', key: '', wikidataQid: null, name: '' });

  // The card fills the width, unless the height (minus the controls just below it) is shorter.
  const controlsTop = (height: number) => TOP_INSET + height + spacing[3];
  const cardWidth = Math.max(0, Math.min(area.width - SIDE_INSET * 2, (area.height - controlsTop(0) - CONTROL) / CARD_RATIO));
  const cardHeight = cardWidth * CARD_RATIO;

  const advance = useCallback(
    (direction: Direction) => {
      if (direction === 'right' && current) {
        saved.setSaved(true).catch(() => undefined); // errors are shown by the hook; the deck still moves on
      }
      x.value = 0;
      y.value = 0;
      setPosition(p => p + 1);
      leaving.value = false;
    },
    [current, leaving, saved, x, y],
  );

  // An animation that was interrupted (done = false) leaves the card where it is, ready again.
  const flyOut = useCallback(
    (direction: Direction) => {
      'worklet';
      x.value = withTiming((direction === 'right' ? 1 : -1) * windowWidth * 1.5, { duration: FLY_MS }, done => {
        if (done) {
          runOnJS(advance)(direction);
        } else {
          leaving.value = false;
        }
      });
    },
    [advance, leaving, windowWidth, x],
  );

  const dismiss = useCallback(
    (direction: Direction) => {
      if (leaving.value) {
        return; // the previous card is still on its way out
      }
      leaving.value = true;
      if (reduceMotion) {
        // Reduced motion: a short cross-fade instead of flying the card away (DESIGN.md Motion).
        fade.value = withTiming(0, { duration: FADE_MS }, done => {
          if (done) {
            runOnJS(advance)(direction);
          } else {
            leaving.value = false;
          }
          fade.value = withTiming(1, { duration: FADE_MS });
        });
        return;
      }
      flyOut(direction);
    },
    [advance, fade, flyOut, leaving, reduceMotion],
  );

  const pan = Gesture.Pan()
    .enabled(!reduceMotion && Boolean(current))
    .onUpdate(event => {
      if (leaving.value) {
        return; // a finger on the next card while this one is still leaving
      }
      x.value = event.translationX;
      y.value = event.translationY * 0.2;
    })
    .onEnd(event => {
      if (leaving.value) {
        return;
      }
      const far = Math.abs(event.translationX) > area.width * DISMISS_SHARE;
      const fast = Math.abs(event.velocityX) > DISMISS_VELOCITY;
      if (far || fast) {
        leaving.value = true;
        flyOut(event.translationX > 0 ? 'right' : 'left');
      } else {
        x.value = withSpring(0, SPRING);
        y.value = withSpring(0, SPRING);
      }
    });

  const frontStyle = useAnimatedStyle(() => ({
    opacity: fade.value,
    transform: [
      { translateX: x.value },
      { translateY: y.value },
      { rotate: `${interpolate(x.value, [-windowWidth, 0, windowWidth], [-MAX_TILT, 0, MAX_TILT])}deg` },
    ],
  }));

  const onLayout = (event: LayoutChangeEvent) => setArea({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height });
  const total = places.length;

  if (!current) {
    return (
      <View style={[styles.fill, styles.centre, { gap: spacing[4], padding: spacing.gutter }]}>
        <Text variant="titleLarge" accessibilityRole="header">
          {total === 0 ? 'No places here yet' : `You've seen all ${total} places`}
        </Text>
        <Text color="onSurfaceVariant" style={styles.centreText}>
          {total === 0 ? 'Try another category.' : 'Saved places stay saved. Start again, or pick another category.'}
        </Text>
        {total > 0 ? <Button variant="tonal" label="Start again" onPress={() => setPosition(0)} /> : null}
      </View>
    );
  }

  const left = (area.width - cardWidth) / 2;
  const peeks = places.slice(position + 1, position + 1 + PEEKS.length);
  return (
    <View testID="explore-stack" style={styles.fill} onLayout={onLayout}>
        {cardWidth > 0
          ? [...peeks].reverse().map((peek, i) => {
              const style = PEEKS[peeks.length - 1 - i];
              return (
                <View
                  key={`${peek.citySlug}/${peek.key}`}
                  importantForAccessibility="no-hide-descendants"
                  accessibilityElementsHidden
                  style={[
                    styles.card,
                    {
                      left: left + style.shift - style.inset,
                      top: style.inset,
                      width: cardWidth + style.inset * 2,
                      height: cardHeight - style.inset,
                      borderRadius: rounded.sheet,
                      backgroundColor: colors.photoPlaceholder,
                      transform: [{ rotate: `${style.rotate}deg` }],
                    },
                    elevation(scheme, 2),
                  ]}
                >
                  <View style={[StyleSheet.absoluteFill, styles.clip, { borderRadius: rounded.sheet }]}>
                    <CatalogueImage photo={peek.photo} fill />
                  </View>
                </View>
              );
            })
          : null}
        {cardWidth > 0 ? (
          <GestureDetector gesture={pan}>
            <Animated.View
              key={`${current.citySlug}/${current.key}`}
              testID="explore-front-card"
              style={[
                styles.card,
                { left, top: TOP_INSET, width: cardWidth, height: cardHeight, borderRadius: rounded.sheet, backgroundColor: colors.photoPlaceholder },
                elevation(scheme, 2),
                frontStyle,
              ]}
            >
              <FrontCardFace place={current} />
            </Animated.View>
          </GestureDetector>
        ) : null}
      <View style={[styles.row, styles.controls, { top: controlsTop(cardHeight), paddingHorizontal: spacing.gutter, gap: spacing[3] }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Skip ${current.name}`}
          onPress={() => dismiss('left')}
          style={[
            styles.control,
            { borderRadius: rounded.pill, backgroundColor: colors.surfaceContainerLowest },
            elevation(scheme, 1),
            scheme === 'dark' && { borderWidth: StyleSheet.hairlineWidth, borderColor: colors.outlineVariant },
          ]}
        >
          <IconX size={CONTROL_ICON} strokeWidth={strokeFor(CONTROL_ICON)} color={colors.onSurface} />
        </Pressable>
        <View style={[styles.fill, styles.centre]}>
          <Text variant="labelLarge" style={styles.tabular} accessibilityLiveRegion="polite">
            {`${position + 1} of ${total}`}
          </Text>
          <Text variant="bodySmall" color="onSurfaceVariant" style={styles.centreText}>
            Swipe right to save, left to skip
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Save ${current.name} and show the next place`}
          onPress={() => dismiss('right')}
          style={[styles.control, { borderRadius: rounded.pill, backgroundColor: colors.accent }]}
        >
          <IconHeart size={CONTROL_ICON} strokeWidth={strokeFor(CONTROL_ICON)} color={colors.onAccent} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  centre: { alignItems: 'center', justifyContent: 'center' },
  centreText: { textAlign: 'center' },
  clip: { overflow: 'hidden' },
  card: { position: 'absolute' },
  controls: { position: 'absolute', left: 0, right: 0 },
  top: { flex: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center' },
  tag: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', minHeight: SEE_MORE_DISC - 8 },
  seeMore: { minHeight: SEE_MORE_DISC + 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  disc: { width: SEE_MORE_DISC, height: SEE_MORE_DISC, alignItems: 'center', justifyContent: 'center' },
  control: { width: CONTROL, height: CONTROL, alignItems: 'center', justifyContent: 'center' },
  dim: { opacity: SUBTITLE_OPACITY },
  tabular: { fontVariant: ['tabular-nums'] },
});
