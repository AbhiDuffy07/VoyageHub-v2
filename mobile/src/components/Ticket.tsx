import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { elevation } from '../theme/elevation';
import { useTheme } from '../theme/useTheme';
import { MoneyText, spokenMoney } from './MoneyText';
import { Text } from './Text';

export interface TicketFact {
  /** Shown in small caps. */
  label: string;
  /** The value as text. Left empty when `money` is given. */
  text: string;
  /** An amount: printed by MoneyText, spoken in words. */
  money?: { amountMinor: number; currency: string };
}

interface TicketProps {
  title: string;
  /** "From Mumbai": under the title, in the band. */
  subline?: string;
  facts: readonly TicketFact[];
  /** The money stub below the tear line. No stub, no perforation. */
  children?: ReactNode;
  /** Over a cover photo it sits at level 2 (DESIGN.md); otherwise level 1. */
  overPhoto?: boolean;
}

// DESIGN.md Shapes: two 7dp half-circle notches and a 1.5dp dashed line.
const NOTCH_RADIUS = 7;
const DASH_WIDTH = 1.5;
const DASH_CORNER = 1;
const HAIRLINE = 1;

function spokenFact({ label, text, money }: TicketFact): string {
  return `${label}: ${money ? spokenMoney(money.amountMinor, money.currency) : text}`;
}

function FareBox({ fact, first }: { fact: TicketFact; first: boolean }) {
  const { colors, spacing } = useTheme();
  return (
    <View
      testID="fare-box"
      accessible
      accessibilityLabel={spokenFact(fact)}
      style={[
        styles.fareBox,
        { padding: spacing[2], gap: spacing[1] },
        !first && { borderLeftWidth: HAIRLINE, borderLeftColor: colors.outlineVariant },
      ]}
    >
      <Text variant="labelSmallCaps" color="onSurfaceVariant" style={styles.caps}>
        {fact.label}
      </Text>
      {fact.money ? (
        <MoneyText amountMinor={fact.money.amountMinor} currency={fact.money.currency} variant="titleSmall" />
      ) : (
        <Text variant="titleSmall" color="moneyFigure" style={styles.tabular}>
          {fact.text}
        </Text>
      )}
    </View>
  );
}

/** The signature component: a navy band, ruled fare boxes and, with a stub, a perforated tear line. */
export function Ticket({ title, subline, facts, children, overPhoto = false }: TicketProps) {
  const { colors, rounded, spacing, scheme } = useTheme();
  return (
    <View
      testID="ticket"
      style={[
        { backgroundColor: colors.surfaceContainerLowest, borderRadius: rounded.ticket },
        elevation(scheme, overPhoto ? 2 : 1),
      ]}
    >
      <View
        testID="ticket-band"
        style={{
          backgroundColor: colors.headerBand,
          borderTopLeftRadius: rounded.ticket,
          borderTopRightRadius: rounded.ticket,
          paddingVertical: spacing[3],
          paddingHorizontal: spacing[4],
        }}
      >
        <Text variant="headlineSmall" color="onHeaderBand" accessibilityRole="header">
          {title}
        </Text>
        {subline ? (
          <Text color="onHeaderBandVariant" variant="bodyMedium">
            {subline}
          </Text>
        ) : null}
      </View>
      <View style={styles.row}>
        {facts.map((fact, index) => (
          <FareBox key={fact.label} fact={fact} first={index === 0} />
        ))}
      </View>
      {children ? (
        <>
          <View style={styles.tear}>
            <View
              testID="perforation-notch-left"
              style={[styles.notch, { left: -NOTCH_RADIUS, backgroundColor: colors.surface }]}
            />
            <View style={[styles.dashClip, { marginHorizontal: spacing[4] }]}>
              <View style={[styles.dash, { borderColor: colors.outline }]} />
            </View>
            <View
              testID="perforation-notch-right"
              style={[styles.notch, { right: -NOTCH_RADIUS, backgroundColor: colors.surface }]}
            />
          </View>
          <View style={{ padding: spacing[4], paddingTop: spacing[2] }}>{children}</View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  fareBox: { flex: 1 },
  caps: { textTransform: 'uppercase' },
  tabular: { fontVariant: ['tabular-nums'] },
  tear: { height: NOTCH_RADIUS * 2, justifyContent: 'center' },
  notch: { position: 'absolute', width: NOTCH_RADIUS * 2, height: NOTCH_RADIUS * 2, borderRadius: NOTCH_RADIUS },
  // A dashed border only draws on a box with some height; clip it to its top edge.
  dashClip: { height: DASH_WIDTH, overflow: 'hidden' },
  dash: { height: DASH_WIDTH * 4, borderWidth: DASH_WIDTH, borderStyle: 'dashed', borderRadius: DASH_CORNER },
});
