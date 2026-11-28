import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { SafeAreaView, useSafeAreaInsets, type Edge } from 'react-native-safe-area-context';
import { tabBarClearance } from '../navigation/tabBarLayout';
import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

interface ScreenProps {
  children?: ReactNode;
  /** Screen heading, announced as a header. Omit when a navigation header shows the title. */
  title?: string;
  /** Drop 'top' when a navigation header already handles the status bar inset. */
  edges?: Edge[];
  /** A tab screen: ends with `nav-clearance` of space so the last item clears the floating nav bar. */
  clearNav?: boolean;
  testID?: string;
}

/** Page frame: edge-to-edge safe areas (never a fixed top padding), surface colour, 20dp gutter. */
export function Screen({ children, title, edges = ['top', 'left', 'right'], clearNav = false, testID }: ScreenProps) {
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <SafeAreaView
      edges={edges}
      testID={testID}
      style={[styles.fill, { backgroundColor: colors.surface, padding: spacing.gutter, paddingBottom: clearNav ? tabBarClearance(insets.bottom, spacing.navClearance) : spacing.gutter, gap: spacing[3] }]}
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
