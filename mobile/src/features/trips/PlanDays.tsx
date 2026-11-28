import { IconBulb } from '../../components/icons';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Card } from '../../components/Card';
import { DayTabs } from '../../components/DayTabs';
import { MoneyText } from '../../components/MoneyText';
import { SourceCredit } from '../../components/SourceCredit';
import { Tag } from '../../components/Tag';
import { Text } from '../../components/Text';
import { TimelineStop } from '../../components/TimelineStop';
import type { Credit } from '../../services/catalogue/types';
import type { DayCost, DayCostSide, PlanBlock, PlanDay } from '../../services/backendTypes';
import { useTheme } from '../../theme/useTheme';
import { GROUP_LABELS, label, SLOT_LABELS } from '../city/CitySections';

interface PlanDaysProps {
  days: readonly PlanDay[];
  disclaimer: string;
  credits: readonly Credit[];
  /** 'rules' means the catalogue's own plans, with no AI. */
  provider: string;
}

const styles = StyleSheet.create({ range: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' } });

const MINUTES_PER_HOUR = 60;
const AI_TAG = 'AI suggestion';

function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  const rest = minutes % MINUTES_PER_HOUR;
  if (hours === 0) {
    return `${rest} min`;
  }
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

function stopMinutes(min: number | null, max: number | null): string | null {
  if (min === null && max === null) {
    return null;
  }
  const low = min ?? max;
  const high = max ?? min;
  return low === high ? `${low} min` : `${low}–${high} min`;
}

function AiNote({ text }: { text: string }) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing[1] }}>
      <Tag icon={IconBulb} label={AI_TAG} />
      <Text>{text}</Text>
    </View>
  );
}

function CostRow({ group, side }: { group: 'resident' | 'foreigner'; side: DayCostSide | null }) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing[1] }}>
      <Text variant="labelLarge">{GROUP_LABELS[group]}</Text>
      {side ? (
        <>
          <View style={[styles.range, { gap: spacing[1] }]}>
            <MoneyText amountMinor={side.low_minor} currency={side.currency} />
            <Text color="onSurfaceVariant">–</Text>
            <MoneyText amountMinor={side.high_minor} currency={side.currency} />
          </View>
          {side.complete ? null : (
            <Text variant="bodySmall" color="onSurfaceVariant">
              May be incomplete
            </Text>
          )}
        </>
      ) : (
        <Text color="onSurfaceVariant">Cost not available</Text>
      )}
    </View>
  );
}

function DayCostCard({ cost }: { cost: DayCost | null }) {
  const { spacing } = useTheme();
  if (!cost) {
    return <Text color="onSurfaceVariant">Cost not available for this day</Text>;
  }
  return (
    <Card>
      <View style={{ gap: spacing[3] }}>
        <Text variant="titleMedium" accessibilityRole="header">
          Approx. for the day
        </Text>
        <CostRow group="resident" side={cost.resident} />
        <CostRow group="foreigner" side={cost.foreigner} />
      </View>
    </Card>
  );
}

function BlockCard({ block, day, firstNumber }: { block: PlanBlock; day: number; firstNumber: number }) {
  const { spacing } = useTheme();
  let next = firstNumber;
  return (
    <Card>
      <View style={{ gap: spacing[2] }}>
        <Text variant="labelLarge" color="onSurfaceVariant">{`${label(SLOT_LABELS, block.slot)} · ${formatMinutes(block.minutes)}`}</Text>
        {block.title ? (
          <Text variant="titleMedium" accessibilityRole="header">
            {block.title}
          </Text>
        ) : null}
        {block.intro ? <Text color="onSurfaceVariant">{block.intro}</Text> : null}
        {block.note ? block.note_from_ai ? <AiNote text={block.note} /> : <Text>{block.note}</Text> : null}
        <View>
          {block.stops.map((stop, index) => {
            const located = stop.lat !== null && stop.long !== null;
            const minutes = stopMinutes(stop.minutes_min, stop.minutes_max);
            return (
              <TimelineStop key={`${stop.name}-${index}`} number={located ? next++ : null} day={day} last={index === block.stops.length - 1}>
                <Text variant="titleSmall">{stop.name}</Text>
                {minutes ? (
                  <Text variant="bodySmall" color="onSurfaceVariant">
                    {minutes}
                  </Text>
                ) : null}
              </TimelineStop>
            );
          })}
        </View>
      </View>
    </Card>
  );
}

/** Day tabs and the selected day's timeline, costs and sources. Shared by the draft and a saved trip. */
export function PlanDays({ days, disclaimer, credits, provider }: PlanDaysProps) {
  const { spacing } = useTheme();
  const [selected, setSelected] = useState(days[0]?.day ?? 1);
  const current = days.find(d => d.day === selected) ?? days[0];
  if (!current) {
    return null;
  }
  const unlocated = current.blocks.flatMap(b => b.stops).filter(s => s.lat === null || s.long === null).length;
  let located = 1; // the next stop number on this day, across blocks
  return (
    <View style={{ gap: spacing[3] }}>
      <DayTabs days={days.map(d => ({ day: d.day, date: d.date ?? null }))} selected={current.day} onSelect={setSelected} />
      <View style={{ gap: spacing[2] }}>
        <Text variant="titleLarge" accessibilityRole="header">
          {current.title}
        </Text>
        {current.title_from_ai ? <Tag icon={IconBulb} label={AI_TAG} /> : null}
        {unlocated > 0 ? (
          <Text variant="bodySmall" color="onSurfaceVariant">
            {unlocated === 1 ? '1 stop has no location yet.' : `${unlocated} stops have no location yet.`}
          </Text>
        ) : null}
      </View>
      {current.free_day ? (
        <Text color="onSurfaceVariant">Nothing planned. This day is yours.</Text>
      ) : (
        current.blocks.map(block => {
          const firstNumber = located;
          located += block.stops.filter(s => s.lat !== null && s.long !== null).length;
          return <BlockCard key={block.id} block={block} day={current.day} firstNumber={firstNumber} />;
        })
      )}
      <DayCostCard cost={current.cost} />
      <View style={{ gap: spacing[2], paddingTop: spacing[2] }}>
        {provider === 'rules' ? (
          <Text variant="bodySmall" color="onSurfaceVariant">
            Made from checked catalogue plans (AI not used)
          </Text>
        ) : null}
        <Text variant="bodySmall" color="onSurfaceVariant">
          {disclaimer}
        </Text>
        {credits.map(credit => (
          <SourceCredit key={credit.source_url} credit={credit} subject="Photo or text in this plan" />
        ))}
      </View>
    </View>
  );
}
