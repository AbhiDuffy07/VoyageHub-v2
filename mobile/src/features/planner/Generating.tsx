import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '../../components/Button';
import { IconButton } from '../../components/IconButton';
import { IconCheck, IconX, strokeFor } from '../../components/icons';
import { formatMoney } from '../../components/MoneyText';
import { Text } from '../../components/Text';
import type { Interest } from '../../services/backendTypes';
import { useGetCityQuery } from '../../services/catalogueApi';
import { useTheme } from '../../theme/useTheme';
import { MapPreview } from '../catalogue/MapPreview';
import { buildShowcasePlaces } from '../catalogue/showcasePlaces';
import { generatingRoute } from './generatingRoute';

interface GeneratingProps {
  cityTitle: string;
  citySlug: string;
  days: number;
  interests: readonly Interest[];
  travellers: number;
  budgetMinor: number;
  currency: string;
  onStop: () => void;
}

const ROUTE_STOPS = 5;
const MAP_HEIGHT = 300;
// With large text the steps (the progress) would sit below the fold, so the map gives up some height.
const LARGE_TEXT_SCALE = 1.3;
const LARGE_TEXT_MAP_HEIGHT = 180;
// The planner answers in one request, so the steps move on a clock; the last one waits for the real answer.
const STEP_MS = 2400;
const DISC = 28;
const HALO = 8;
const CHECK = 16;
const RING = 2;

type StepState = 'done' | 'now' | 'todo';

function StepRow({ state, text }: { state: StepState; text: string }) {
  const { colors, spacing } = useTheme();
  const disc = (() => {
    if (state === 'done') {
      return (
        <View style={[styles.disc, { width: DISC, height: DISC, borderRadius: DISC, backgroundColor: colors.navActive }]}>
          <IconCheck size={CHECK} strokeWidth={strokeFor(CHECK)} color={colors.onNavActive} />
        </View>
      );
    }
    if (state === 'now') {
      // Lime with an ink ring and centre inside a soft halo: readable without the lime (DESIGN.md Lime Rule).
      return (
        <View style={[styles.disc, { width: DISC + HALO, height: DISC + HALO, borderRadius: DISC, margin: -HALO / 2, backgroundColor: colors.accentContainer }]}>
          <View style={[styles.disc, { width: DISC, height: DISC, borderRadius: DISC, borderWidth: RING, borderColor: colors.primary, backgroundColor: colors.accent }]}>
            <View style={{ width: DISC / 4, height: DISC / 4, borderRadius: DISC, backgroundColor: colors.onAccent }} />
          </View>
        </View>
      );
    }
    return <View style={[styles.disc, { width: DISC, height: DISC, borderRadius: DISC, borderWidth: RING, borderColor: colors.outlineVariant }]} />;
  })();
  const spoken = state === 'done' ? 'Done' : state === 'now' ? 'Now' : 'Next';
  return (
    <View accessible accessibilityLabel={`${spoken}: ${text}`} accessibilityLiveRegion={state === 'now' ? 'polite' : 'none'} style={[styles.row, { gap: spacing[4] }]}>
      {disc}
      <Text color={state === 'todo' ? 'onSurfaceVariant' : 'onSurface'} style={styles.fill}>
        {text}
      </Text>
    </View>
  );
}

/** Mockup 17: the map draws a route between real places while the plan is drafted. Nothing is saved yet. */
export function Generating({ cityTitle, citySlug, days, interests, travellers, budgetMinor, currency, onStop }: GeneratingProps) {
  const { spacing } = useTheme();
  const largeText = useWindowDimensions().fontScale >= LARGE_TEXT_SCALE;
  const { data: city } = useGetCityQuery(citySlug);
  const places = useMemo(() => (city ? buildShowcasePlaces(city) : []), [city]);
  const route = useMemo(() => generatingRoute(places, ROUTE_STOPS), [places]);
  const [step, setStep] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setStep(current => Math.min(current + 1, 3)), STEP_MS);
    return () => clearInterval(timer);
  }, []);

  const daysText = `${days} ${days === 1 ? 'day' : 'days'}`;
  const people = `${travellers} ${travellers === 1 ? 'person' : 'people'}`;
  const steps = [
    places.length ? `Looking through ${places.length} ${cityTitle} places` : `Looking through ${cityTitle} places`,
    interests.length ? `Matching your interests: ${interests.join(', ')}` : 'Choosing a mix of sights',
    `Arranging ${daysText} by area`,
    `Adding prices to compare with your ${formatMoney(budgetMinor, currency)} for ${people}`,
  ];
  const state = (i: number): StepState => (i < step ? 'done' : i === step ? 'now' : 'todo');

  return (
    <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={[styles.fill, { padding: spacing.gutter, gap: spacing[4] }]} testID="generating">
      <IconButton icon={IconX} label="Stop drafting and close" onPress={onStop} />
      <ScrollView contentContainerStyle={{ gap: spacing[5] }}>
        <MapPreview
          places={[]}
          selectedKey={null}
          onSelect={() => undefined}
          route={route}
          drawn={step}
          routePins="progress"
          label={`Map preview · places in ${cityTitle}`}
          style={{ height: largeText ? LARGE_TEXT_MAP_HEIGHT : MAP_HEIGHT }}
        />
        <View style={{ gap: spacing[2] }}>
          <Text variant="headlineSmall" accessibilityRole="header">
            {`Drafting your ${daysText} in ${cityTitle}`}
          </Text>
          <Text color="onSurfaceVariant">Picking real places and putting each day in one part of the city. This can take up to a minute.</Text>
        </View>
        <View style={{ gap: spacing[5] }}>
          {steps.map((text, i) => (
            <StepRow key={text} state={state(i)} text={text} />
          ))}
        </View>
      </ScrollView>
      <View style={{ gap: spacing[2] }}>
        <Text variant="bodySmall" color="onSurfaceVariant" style={styles.centre}>
          Leaving this screen stops the draft. Nothing is saved until you tap Save trip.
        </Text>
        <Button label="Stop drafting" variant="tonal" onPress={onStop} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  disc: { alignItems: 'center', justifyContent: 'center' },
  centre: { textAlign: 'center' },
});
