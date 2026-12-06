import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../components/Button';
import { SourceCredit } from '../../components/SourceCredit';
import { Text } from '../../components/Text';
import type { Credit } from '../../services/catalogue/types';
import { elevation } from '../../theme/elevation';
import { useTheme } from '../../theme/useTheme';

interface PhotoCreditsSheetProps {
  visible: boolean;
  onClose: () => void;
  credits: readonly Credit[];
}

const GRABBER_WIDTH = 40;
const GRABBER_HEIGHT = 4;
const MAX_HEIGHT = '80%';

/** Every photo credit of a plan in one sheet (the Trip screen's single "Photo credits" row). Each opens its source. */
export function PhotoCreditsSheet({ visible, onClose, credits }: PhotoCreditsSheetProps) {
  const { colors, rounded, spacing, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={styles.overlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close photo credits" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]} />
        <View
          style={[
            {
              maxHeight: MAX_HEIGHT,
              backgroundColor: colors.surfaceContainerLowest,
              borderTopLeftRadius: rounded.sheet,
              borderTopRightRadius: rounded.sheet,
              padding: spacing.gutter,
              paddingBottom: insets.bottom + spacing[6],
              gap: spacing[4],
            },
            elevation(scheme, 3),
          ]}
        >
          <View style={[styles.grabber, { backgroundColor: colors.outlineVariant, borderRadius: rounded.pill }]} />
          <Text variant="headlineSmall" accessibilityRole="header">
            Photo credits
          </Text>
          {/* Always-visible scrollbar: with large text the list is cut mid-line and needs a sign there is more. */}
          <ScrollView persistentScrollbar contentContainerStyle={{ gap: spacing[4] }}>
            {credits.map(credit => (
              <SourceCredit key={credit.source_url} credit={credit} subject="Photo in this plan" />
            ))}
          </ScrollView>
          <Text variant="bodySmall" color="onSurfaceVariant">
            Every photo comes from Wikimedia Commons and is shared by its author under the licence shown. Tap one to open its source.
          </Text>
          <Button label="Close" variant="text" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  grabber: { width: GRABBER_WIDTH, height: GRABBER_HEIGHT, alignSelf: 'center' },
});
