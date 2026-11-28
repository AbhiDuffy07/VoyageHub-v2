import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { Photo } from '../services/catalogue/types';
import { elevation } from '../theme/elevation';
import { useTheme } from '../theme/useTheme';
import { CatalogueImage } from './CatalogueImage';
import { CreditSheet } from './CreditSheet';
import { GlassView } from './GlassView';
import { IconButton } from './IconButton';
import { IconHeart, IconHeartFilled, IconInfoCircle, IconMapPin, strokeFor } from './icons';
import { Text } from './Text';

interface PhotoCardProps {
  /** The place's real photo, or null for the placeholder (never another place's photo). */
  photo: Photo | null;
  title: string;
  /** "Paris, France". */
  subtitle: string;
  onPress: () => void;
  /** The heart shows only when there is a handler for it. */
  favourite?: boolean;
  onToggleFavourite?: () => void;
  width?: number;
  height?: number;
}

// DESIGN.md Photo cards: the tall card is 168 x 236.
const DEFAULT_WIDTH = 168;
const DEFAULT_HEIGHT = 236;
const PIN_SIZE = 14;
const SUBTITLE_OPACITY = 0.72;

/** A tall photo card: the photo, a heart, an (i) credit button, and the name on a glass label. */
export function PhotoCard({ photo, title, subtitle, onPress, favourite = false, onToggleFavourite, width = DEFAULT_WIDTH, height = DEFAULT_HEIGHT }: PhotoCardProps) {
  const { colors, rounded, spacing, scheme } = useTheme();
  const [creditOpen, setCreditOpen] = useState(false);
  return (
    // The background is what lets Android draw the card's shadow.
    <View style={[{ width, height, borderRadius: rounded.photo, backgroundColor: colors.photoPlaceholder }, elevation(scheme, 1)]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${subtitle}`}
        onPress={onPress}
        style={[styles.fill, { borderRadius: rounded.photo, backgroundColor: colors.photoPlaceholder }]}
      >
        <View style={[styles.fill, styles.clip, { borderRadius: rounded.photo }]}>
          <CatalogueImage photo={photo} fill />
        </View>
      </Pressable>
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { padding: spacing[2] }]}>
        <View pointerEvents="box-none" style={styles.top}>
          {photo ? <IconButton compact onPhoto icon={IconInfoCircle} label={`Photo credit for ${title}`} onPress={() => setCreditOpen(true)} /> : <View />}
          {onToggleFavourite ? (
            <IconButton
              onPhoto
              icon={IconHeart}
              selectedIcon={IconHeartFilled}
              label={favourite ? `Remove ${title} from favourites` : `Save ${title} to favourites`}
              selected={favourite}
              onPress={onToggleFavourite}
            />
          ) : null}
        </View>
        <GlassView pointerEvents="none" style={{ padding: spacing[3], gap: spacing[1] }}>
          <Text variant="titleSmall" color="onGlass" numberOfLines={2}>
            {title}
          </Text>
          <View style={[styles.place, { gap: spacing[1] }]}>
            <IconMapPin size={PIN_SIZE} strokeWidth={strokeFor(PIN_SIZE)} color={colors.onGlass} />
            <Text variant="bodySmall" color="onGlass" numberOfLines={2} style={[styles.fill, styles.dim]}>
              {subtitle}
            </Text>
          </View>
        </GlassView>
      </View>
      {photo ? <CreditSheet visible={creditOpen} onClose={() => setCreditOpen(false)} photo={photo} name={title} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  clip: { overflow: 'hidden' },
  top: { flex: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  place: { flexDirection: 'row', alignItems: 'center' },
  dim: { opacity: SUBTITLE_OPACITY },
});
