import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Card } from '../../components/Card';
import { IconAlertTriangle, IconArrowsExchange, IconWallet, strokeFor } from '../../components/icons';
import { MoneyText } from '../../components/MoneyText';
import { Text } from '../../components/Text';
import type { PlanDay } from '../../services/backendTypes';
import { useTheme, type ColorName } from '../../theme/useTheme';
import { budgetStatus, defaultSide, deviceRegion, SIDE_LABELS, tripEstimate, type PriceSide, type TripEstimate } from './tripBudget';

interface BudgetCardProps {
  days: readonly PlanDay[];
  travellers: number;
  budgetMinor: number;
  budgetCurrency: string;
  /** The destination's ISO country, to choose local or visitor prices. */
  countryIso: string | null;
  /** The plan's cost disclaimer from the server; shown once, here. */
  disclaimer: string;
}

const ICON = 22;
const SMALL_ICON = 16;
const BAR_HEIGHT = 8;

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function Amount({ estimate, color }: { estimate: Extract<TripEstimate, { kind: 'sum' }>; color?: ColorName }) {
  const { spacing } = useTheme();
  if (estimate.partial) {
    // A floor: some days or stops have no price, so only "from" is true.
    return (
      <View style={[styles.row, { gap: spacing[1] }]}>
        <Text variant="titleMedium" color="onSurfaceVariant">
          From
        </Text>
        <MoneyText amountMinor={estimate.lowMinor} currency={estimate.currency} variant="headlineSmall" color={color} />
      </View>
    );
  }
  return (
    <View style={[styles.row, styles.wrap, { gap: spacing[1] }]}>
      <MoneyText amountMinor={estimate.lowMinor} currency={estimate.currency} variant="headlineSmall" color={color} />
      {estimate.highMinor !== estimate.lowMinor ? (
        <>
          <Text variant="headlineSmall" color="onSurfaceVariant">
            –
          </Text>
          <MoneyText amountMinor={estimate.highMinor} currency={estimate.currency} variant="headlineSmall" color={color} />
        </>
      ) : null}
    </View>
  );
}

function Warning({ children }: { children: ReactNode }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={[styles.row, { gap: spacing[2] }]} accessible accessibilityRole="alert">
      <IconAlertTriangle size={SMALL_ICON} strokeWidth={strokeFor(SMALL_ICON)} color={colors.overBudget} />
      <View style={[styles.row, styles.wrap, styles.fill]}>{children}</View>
    </View>
  );
}

/**
 * DESIGN.md Trip budget card: the plan's estimate against the user's budget. Compared only in one currency (there
 * is no conversion yet); a total with missing prices is a floor ("From"). Tap the prices label to switch between
 * local and visitor prices (not saved).
 */
export function BudgetCard({ days, travellers, budgetMinor, budgetCurrency, countryIso, disclaimer }: BudgetCardProps) {
  const { colors, rounded, spacing } = useTheme();
  // Derived each render, so a country that arrives after the city file loads still picks the default.
  const [userSide, setSide] = useState<PriceSide | null>(null);
  const side = userSide ?? defaultSide(deviceRegion(), countryIso);
  const estimate = tripEstimate(days, side, travellers);
  const status = budgetStatus(estimate, budgetMinor, budgetCurrency);
  const other: PriceSide = side === 'resident' ? 'foreigner' : 'resident';
  const who = `${plural(travellers, 'person', 'people')}, ${plural(days.length, 'day', 'days')}`;
  const over = status.kind === 'compared' && (status.state === 'over' || status.state === 'may-go-over');
  const budget = <MoneyText amountMinor={budgetMinor} currency={budgetCurrency} variant="titleMedium" />;

  return (
    <Card testID="budget-card">
      <View style={{ gap: spacing[3] }}>
        {/* Wraps: with large text the prices pill drops below the title instead of breaking "Budget" mid-word. */}
        <View style={[styles.row, styles.wrap, { gap: spacing[2] }]}>
          <IconWallet size={ICON} strokeWidth={strokeFor(ICON)} color={colors.onSurface} />
          <Text variant="titleMedium" accessibilityRole="header" style={styles.grow}>
            Budget
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${SIDE_LABELS[side]}. Switch to ${SIDE_LABELS[other].toLowerCase()}`}
            onPress={() => setSide(other)}
            hitSlop={spacing[2]}
            style={[styles.row, { gap: spacing[1], paddingVertical: spacing[1], paddingHorizontal: spacing[3], borderRadius: rounded.pill, backgroundColor: colors.surfaceContainer }]}
          >
            <Text variant="labelLarge">{SIDE_LABELS[side]}</Text>
            <IconArrowsExchange size={SMALL_ICON} strokeWidth={strokeFor(SMALL_ICON)} color={colors.onSurface} />
          </Pressable>
        </View>

        {estimate.kind === 'sum' ? (
          <View style={[styles.row, styles.between, styles.wrap, { gap: spacing[2] }]}>
            <View style={[styles.row, styles.wrap, { gap: spacing[2] }]}>
              <Amount estimate={estimate} color={over ? 'overBudget' : undefined} />
              <Text color="onSurfaceVariant">plan estimate</Text>
            </View>
            <View style={[styles.row, { gap: spacing[1] }]}>
              <Text color="onSurfaceVariant">{status.kind === 'compared' ? 'of' : 'Your budget'}</Text>
              {budget}
            </View>
          </View>
        ) : (
          <View style={[styles.row, { gap: spacing[1] }]}>
            <Text color="onSurfaceVariant">Your budget</Text>
            {budget}
          </View>
        )}

        {status.kind === 'compared' ? (
          <View
            testID="budget-bar"
            style={[styles.bar, { height: BAR_HEIGHT, borderRadius: rounded.pill, backgroundColor: colors.surfaceContainerHigh }]}
          >
            <View testID="budget-bar-fill" style={{ width: `${status.share * 100}%`, borderRadius: rounded.pill, backgroundColor: over ? colors.overBudget : colors.primary }} />
          </View>
        ) : null}

        {status.kind === 'compared' && status.state === 'over' ? (
          <Warning>
            <Text color="overBudget">{status.atLeast ? 'Over budget by at least ' : 'Over budget by '}</Text>
            <MoneyText amountMinor={status.overMinor} currency={budgetCurrency} variant="bodyMedium" color="overBudget" />
          </Warning>
        ) : null}
        {status.kind === 'compared' && status.state === 'may-go-over' ? (
          <Warning>
            <Text color="overBudget">May go over budget by up to </Text>
            <MoneyText amountMinor={status.overMinor} currency={budgetCurrency} variant="bodyMedium" color="overBudget" />
          </Warning>
        ) : null}
        {status.kind === 'compared' && status.state === 'within' ? (
          <View style={[styles.row, styles.wrap]}>
            <MoneyText amountMinor={status.leftMinor} currency={budgetCurrency} variant="bodyMedium" />
            <Text color="onSurfaceVariant">{' left'}</Text>
          </View>
        ) : null}
        {status.kind === 'other-currency' ? <Text color="onSurfaceVariant">Different currencies, can&apos;t compare.</Text> : null}
        {status.kind === 'mixed-days' ? <Text color="onSurfaceVariant">The days are priced in different currencies, so there is no total.</Text> : null}
        {status.kind === 'no-estimate' ? <Text color="onSurfaceVariant">No price estimate for this plan yet.</Text> : null}
        {estimate.kind === 'sum' && estimate.partial ? <Text color="onSurfaceVariant">Some prices missing; estimate may be higher.</Text> : null}

        <Text variant="bodySmall" color="onSurfaceVariant">
          {`${who} · entry tickets and meals only, no stays or transport. ${disclaimer}`}
        </Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  wrap: { flexWrap: 'wrap' },
  between: { justifyContent: 'space-between' },
  fill: { flex: 1 },
  grow: { flexGrow: 1 },
  bar: { overflow: 'hidden', flexDirection: 'row' },
});
