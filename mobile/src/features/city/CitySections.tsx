import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Button } from '../../components/Button';
import { CatalogueImage } from '../../components/CatalogueImage';
import { Card } from '../../components/Card';
import { formatMoney, spokenMoney } from '../../components/MoneyText';
import { SourceCredit } from '../../components/SourceCredit';
import { Text } from '../../components/Text';
import type { Block, CityFile, Place, PriceBand } from '../../services/catalogue/types';
import { openLink } from '../../services/openLink';
import { useTheme } from '../../theme/useTheme';
import { countryName } from '../catalogue/search';

export const HERO_RATIO = 3 / 2;

const KIND_LABELS: Record<string, string> = { see: 'Sights', do: 'Activities', eat: 'Meals', drink: 'Drinks', sleep: 'Stays' };
export const GROUP_LABELS: Record<string, string> = { resident: 'Residents', foreigner: 'Foreign visitors', all: 'Everyone' };
export const SLOT_LABELS: Record<string, string> = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', full_day: 'Full day' };

// Unknown values from a newer pipeline still read as words ("full_day" → "Full day").
export const label = (labels: Record<string, string>, value: string) =>
  labels[value] ?? value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, ' ');

function Section({ title, children }: { title: string; children: ReactNode }) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing[2], paddingTop: spacing[6] }}>
      <Text variant="titleLarge" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

const Missing = ({ children }: { children: string }) => <Text color="onSurfaceVariant">{children}</Text>;

/** Hero, place in the world, summary: everything above the list of places. */
export function CityIntro({ city }: { city: CityFile }) {
  const { spacing } = useTheme();
  const country = countryName(city);
  const heroSubject = city.hero?.caption ? `Photo of ${city.hero.caption}` : `Photo of ${city.title}`;
  return (
    <View style={{ gap: spacing[2] }}>
      <CatalogueImage photo={city.hero} aspectRatio={HERO_RATIO} accessibilityLabel={heroSubject} />
      {city.hero ? (
        <View>
          {city.hero.caption ? (
            <Text variant="bodySmall" color="onSurfaceVariant">
              {heroSubject}
            </Text>
          ) : null}
          <SourceCredit credit={city.hero.credit} subject={heroSubject} />
        </View>
      ) : null}
      <Text variant="headlineSmall" accessibilityRole="header">
        {city.title}
      </Text>
      {country ? <Text color="onSurfaceVariant">{country}</Text> : null}
      {city.summary ? (
        <>
          <Text variant="bodyLarge">{city.summary.text}</Text>
          <SourceCredit credit={city.summary.credit} subject="Summary" />
        </>
      ) : (
        <Missing>No summary yet.</Missing>
      )}
      <Section title="Places">{null}</Section>
    </View>
  );
}

/** One photographed place. */
export function PlaceCard({ place }: { place: Place }) {
  const { spacing } = useTheme();
  const subject = `Photo of ${place.name}`;
  return (
    <Card>
      <View style={{ gap: spacing[2] }}>
        <CatalogueImage photo={place.photo} aspectRatio={HERO_RATIO} accessibilityLabel={subject} />
        <Text variant="titleMedium">{place.name}</Text>
        {place.photo ? <SourceCredit credit={place.photo.credit} subject={subject} /> : null}
      </View>
    </Card>
  );
}

function BlockCard({ block }: { block: Block }) {
  const { spacing } = useTheme();
  const stops = block.stops.map(stop => stop.name).join(' · ');
  return (
    <Card>
      <View style={{ gap: spacing[1] }}>
        <Text variant="labelMedium" color="onSurfaceVariant">
          {label(SLOT_LABELS, block.slot)}
        </Text>
        <Text variant="titleMedium">{block.title ?? stops}</Text>
        {/* The intro already lists the stops, the time and the walk (marked "estimate"). */}
        {block.intro ? <Text color="onSurfaceVariant">{block.intro}</Text> : <Text color="onSurfaceVariant">{stops}</Text>}
      </View>
    </Card>
  );
}

// If the device cannot say the currency in words, the screen reader reads the printed text instead.
function spokenRange(band: PriceBand): string | undefined {
  try {
    const low = spokenMoney(band.low_minor, band.currency);
    return band.low_minor === band.high_minor
      ? `approximately ${low}`
      : `approximately ${low} to ${spokenMoney(band.high_minor, band.currency)}`;
  } catch {
    return undefined;
  }
}

function PriceRow({ band }: { band: PriceBand }) {
  const range =
    band.low_minor === band.high_minor
      ? formatMoney(band.low_minor, band.currency)
      : `${formatMoney(band.low_minor, band.currency)}–${formatMoney(band.high_minor, band.currency)}`;
  return (
    <View>
      <Text variant="titleSmall">{`${label(KIND_LABELS, band.kind)} · ${label(GROUP_LABELS, band.group)}`}</Text>
      <Text variant="bodyLarge" color="moneyFigure" accessibilityLabel={spokenRange(band)}>
        {`approximately ${range}`}
      </Text>
      {band.n_prices ? (
        <Text variant="bodySmall" color="onSurfaceVariant">
          {`Based on ${band.n_prices} listed prices`}
        </Text>
      ) : null}
    </View>
  );
}

/** Ready-made plans, prices and getting around: everything below the list of places. */
export function CityDetails({ city, hasPlaces }: { city: CityFile; hasPlaces: boolean }) {
  const { spacing } = useTheme();
  const { excerpt, ride_apps: rideApps } = city.getting_around;
  return (
    <View style={{ paddingBottom: spacing[8] }}>
      {hasPlaces ? null : <Missing>No photographed places yet.</Missing>}

      <Section title="Ready-made plans">
        {city.blocks.length > 0 ? (
          <View style={{ gap: spacing.rowGap }}>
            {city.blocks.map(block => (
              <BlockCard key={block.id} block={block} />
            ))}
          </View>
        ) : (
          <Missing>No ready-made plans yet.</Missing>
        )}
      </Section>

      <Section title="Approximate prices">
        {city.price_bands.length > 0 ? (
          <View style={{ gap: spacing[3] }}>
            {city.price_bands.map(band => (
              <PriceRow key={`${band.kind}|${band.group}|${band.currency}`} band={band} />
            ))}
            <Text variant="bodySmall" color="onSurfaceVariant">
              Ranges from prices listed on Wikivoyage, not exact fees. Check on the official site before you go.
            </Text>
          </View>
        ) : (
          <Missing>No price info yet.</Missing>
        )}
      </Section>

      <Section title="Getting around">
        {excerpt ? (
          <>
            <Text>{excerpt.text}</Text>
            <SourceCredit credit={excerpt.credit} subject="Getting around" />
          </>
        ) : null}
        {rideApps ? (
          <View style={{ gap: spacing[1] }}>
            <Text variant="titleSmall">Ride apps</Text>
            {rideApps.apps.map(app => (
              <Button key={app.url} label={app.name} variant="text" onPress={() => openLink(app.url)} />
            ))}
            {rideApps.note ? (
              <Text variant="bodySmall" color="onSurfaceVariant">
                {rideApps.note}
              </Text>
            ) : null}
          </View>
        ) : null}
        {!excerpt && !rideApps ? <Missing>No getting-around info yet.</Missing> : null}
      </Section>
    </View>
  );
}
