import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { Button } from './Button';
import { Text } from './Text';

interface EmptyStateProps {
  icon: LucideIcon;
  /** One short line about what goes here. Calm, not cute. */
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

const ICON_SIZE = 40;

export function EmptyState({ icon: Icon, message, actionLabel, onAction }: EmptyStateProps) {
  const { colors, spacing } = useTheme();
  return (
    <View style={[styles.centre, { gap: spacing[3], padding: spacing[6] }]}>
      <Icon size={ICON_SIZE} color={colors.onSurfaceVariant} />
      <Text color="onSurfaceVariant" style={styles.text}>
        {message}
      </Text>
      {actionLabel && onAction ? <Button label={actionLabel} onPress={onAction} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  centre: { alignItems: 'center', justifyContent: 'center' },
  text: { textAlign: 'center' },
});
