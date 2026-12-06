import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../components/Button';
import { ErrorState } from '../../components/ErrorState';
import { IconButton } from '../../components/IconButton';
import { IconAlertCircle, IconX } from '../../components/icons';
import { Text } from '../../components/Text';
import type { RootStackParamList } from '../../navigation/types';
import { errorMessage, isAborted, isUnauthorized } from '../../services/apiErrors';
import { useCreateDraftMutation, useSavePlanMutation } from '../../services/backendApi';
import type { PlanDraft, SavePlanRequest } from '../../services/backendTypes';
import { useGetCitiesQuery } from '../../services/catalogueApi';
import { useTheme } from '../../theme/useTheme';
import { dayDate, formatTripDates } from '../trips/dates';
import { PlanDays } from '../trips/PlanDays';
import { TripHeader } from '../trips/TripHeader';
import { Generating } from './Generating';
import { newIdempotencyKey, toSavedPlan } from './savePayload';

const ICON_SIZE = 20;

// The server's own default title ("Jaipur: 2 days"), so the draft reads the same as the saved trip will.
const draftTitle = (city: string, days: number) => `${city}: ${days} ${days === 1 ? 'day' : 'days'}`;

/** Generating (mockup 17), then the draft in the Trip layout (mockup 18). Nothing is saved until "Save trip". */
export function PlanDraftScreen({ navigation, route }: NativeStackScreenProps<RootStackParamList, 'PlanDraft'>) {
  const { request, cityTitle, settings } = route.params;
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const { data: cities } = useGetCitiesQuery();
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

  function handleStop() {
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

  if (draftState.error && !isAborted(draftState.error)) {
    const unauthorized = isUnauthorized(draftState.error);
    return (
      <SafeAreaView style={[styles.fill, { backgroundColor: colors.surface, padding: spacing.gutter, gap: spacing[4] }]} testID="screen-plan-draft">
        <IconButton icon={IconX} label="Close" onPress={handleStop} />
        <ErrorState
          message={errorMessage(draftState.error)}
          retryLabel={unauthorized ? 'Sign in' : 'Try again'}
          onRetry={unauthorized ? () => navigation.navigate('Login') : start}
        />
      </SafeAreaView>
    );
  }

  if (!draft) {
    return (
      <View style={[styles.fill, { backgroundColor: colors.surface }]} testID="screen-plan-draft">
        <Generating
          cityTitle={cityTitle}
          citySlug={request.city}
          days={request.days}
          interests={request.interests}
          travellers={settings.travellers}
          budgetMinor={settings.budgetMinor}
          currency={settings.currency}
          onStop={handleStop}
        />
      </View>
    );
  }

  return (
    <View style={[styles.fill, { backgroundColor: colors.surface }]} testID="screen-plan-draft">
      <ScrollView contentContainerStyle={{ gap: spacing[4], paddingBottom: spacing[4] }}>
        <TripHeader
          title={draftTitle(draft.city.title, request.days)}
          cover={draft.city.hero}
          cityTitle={draft.city.title}
          dates={settings.startDate ? formatTripDates(settings.startDate, request.days) : null}
          days={request.days}
          travellers={settings.travellers}
          onBack={handleStop}
        />
        <View style={{ paddingHorizontal: spacing.gutter }}>
          <PlanDays
            days={days}
            disclaimer={draft.disclaimer}
            credits={draft.credits}
            provider={draft.generated_by.provider}
            citySlug={draft.city.slug}
            countryIso={cities?.find(c => c.slug === draft.city.slug)?.country_iso ?? null}
            travellers={settings.travellers}
            budgetMinor={settings.budgetMinor}
            budgetCurrency={settings.currency}
          />
        </View>
      </ScrollView>
      <View style={{ gap: spacing[2], paddingHorizontal: spacing.gutter, paddingTop: spacing[2], paddingBottom: insets.bottom + spacing[3] }}>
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
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  alert: { flexDirection: 'row', alignItems: 'center' },
});
