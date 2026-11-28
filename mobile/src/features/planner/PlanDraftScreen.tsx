import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { IconAlertCircle } from '../../components/icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button } from '../../components/Button';
import { CatalogueImage } from '../../components/CatalogueImage';
import { ErrorState } from '../../components/ErrorState';
import { Screen } from '../../components/Screen';
import { Skeleton } from '../../components/Skeleton';
import { Text } from '../../components/Text';
import type { RootStackParamList } from '../../navigation/types';
import { errorMessage, isAborted, isUnauthorized } from '../../services/apiErrors';
import { useCreateDraftMutation, useSavePlanMutation } from '../../services/backendApi';
import type { PlanDraft, SavePlanRequest } from '../../services/backendTypes';
import { useGetCitiesQuery } from '../../services/catalogueApi';
import { useTheme } from '../../theme/useTheme';
import { HERO_RATIO } from '../city/CitySections';
import { dayDate, formatTripDates } from '../trips/dates';
import { PlanDays } from '../trips/PlanDays';
import { TripHeader } from '../trips/TripHeader';
import { newIdempotencyKey, toSavedPlan } from './savePayload';

const ICON_SIZE = 20;
const INDICATOR_WIDTH = 160;
const INDICATOR_HEIGHT = 4;

// The server's own default title ("Jaipur: 2 days"), so the draft reads the same as the saved trip will.
const draftTitle = (city: string, days: number) => `${city}: ${days} ${days === 1 ? 'day' : 'days'}`;

function Generating({ cityTitle, days, citySlug, onCancel }: { cityTitle: string; days: number; citySlug: string; onCancel: () => void }) {
  const { colors, spacing } = useTheme();
  const { data: cities } = useGetCitiesQuery();
  const hero = cities?.find(city => city.slug === citySlug)?.hero ?? null;
  return (
    <View style={{ gap: spacing[4] }}>
      <View>
        <CatalogueImage photo={hero} aspectRatio={HERO_RATIO} />
        <View style={[styles.scrim, { backgroundColor: colors.scrim, padding: spacing[4] }]}>
          <Text variant="headlineSmall" color="onGlassInk" accessibilityLiveRegion="polite">
            {`Planning ${days} ${days === 1 ? 'day' : 'days'} in ${cityTitle}`}
          </Text>
        </View>
      </View>
      <View style={[styles.centre, { gap: spacing[3] }]}>
        {/* Honest: it pulses (still when reduced motion is on) and shows no made-up percentage. */}
        <Skeleton width={INDICATOR_WIDTH} height={INDICATOR_HEIGHT} testID="draft-indicator" />
        <Text color="onSurfaceVariant">This can take up to a minute.</Text>
        <Button label="Cancel" variant="tonal" onPress={onCancel} />
      </View>
    </View>
  );
}

/** Generating, then the draft with its ticket header and timeline. Nothing is saved until "Save trip". */
export function PlanDraftScreen({ navigation, route }: NativeStackScreenProps<RootStackParamList, 'PlanDraft'>) {
  const { request, cityTitle, settings } = route.params;
  const { colors, spacing } = useTheme();
  const [createDraft, draftState] = useCreateDraftMutation();
  const [savePlan, saveState] = useSavePlanMutation();
  // One key per draft: every retry of Save sends the same one, so a lost answer can't save the trip twice.
  const [idempotencyKey] = useState(newIdempotencyKey);
  const pending = useRef<{ abort: () => void } | null>(null);
  const saving = useRef(false);

  const start = useCallback(() => {
    pending.current = createDraft(request);
  }, [createDraft, request]);

  useEffect(() => {
    start();
    return () => pending.current?.abort(); // leaving the screen stops the request
  }, [start]);

  const draft: PlanDraft | undefined = draftState.data;
  const days = useMemo(
    () => draft?.days.map(day => ({ ...day, date: settings.startDate ? dayDate(settings.startDate, day.day) : null })) ?? [],
    [draft, settings.startDate],
  );

  function handleCancel() {
    pending.current?.abort();
    navigation.goBack();
  }

  async function handleSave() {
    // A ref, not saveState.isLoading: a second tap can arrive before the first has re-rendered the button as busy.
    if (!draft || saving.current) {
      return;
    }
    saving.current = true;
    const body: SavePlanRequest = {
      ...request,
      plan: toSavedPlan(draft.days),
      // Only these two: the draft's generated_by has more (fallback_reason), and the server refuses extra fields.
      generated_by: { provider: draft.generated_by.provider, prompt_version: draft.generated_by.prompt_version },
      travellers: settings.travellers,
      budget_minor: settings.budgetMinor,
      budget_currency: settings.currency,
      ...(settings.startDate ? { start_date: settings.startDate } : {}),
    };
    const result = await savePlan({ body, idempotencyKey });
    saving.current = false; // a failed save can be tried again, with the same key
    if (result.data) {
      navigation.replace('Trip', { tripId: result.data.trip_id });
    }
  }

  const content = () => {
    if (draftState.error && !isAborted(draftState.error)) {
      const unauthorized = isUnauthorized(draftState.error);
      return (
        <ErrorState
          message={errorMessage(draftState.error)}
          retryLabel={unauthorized ? 'Sign in' : 'Try again'}
          onRetry={unauthorized ? () => navigation.navigate('Login') : start}
        />
      );
    }
    if (!draft) {
      return <Generating cityTitle={cityTitle} days={request.days} citySlug={request.city} onCancel={handleCancel} />;
    }
    return (
      <View style={{ gap: spacing[4] }}>
        <TripHeader
          title={draftTitle(draft.city.title, request.days)}
          cover={draft.city.hero}
          cityTitle={draft.city.title}
          dates={settings.startDate ? formatTripDates(settings.startDate, request.days) : null}
          days={request.days}
          travellers={settings.travellers}
          budgetMinor={settings.budgetMinor}
          currency={settings.currency}
        />
        <PlanDays days={days} disclaimer={draft.disclaimer} credits={draft.credits} provider={draft.generated_by.provider} />
      </View>
    );
  };

  return (
    <Screen edges={['left', 'right', 'bottom']} testID="screen-plan-draft">
      <ScrollView contentContainerStyle={{ paddingBottom: spacing[4] }}>{content()}</ScrollView>
      {draft ? (
        <View style={{ gap: spacing[2] }}>
          {saveState.error ? (
            <View accessible accessibilityRole="alert" style={[styles.alert, { gap: spacing[2] }]}>
              <IconAlertCircle size={ICON_SIZE} color={colors.error} />
              <Text color="error" style={styles.fill}>
                {errorMessage(saveState.error)}
              </Text>
            </View>
          ) : null}
          <Button label="Save trip" onPress={handleSave} loading={saveState.isLoading} />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  scrim: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  centre: { alignItems: 'center' },
  alert: { flexDirection: 'row', alignItems: 'center' },
  fill: { flex: 1 },
});
