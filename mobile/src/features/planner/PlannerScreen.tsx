import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '../../components/Button';
import { CatalogueImage } from '../../components/CatalogueImage';
import { Chip } from '../../components/Chip';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { IconCalendar, IconHeart, IconMapPin, IconSearchOff, IconUsers, IconWallet, strokeFor } from '../../components/icons';
import { Skeleton } from '../../components/Skeleton';
import { Stepper } from '../../components/Stepper';
import { Text } from '../../components/Text';
import { TextField } from '../../components/TextField';
import type { RootStackParamList } from '../../navigation/types';
import { INTERESTS, type Interest, type Pace } from '../../services/backendTypes';
import { useGetCitiesQuery, useGetCityQuery } from '../../services/catalogueApi';
import type { IndexCity } from '../../services/catalogue/types';
import { useAppSelector } from '../../store';
import { elevation } from '../../theme/elevation';
import { useTheme } from '../../theme/useTheme';
import { countryName, searchCities } from '../catalogue/search';
import { formatTripDates, fromIsoDate, toIsoDate } from '../trips/dates';
import { CURRENCIES, parseBudget } from './budget';
import { checkedPlanDays } from './cityDays';
import { BigStepper, DestinationCard, PlannerHeader, Question, STEP_COUNT, UpcomingSteps } from './PlannerParts';

const MAX_DAYS = 14;
const MIN_DAYS = 1;
const DEFAULT_DAYS = 3;
const MAX_TRAVELLERS = 50;
const MAX_INTERESTS = 6;
const MAX_RESULTS = 5;
const THUMB_SIZE = 56;
const ICON = 22;
const HAIRLINE = 1;
// api-contract.md: the server refuses a start date after 2100-12-31.
const LAST_START_DATE = new Date(2100, 11, 31);

const PACES: { value: Pace; label: string }[] = [
  { value: 'relaxed', label: 'Relaxed' },
  { value: 'standard', label: 'Standard' },
  { value: 'packed', label: 'Packed' },
];

const QUICK_DAYS = [
  { days: 2, label: 'Weekend · 2 days' },
  { days: 4, label: '4 days' },
  { days: 7, label: 'A week · 7 days' },
];

const STEPS = [
  { number: 1, title: 'Where to', icon: IconMapPin },
  { number: 2, title: 'How long', icon: IconCalendar },
  { number: 3, title: 'Who’s going', icon: IconUsers },
  { number: 4, title: 'Your budget', icon: IconWallet },
  { number: 5, title: 'What you enjoy', icon: IconHeart },
];

const capitalise = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

function CityRow({ city, onPress }: { city: IndexCity; onPress: () => void }) {
  const { spacing } = useTheme();
  const country = countryName(city);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={country ? `${city.title}, ${country}` : city.title} onPress={onPress} style={[styles.row, { gap: spacing[3] }]}>
      <CatalogueImage photo={city.hero} aspectRatio={1} width={THUMB_SIZE} />
      <View style={styles.fill}>
        <Text variant="titleSmall">{city.title}</Text>
        {country ? (
          <Text variant="bodySmall" color="onSurfaceVariant">
            {country}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

/** Mockup 16 Planner: five short steps. Nothing is sent until "Generate plan"; the request payload is unchanged. */
export function PlannerScreen({ navigation, route }: NativeStackScreenProps<RootStackParamList, 'Planner'>) {
  const { colors, rounded, spacing, scheme } = useTheme();
  const signedIn = useAppSelector(state => state.auth.status === 'signedIn');
  const homeCurrency = useAppSelector(state => state.preferences.homeCurrency);
  const { data: cities, isLoading, isError, refetch } = useGetCitiesQuery();

  const [step, setStep] = useState(route.params?.city ? 2 : 1);
  const [query, setQuery] = useState('');
  const [chosenSlug, setChosenSlug] = useState<string | null>(route.params?.city ?? null);
  const [startDate, setStartDate] = useState<string | null>(null);
  const [days, setDays] = useState(DEFAULT_DAYS);
  const [pace, setPace] = useState<Pace>('standard');
  const [interests, setInterests] = useState<Interest[]>([]);
  const [travellers, setTravellers] = useState(1);
  const [budgetText, setBudgetText] = useState('');
  const [currency, setCurrency] = useState(homeCurrency);
  const [tried, setTried] = useState<number | null>(null); // the step whose Continue was tapped with a problem

  const plannable = (cities ?? []).filter(city => city.tier === 'plannable');
  const chosen = plannable.find(city => city.slug === chosenSlug) ?? null;
  const { data: cityFile } = useGetCityQuery(chosen?.slug ?? '', { skip: !chosen });
  const planDays = cityFile && cityFile.slug === chosen?.slug ? checkedPlanDays(cityFile.blocks) : 0;
  const results = query.trim() ? searchCities(plannable, query).slice(0, MAX_RESULTS) : [];
  const budget = parseBudget(budgetText, currency);
  const cityError = tried === 1 && !chosen ? 'Choose a city to plan.' : null;
  const budgetError = tried === 4 && !budget.ok ? budget.message : null;

  // Android Back goes to the previous step first, then closes the planner. The planner stays mounted under the
  // draft and the saved trip, so it only takes Back while it is the screen on top.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (navigation.isFocused() && step > 1) {
        setStep(step - 1);
        return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [navigation, step]);

  function pickDate() {
    // shortcut: Android's system dialog only. iOS (later) gets the inline DateTimePicker instead.
    DateTimePickerAndroid.open({
      value: startDate ? fromIsoDate(startDate) : new Date(),
      mode: 'date',
      minimumDate: new Date(),
      maximumDate: LAST_START_DATE,
      onChange: (event, date) => {
        if (event.type === 'set' && date) {
          setStartDate(toIsoDate(date));
        }
      },
    });
  }

  function toggleInterest(interest: Interest) {
    setInterests(current => {
      if (current.includes(interest)) {
        return current.filter(item => item !== interest);
      }
      return current.length >= MAX_INTERESTS ? current : [...current, interest];
    });
  }

  function handleGenerate() {
    if (!chosen || !budget.ok) {
      return;
    }
    if (!signedIn) {
      navigation.navigate('Login'); // the answers stay as they are: this screen stays mounted under the sign-in modal
      return;
    }
    navigation.navigate('PlanDraft', {
      request: { city: chosen.slug, days, pace, interests },
      cityTitle: chosen.title,
      settings: { travellers, budgetMinor: budget.minor, currency, startDate },
    });
  }

  function handleContinue() {
    if (!chosen) {
      // Also past step 1: a city passed in from elsewhere may not be plannable.
      setStep(1);
      setTried(1);
      return;
    }
    if (step === 4 && !budget.ok) {
      setTried(step);
      return;
    }
    setTried(null);
    if (step === STEP_COUNT) {
      handleGenerate();
      return;
    }
    setStep(step + 1);
  }

  const card = [
    { borderRadius: rounded.card, backgroundColor: colors.surfaceContainerLowest, padding: spacing[4] },
    elevation(scheme, 1),
    scheme === 'dark' && { borderWidth: HAIRLINE, borderColor: colors.outlineVariant },
  ];

  const body = () => {
    switch (step) {
      case 1:
        return (
          <Question title="Where to?" hint="Cities in VoyageHub with real places to plan from.">
            {isLoading ? <Skeleton height={THUMB_SIZE} testID="planner-cities-loading" /> : null}
            {isError ? <ErrorState message="Couldn't load the cities. Check your connection and try again." onRetry={refetch} /> : null}
            {chosen ? <DestinationCard city={chosen} onChange={() => setChosenSlug(null)} /> : null}
            {!chosen && cities ? (
              <>
                <TextField label="Destination" placeholder="Search cities" value={query} onChangeText={setQuery} autoCorrect={false} error={cityError} />
                {results.map(city => (
                  <CityRow
                    key={city.slug}
                    city={city}
                    onPress={() => {
                      setChosenSlug(city.slug);
                      setQuery('');
                      setTried(null);
                    }}
                  />
                ))}
                {query.trim() && results.length === 0 ? <EmptyState icon={IconSearchOff} message={`No city found for "${query.trim()}".`} /> : null}
              </>
            ) : null}
          </Question>
        );
      case 2:
        return (
          <Question title="How long is the trip?" hint="Count the first and last day. You can add dates later.">
            {planDays > 0 ? (
              <Text color="onSurfaceVariant">{`This city has plans for up to ${planDays} ${planDays === 1 ? 'day' : 'days'}. Longer trips get free days.`}</Text>
            ) : null}
            <BigStepper noun="days" singular="day" value={days} min={MIN_DAYS} max={MAX_DAYS} onChange={setDays} />
            <View style={[styles.wrap, { gap: spacing[2] }]}>
              {QUICK_DAYS.map(quick => (
                <Chip key={quick.days} label={quick.label} selected={days === quick.days} onPress={() => setDays(quick.days)} />
              ))}
            </View>
            <View style={[card, styles.row, { gap: spacing[3] }]}>
              <IconCalendar size={ICON} strokeWidth={strokeFor(ICON)} color={colors.onSurface} />
              <View style={styles.fill}>
                <Text variant="titleSmall">I know my dates</Text>
                <Text variant="bodySmall" color="onSurfaceVariant">
                  {startDate ? formatTripDates(startDate, days) : 'Optional. Plans without dates go under No dates yet.'}
                </Text>
              </View>
              <Switch
                accessibilityLabel="I know my dates"
                value={startDate !== null}
                onValueChange={on => (on ? pickDate() : setStartDate(null))}
                trackColor={{ false: colors.surfaceContainerHigh, true: colors.primary }}
                thumbColor={startDate !== null ? colors.accent : colors.outline}
              />
            </View>
            {startDate ? <Button label="Change the start date" variant="text" onPress={pickDate} /> : null}
          </Question>
        );
      case 3:
        return (
          <Question title="Who’s going?" hint="Everyone on the trip, you included.">
            <View style={card}>
              <Stepper label="Travellers" value={travellers} min={1} max={MAX_TRAVELLERS} onChange={setTravellers} />
            </View>
          </Question>
        );
      case 4:
        return (
          <Question title="What’s your budget?" hint="For the whole trip and everyone on it, in the currency you think in.">
            <TextField label="Budget" keyboardType="decimal-pad" value={budgetText} onChangeText={setBudgetText} placeholder="For example 25000" error={budgetError} />
            <View style={[styles.wrap, { gap: spacing[2] }]}>
              {CURRENCIES.map(({ code }) => (
                <Chip key={code} label={code} selected={currency === code} onPress={() => setCurrency(code)} />
              ))}
            </View>
          </Question>
        );
      default:
        return (
          <Question title="What do you enjoy?" hint={`Pick up to ${MAX_INTERESTS}. Leave them all off for a mix.`}>
            <View style={[styles.wrap, { gap: spacing[2] }]}>
              {INTERESTS.map(interest => (
                <Chip key={interest} label={capitalise(interest)} selected={interests.includes(interest)} onPress={() => toggleInterest(interest)} />
              ))}
            </View>
            <Text variant="bodySmall" color="onSurfaceVariant">{`${interests.length} of ${MAX_INTERESTS} chosen`}</Text>
            <Text variant="titleMedium" accessibilityRole="header">
              Pace
            </Text>
            <View style={[styles.wrap, { gap: spacing[2] }]}>
              {PACES.map(({ value, label }) => (
                <Chip key={value} label={label} selected={pace === value} onPress={() => setPace(value)} />
              ))}
            </View>
          </Question>
        );
    }
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={[styles.fill, { backgroundColor: colors.surface, padding: spacing.gutter, gap: spacing[4] }]} testID="screen-planner">
      <PlannerHeader step={step} onClose={() => navigation.goBack()} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing[6], paddingBottom: spacing[4] }}>
        {step > 1 && chosen ? <DestinationCard city={chosen} onChange={() => setStep(1)} /> : null}
        {body()}
        <UpcomingSteps steps={STEPS.filter(s => s.number > step)} />
      </ScrollView>
      <Button label={step === STEP_COUNT ? 'Generate plan' : 'Continue'} onPress={handleContinue} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  fill: { flex: 1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
});
