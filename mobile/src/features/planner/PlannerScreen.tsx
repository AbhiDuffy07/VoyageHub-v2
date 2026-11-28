import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button } from '../../components/Button';
import { CatalogueImage } from '../../components/CatalogueImage';
import { Chip } from '../../components/Chip';
import { ErrorState } from '../../components/ErrorState';
import { Screen } from '../../components/Screen';
import { Skeleton } from '../../components/Skeleton';
import { Stepper } from '../../components/Stepper';
import { Text } from '../../components/Text';
import { TextField } from '../../components/TextField';
import type { RootStackParamList } from '../../navigation/types';
import { INTERESTS, type Interest, type Pace } from '../../services/backendTypes';
import { useGetCitiesQuery } from '../../services/catalogueApi';
import type { IndexCity } from '../../services/catalogue/types';
import { useAppSelector } from '../../store';
import { useTheme } from '../../theme/useTheme';
import { countryName, searchCities } from '../catalogue/search';
import { formatTripDates, fromIsoDate, toIsoDate } from '../trips/dates';
import { CURRENCIES, parseBudget } from './budget';

const MAX_DAYS = 14;
const MIN_DAYS = 1;
const DEFAULT_DAYS = 3;
const MAX_TRAVELLERS = 50;
const MAX_INTERESTS = 6;
const MAX_RESULTS = 5;
const THUMB_SIZE = 56;
// api-contract.md: the server refuses a start date after 2100-12-31.
const LAST_START_DATE = new Date(2100, 11, 31);

const PACES: { value: Pace; label: string }[] = [
  { value: 'relaxed', label: 'Relaxed' },
  { value: 'standard', label: 'Standard' },
  { value: 'packed', label: 'Packed' },
];

const capitalise = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

function Section({ title, children }: { title: string; children: ReactNode }) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing[2] }}>
      <Text variant="titleMedium" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

function CityRow({ city, onPress }: { city: IndexCity; onPress?: () => void }) {
  const { spacing } = useTheme();
  const country = countryName(city);
  const content = (
    <View style={[styles.row, { gap: spacing[3] }]}>
      <CatalogueImage photo={city.hero} aspectRatio={1} width={THUMB_SIZE} />
      <View style={styles.fill}>
        <Text variant="titleSmall">{city.title}</Text>
        {country ? (
          <Text variant="bodySmall" color="onSurfaceVariant">
            {country}
          </Text>
        ) : null}
      </View>
    </View>
  );
  if (!onPress) {
    return content;
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={country ? `${city.title}, ${country}` : city.title} onPress={onPress}>
      {content}
    </Pressable>
  );
}

/** S15 Planner: everything the plan and the saved trip need, in one form. Nothing is sent until "Generate plan". */
export function PlannerScreen({ navigation, route }: NativeStackScreenProps<RootStackParamList, 'Planner'>) {
  const { spacing } = useTheme();
  const signedIn = useAppSelector(state => state.auth.status === 'signedIn');
  const { data: cities, isLoading, isError, refetch } = useGetCitiesQuery();

  const [query, setQuery] = useState('');
  const [chosenSlug, setChosenSlug] = useState<string | null>(route.params?.city ?? null);
  const [startDate, setStartDate] = useState<string | null>(null);
  const [days, setDays] = useState(DEFAULT_DAYS);
  const [pace, setPace] = useState<Pace>('standard');
  const [interests, setInterests] = useState<Interest[]>([]);
  const [travellers, setTravellers] = useState(1);
  const [budgetText, setBudgetText] = useState('');
  const [currency, setCurrency] = useState(CURRENCIES[0].code);
  const [submitted, setSubmitted] = useState(false);

  const plannable = (cities ?? []).filter(city => city.tier === 'plannable');
  const chosen = plannable.find(city => city.slug === chosenSlug) ?? null;
  const results = query.trim() ? searchCities(plannable, query).slice(0, MAX_RESULTS) : [];
  const budget = parseBudget(budgetText, currency);
  const cityError = submitted && !chosen ? 'Choose a city to plan.' : null;
  const budgetError = submitted && !budget.ok ? budget.message : null;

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
    setSubmitted(true);
    if (!chosen || !budget.ok) {
      return;
    }
    if (!signedIn) {
      navigation.navigate('Login'); // the form stays as it is: this screen stays mounted under the sign-in modal
      return;
    }
    navigation.navigate('PlanDraft', {
      request: { city: chosen.slug, days, pace, interests },
      cityTitle: chosen.title,
      settings: { travellers, budgetMinor: budget.minor, currency, startDate },
    });
  }

  return (
    <Screen edges={['left', 'right', 'bottom']} testID="screen-planner">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing[6], paddingBottom: spacing[6] }}>
        <Section title="Where to?">
          {isLoading ? <Skeleton height={THUMB_SIZE} testID="planner-cities-loading" /> : null}
          {isError ? <ErrorState message="Couldn't load the cities. Check your connection and try again." onRetry={refetch} /> : null}
          {chosen ? (
            <View style={[styles.row, { gap: spacing[3] }]}>
              <View style={styles.fill}>
                <CityRow city={chosen} />
              </View>
              <Button label="Change destination" variant="text" onPress={() => setChosenSlug(null)} />
            </View>
          ) : cities ? (
            <>
              <TextField
                label="Destination"
                placeholder="Search cities"
                value={query}
                onChangeText={setQuery}
                autoCorrect={false}
                error={cityError}
              />
              {results.map(city => (
                <CityRow
                  key={city.slug}
                  city={city}
                  onPress={() => {
                    setChosenSlug(city.slug);
                    setQuery('');
                  }}
                />
              ))}
            </>
          ) : null}
        </Section>

        <Section title="When?">
          <View style={[styles.wrap, { gap: spacing[2] }]}>
            <Chip label="Not sure yet" selected={startDate === null} onPress={() => setStartDate(null)} />
            <Chip label="Pick a date" selected={startDate !== null} onPress={pickDate} />
          </View>
          {startDate ? <Text color="onSurfaceVariant">{formatTripDates(startDate, days)}</Text> : null}
        </Section>

        <Section title="How long?">
          <Stepper label="Days" value={days} min={MIN_DAYS} max={MAX_DAYS} onChange={setDays} />
        </Section>

        <Section title="Pace">
          <View style={[styles.wrap, { gap: spacing[2] }]}>
            {PACES.map(({ value, label }) => (
              <Chip key={value} label={label} selected={pace === value} onPress={() => setPace(value)} />
            ))}
          </View>
        </Section>

        <Section title="Interests">
          <View style={[styles.wrap, { gap: spacing[2] }]}>
            {INTERESTS.map(interest => (
              <Chip key={interest} label={capitalise(interest)} selected={interests.includes(interest)} onPress={() => toggleInterest(interest)} />
            ))}
          </View>
          <Text variant="bodySmall" color="onSurfaceVariant">{`${interests.length} of ${MAX_INTERESTS} chosen`}</Text>
        </Section>

        <Section title="Who is going?">
          <Stepper label="Travellers" value={travellers} min={1} max={MAX_TRAVELLERS} onChange={setTravellers} />
        </Section>

        <Section title="Budget for the whole trip">
          <TextField
            label="Budget"
            keyboardType="decimal-pad"
            value={budgetText}
            onChangeText={setBudgetText}
            placeholder="For example 25000"
            error={budgetError}
          />
          <View style={[styles.wrap, { gap: spacing[2] }]}>
            {CURRENCIES.map(({ code }) => (
              <Chip key={code} label={code} selected={currency === code} onPress={() => setCurrency(code)} />
            ))}
          </View>
        </Section>

        <Button label="Generate plan" onPress={handleGenerate} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  fill: { flex: 1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
});
