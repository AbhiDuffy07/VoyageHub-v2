import { CircleAlert } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { Button } from './Button';
import { Text } from './Text';

interface ErrorStateProps {
  /** Plain words: what happened and what to do. Never raw error text. */
  message: string;
  onRetry: () => void;
  retryLabel?: string;
}

const ICON_SIZE = 40;

export function ErrorState({ message, onRetry, retryLabel = 'Try again' }: ErrorStateProps) {
  const { colors, spacing } = useTheme();
  return (
    <View style={[styles.centre, { gap: spacing[3], padding: spacing[6] }]}>
      <CircleAlert size={ICON_SIZE} color={colors.error} />
      <Text color="error" accessibilityRole="alert" style={styles.text}>
        {message}
      </Text>
      <Button label={retryLabel} variant="tonal" onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  centre: { alignItems: 'center', justifyContent: 'center' },
  text: { textAlign: 'center' },
});
