import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Photo } from '../services/catalogue/types';
import { openLink } from '../services/openLink';
import { elevation } from '../theme/elevation';
import { useTheme } from '../theme/useTheme';
import { Button } from './Button';
import { CatalogueImage } from './CatalogueImage';
import { IconArrowUpRight, strokeFor } from './icons';
import { Text } from './Text';

interface CreditSheetProps {
  visible: boolean;
  onClose: () => void;
  photo: Photo;
  /** The place the photo shows, for the heading. */
  name: string;
}

const THUMB_SIZE = 88;
const GRABBER_WIDTH = 40;
const GRABBER_HEIGHT = 4;
const HAIRLINE = 1;
const LINK_ICON_SIZE = 16;
const LINK_HIT_SLOP = { top: 12, bottom: 12, left: 12, right: 12 };

function Row({ label, value, href, divider = false }: { label: string; value: string; href?: string | null; divider?: boolean }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={[styles.row, divider && styles.divider, { paddingVertical: spacing[3], borderTopColor: colors.outlineVariant }]}>
      <Text color="onSurfaceVariant">{label}</Text>
      {href ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${value}. Opens the licence text.`}
          hitSlop={LINK_HIT_SLOP}
          onPress={() => openLink(href)}
          style={[styles.link, { gap: spacing[1] }]}
        >
          <Text variant="titleSmall" style={[styles.value, styles.underline]}>
            {value}
          </Text>
          <IconArrowUpRight size={LINK_ICON_SIZE} strokeWidth={strokeFor(LINK_ICON_SIZE)} color={colors.onSurface} />
        </Pressable>
      ) : (
        <Text variant="titleSmall" style={styles.value}>
          {value}
        </Text>
      )}
    </View>
  );
}

/** The photo credit (DESIGN.md "Photo credit"): who took it, the licence, and a link to the source page. */
export function CreditSheet({ visible, onClose, photo, name }: CreditSheetProps) {
  const { colors, rounded, spacing, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const { credit } = photo;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={styles.overlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close photo credit" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]} />
        <View
          style={[
            {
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
          <View style={[styles.header, { gap: spacing[4] }]}>
            <View style={[styles.thumb, { borderRadius: rounded.card }]}>
              <CatalogueImage photo={photo} aspectRatio={1} width={THUMB_SIZE} />
            </View>
            <View style={styles.fill}>
              <Text variant="headlineSmall" accessibilityRole="header">
                {name}
              </Text>
              <Text color="onSurfaceVariant">{credit.author ? `Photo by ${credit.author}` : credit.attribution}</Text>
            </View>
          </View>
          <View style={{ borderWidth: HAIRLINE, borderColor: colors.outlineVariant, borderRadius: rounded.card, paddingHorizontal: spacing[4] }}>
            <Row label="Licence" value={credit.licence} href={credit.licence_url} />
            <Row label="Source" value="Wikimedia Commons" divider />
          </View>
          <Button label="View on Wikimedia Commons" onPress={() => openLink(credit.source_url)} />
          <Button label="Close" variant="text" onPress={onClose} />
          <Text variant="bodySmall" color="onSurfaceVariant" style={styles.centred}>
            Every photo comes from Wikimedia Commons and is shared by its author under the licence shown.
          </Text>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  fill: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center' },
  grabber: { width: GRABBER_WIDTH, height: GRABBER_HEIGHT, alignSelf: 'center' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  divider: { borderTopWidth: HAIRLINE },
  thumb: { width: THUMB_SIZE, overflow: 'hidden' },
  value: { flexShrink: 1, textAlign: 'right' },
  link: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  underline: { textDecorationLine: 'underline' },
  centred: { textAlign: 'center' },
});
