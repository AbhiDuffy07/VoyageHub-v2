import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

interface ScreenProps {
  children?: ReactNode;
  /** Screen heading, announced as a header. Omit when a navigation header shows the title. */
  title?: string;
  /** Drop 'top' when a navigation header already handles the status bar inset. */
  edges?: Edge[];
  testID?: string;
}

/** Page frame: edge-to-edge safe areas (never a fixed top padding), surface colour, 16dp gutter. */
export function Screen({ children, title, edges = ['top', 'left', 'right'], testID }: ScreenProps) {
  const { colors, spacing } = useTheme();
  return (
    <SafeAreaView
      edges={edges}
      testID={testID}
      style={[styles.fill, { backgroundColor: colors.surface, padding: spacing.gutter, gap: spacing[3] }]}
    >
      {title ? (
        <Text variant="headlineSmall" accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      {children}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
