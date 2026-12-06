import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { CatalogueImage } from '../../components/CatalogueImage';
import { DayTabs } from '../../components/DayTabs';
import { CreditSheet } from '../../components/CreditSheet';
import { IconButton } from '../../components/IconButton';
import { IconBulb, IconChevronRight, IconExternalLink, IconHeart, IconInfoCircle, IconMap2, IconPhoto, IconWalk, strokeFor } from '../../components/icons';
import { Tag } from '../../components/Tag';
import { Text } from '../../components/Text';
import { TimelineStop } from '../../components/TimelineStop';
import { useGetWeatherQuery } from '../../services/backendApi';
import type { PlanBlock, PlanDay, PlanStop } from '../../services/backendTypes';
import type { CategoryKey } from '../../services/catalogue/categories';
import type { Credit } from '../../services/catalogue/types';
import { useGetCityQuery } from '../../services/catalogueApi';
import { useGetFavouritePlacesQuery } from '../../services/favouritePlacesApi';
import { openLink } from '../../services/openLink';
import { useAppSelector } from '../../store';
import { elevation } from '../../theme/elevation';
import { useTheme } from '../../theme/useTheme';
import { CATEGORY_ICONS, CATEGORY_LABELS } from '../catalogue/categoryDisplay';
import { MapPreview } from '../catalogue/MapPreview';
import { label, SLOT_LABELS } from '../city/CitySections';
import { BudgetCard } from './BudgetCard';
import { PhotoCreditsSheet } from './PhotoCreditsSheet';
import { toIsoDate } from './dates';
import {
  daySummary,
  dayStops,
  directionsUrl,
  planCentre,
  savedStopNames,
  isSavedStop,
  stopCategories,
  walkLegs,
  weatherCaption,
  weatherDates,
  type Leg,
} from './dayView';

interface PlanDaysProps {
  days: readonly PlanDay[];
  disclaimer: string;
  credits: readonly Credit[];
  /** 'rules' means the catalogue's own plans, with no AI. */
  provider: string;
  citySlug: string;
  /** The destination's ISO country (local or visitor prices). */
  countryIso: string | null;
  travellers: number;
  budgetMinor: number;
  budgetCurrency: string;
}

const AI_TAG = 'AI tip';
const SAVED_TAG = 'From your saved places';
const THUMB = 88;
const MAP_HEIGHT = 260;
const SMALL_ICON = 16;
const HAIRLINE = 1;
const TOUCH = 48;
// Matches the map badge beside it (MapPreview): fixed-size map chrome grows only so far.
const MAP_CHROME_TEXT_GROWTH = 1.3;

function WeatherCredit({ caption, text, url }: { caption: string; text: string; url: string }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ gap: spacing[1] }}>
      <Text variant="bodySmall" color="onSurfaceVariant">
        {caption}
      </Text>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${text}, opens the website`}
        onPress={() => openLink(url)}
        hitSlop={spacing[3]}
        style={[styles.row, styles.start, { gap: spacing[1] }]}
      >
        {/* Icon first: when large text wraps the link, an icon after it would float at the far edge. */}
        <IconExternalLink size={SMALL_ICON} strokeWidth={strokeFor(SMALL_ICON)} color={colors.onSurfaceVariant} />
        <Text variant="labelMedium" color="onSurfaceVariant" style={[styles.underline, styles.shrink]}>
          {text}
        </Text>
      </Pressable>
    </View>
  );
}

function LegLine({ leg }: { leg: Leg }) {
  const { colors, spacing } = useTheme();
  if (!leg) {
    return <View style={{ height: spacing[4] }} />;
  }
  const km = leg.km < 10 ? leg.km.toFixed(1) : String(Math.round(leg.km));
  return (
    <View style={[styles.row, { gap: spacing[2], paddingVertical: spacing[3], paddingLeft: spacing[2] }]}>
      <IconWalk size={SMALL_ICON} strokeWidth={strokeFor(SMALL_ICON)} color={colors.onSurfaceVariant} />
      <Text variant="bodySmall" color="onSurfaceVariant">
        {leg.walk ? `About ${leg.minutes} min walk · ${km} km` : `About ${km} km apart, too far to walk`}
      </Text>
    </View>
  );
}

/** "90–120 min" at the stop, or null when the catalogue has no time for it. */
function stopMinutes(min: number | null, max: number | null): string | null {
  if (min === null && max === null) {
    return null;
  }
  const low = min ?? max;
  const high = max ?? min;
  return low === high ? `${low} min` : `${low}–${high} min`;
}

function StopCard({ stop, category, saved }: { stop: PlanStop; category: CategoryKey | undefined; saved: boolean }) {
  const { colors, rounded, spacing, scheme } = useTheme();
  const [creditOpen, setCreditOpen] = useState(false);
  const CategoryIcon = category ? CATEGORY_ICONS[category] : null;
  const minutes = stopMinutes(stop.minutes_min, stop.minutes_max);
  const facts = [category ? CATEGORY_LABELS[category] : null, minutes].filter(Boolean).join(' · ');
  return (
    <View
      style={[
        styles.row,
        { gap: spacing[3], padding: spacing[2], borderRadius: rounded.card, backgroundColor: colors.surfaceContainerLowest },
        elevation(scheme, 1),
        scheme === 'dark' && { borderWidth: HAIRLINE, borderColor: colors.outlineVariant },
      ]}
    >
      <View style={[styles.clip, { width: THUMB, height: THUMB, borderRadius: rounded.md }]}>
        <CatalogueImage photo={stop.photo} fill accessibilityLabel={stop.photo ? `Photo of ${stop.name}` : undefined} />
        {stop.photo ? (
          <View style={[styles.corner, { padding: spacing[1] }]}>
            <IconButton compact onPhoto icon={IconInfoCircle} label={`Photo credit for ${stop.name}`} onPress={() => setCreditOpen(true)} />
          </View>
        ) : null}
      </View>
      <View style={[styles.fill, { gap: spacing[1] }]}>
        <Text variant="titleSmall">{stop.name}</Text>
        {facts ? (
          <View style={[styles.row, { gap: spacing[1] }]}>
            {CategoryIcon ? <CategoryIcon size={SMALL_ICON} strokeWidth={strokeFor(SMALL_ICON)} color={colors.onSurfaceVariant} /> : null}
            <Text variant="bodySmall" color="onSurfaceVariant" style={styles.fill}>
              {facts}
            </Text>
          </View>
        ) : null}
        {saved ? <Tag icon={IconHeart} label={SAVED_TAG} /> : null}
      </View>
      {stop.photo ? <CreditSheet visible={creditOpen} onClose={() => setCreditOpen(false)} photo={stop.photo} name={stop.name} /> : null}
    </View>
  );
}

function BlockHeading({ block }: { block: PlanBlock }) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing[1], paddingBottom: spacing[3] }}>
      <Text variant="labelLarge" color="onSurfaceVariant">
        {block.title ? `${label(SLOT_LABELS, block.slot)} · ${block.title}` : label(SLOT_LABELS, block.slot)}
      </Text>
      {block.note?.trim() ? (
        <View style={{ gap: spacing[1] }}>
          {block.note_from_ai ? <Tag icon={IconBulb} label={AI_TAG} tone="ai" /> : null}
          <Text variant="bodySmall">{block.note}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Weather for the trip's dated days (none for an undated trip or before sign-in). */
function useTripWeather(days: readonly PlanDay[]) {
  const signedIn = useAppSelector(state => state.auth.status === 'signedIn');
  const centre = useMemo(() => planCentre(days), [days]);
  const dates = useMemo(() => weatherDates(days, toIsoDate(new Date())), [days]);
  const ready = signedIn && centre !== null && dates.length > 0;
  const { data } = useGetWeatherQuery({ lat: centre?.lat ?? 0, lon: centre?.lon ?? 0, dates }, { skip: !ready });
  return useMemo(
    () => (data && ready ? { byDate: new Map(data.days.map(d => [d.date, d])), caption: weatherCaption(data.days), attribution: data.attribution } : null),
    [data, ready],
  );
}

/** Day tabs and the selected day (route map, timeline), then the trip's budget card and sources. Shared by the draft and a saved trip. */
export function PlanDays({ days, disclaimer, credits, provider, citySlug, countryIso, travellers, budgetMinor, budgetCurrency }: PlanDaysProps) {
  const { colors, rounded, spacing } = useTheme();
  const signedIn = useAppSelector(state => state.auth.status === 'signedIn');
  const [selected, setSelected] = useState(days[0]?.day ?? 1);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const weather = useTripWeather(days);
  const { data: city } = useGetCityQuery(citySlug);
  const { data: saved } = useGetFavouritePlacesQuery(undefined, { skip: !signedIn });
  const savedNames = useMemo(() => savedStopNames(city, saved), [city, saved]);
  const categories = useMemo(() => stopCategories(city), [city]);

  const current = days.find(d => d.day === selected) ?? days[0];
  const stops = useMemo(() => (current ? dayStops(current) : []), [current]);
  const route = useMemo(() => stops.map((s, i) => ({ key: `${i}-${s.name}`, lat: s.lat, long: s.long })), [stops]);
  if (!current) {
    return null;
  }
  const legs = walkLegs(stops);
  const located = stops.filter(s => s.lat !== null && s.long !== null).length;
  const mapsUrl = directionsUrl(stops);
  const summary = located < stops.length ? `${daySummary(stops)} · ${stops.length - located} without a location` : daySummary(stops);
  let number = 0; // the next located stop's number on this day, across blocks
  let index = -1; // the stop's place in the day, across blocks

  return (
    <View style={{ gap: spacing[4] }}>
      <View style={{ gap: spacing[2] }}>
        <DayTabs days={days.map(d => ({ day: d.day, date: d.date ?? null }))} selected={current.day} onSelect={setSelected} weather={weather?.byDate} />
        {weather?.caption ? <WeatherCredit caption={weather.caption} text={weather.attribution.text} url={weather.attribution.url} /> : null}
      </View>

      {located > 1 ? (
        <MapPreview
          places={[]}
          selectedKey={null}
          onSelect={() => undefined}
          route={route}
          style={{ height: MAP_HEIGHT }}
          action={
            mapsUrl ? (
              <Pressable
                accessibilityRole="link"
                accessibilityLabel="Open map: walking directions in Google Maps"
                onPress={() => openLink(mapsUrl)}
                style={[styles.row, { gap: spacing[2], paddingHorizontal: spacing[3], paddingVertical: spacing[2], borderRadius: rounded.pill, backgroundColor: colors.glass }]}
              >
                <IconMap2 size={SMALL_ICON} strokeWidth={strokeFor(SMALL_ICON)} color={colors.onGlass} />
                <Text variant="labelLarge" color="onGlass" maxFontSizeMultiplier={MAP_CHROME_TEXT_GROWTH}>
                  Open map
                </Text>
              </Pressable>
            ) : null
          }
        />
      ) : null}

      <View style={{ gap: spacing[1] }}>
        <Text variant="titleLarge" accessibilityRole="header">
          {`Day ${current.day} · ${current.title}`}
        </Text>
        {current.free_day ? null : <Text color="onSurfaceVariant">{summary}</Text>}
      </View>

      {current.free_day ? (
        <Text color="onSurfaceVariant">Nothing planned. This day is yours.</Text>
      ) : (
        <View>
          {current.blocks.map(block => (
            <View key={block.id}>
              <BlockHeading block={block} />
              {block.stops.map(stop => {
                index += 1;
                const stopIndex = index;
                const last = stopIndex === stops.length - 1;
                const hasLocation = stop.lat !== null && stop.long !== null;
                return (
                  <TimelineStop key={`${block.id}-${stopIndex}`} number={hasLocation ? ++number : null} day={current.day} last={last}>
                    <StopCard stop={stop} category={categories.get(stop.name.trim().toLowerCase())} saved={isSavedStop(stop.name, savedNames)} />
                    {last ? null : <LegLine leg={legs[stopIndex]} />}
                  </TimelineStop>
                );
              })}
            </View>
          ))}
        </View>
      )}

      <BudgetCard days={days} travellers={travellers} budgetMinor={budgetMinor} budgetCurrency={budgetCurrency} countryIso={countryIso} disclaimer={disclaimer} />

      <View style={{ gap: spacing[2] }}>
        {provider === 'rules' ? (
          <Text variant="bodySmall" color="onSurfaceVariant">
            Made from checked catalogue plans (AI not used)
          </Text>
        ) : null}
        {credits.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Photo credits, ${credits.length} ${credits.length === 1 ? 'photo' : 'photos'}`}
            onPress={() => setCreditsOpen(true)}
            style={[styles.row, { gap: spacing[2], minHeight: TOUCH }]}
          >
            <IconPhoto size={SMALL_ICON} strokeWidth={strokeFor(SMALL_ICON)} color={colors.onSurfaceVariant} />
            <Text variant="labelLarge" color="onSurfaceVariant" style={styles.fill}>
              Photo credits
            </Text>
            <IconChevronRight size={SMALL_ICON} strokeWidth={strokeFor(SMALL_ICON)} color={colors.onSurfaceVariant} />
          </Pressable>
        ) : null}
      </View>
      <PhotoCreditsSheet visible={creditsOpen} onClose={() => setCreditsOpen(false)} credits={credits} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  start: { alignSelf: 'flex-start' },
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  clip: { overflow: 'hidden' },
  corner: { position: 'absolute', top: 0, left: 0 },
  underline: { textDecorationLine: 'underline' },
});
