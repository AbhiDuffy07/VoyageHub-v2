import { IconMinus, IconPlus } from './icons';
import { StyleSheet, View, type AccessibilityActionEvent } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { IconButton } from './IconButton';
import { Text } from './Text';

interface StepperProps {
  /** Plural noun for the thing counted ("Days", "Travellers"); also names the buttons. */
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}

const VALUE_MIN_WIDTH = 40;

/** A whole-number field changed by minus and plus buttons. Screen readers get one adjustable control. */
export function Stepper({ label, value, min, max, onChange }: StepperProps) {
  const { spacing } = useTheme();
  const noun = label.toLowerCase();

  function handleAction(event: AccessibilityActionEvent) {
    if (event.nativeEvent.actionName === 'increment' && value < max) {
      onChange(value + 1);
    } else if (event.nativeEvent.actionName === 'decrement' && value > min) {
      onChange(value - 1);
    }
  }

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ now: value, min, max }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={handleAction}
      style={[styles.row, { gap: spacing[2] }]}
    >
      <Text style={styles.label}>{label}</Text>
      <IconButton icon={IconMinus} label={`Fewer ${noun}`} onPress={() => onChange(value - 1)} disabled={value <= min} />
      <Text variant="titleMedium" style={styles.value}>
        {value}
      </Text>
      <IconButton icon={IconPlus} label={`More ${noun}`} onPress={() => onChange(value + 1)} disabled={value >= max} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  label: { flex: 1 },
  value: { minWidth: VALUE_MIN_WIDTH, textAlign: 'center', fontVariant: ['tabular-nums'] },
});
