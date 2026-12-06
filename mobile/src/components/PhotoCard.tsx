import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import type { Photo } from '../services/catalogue/types';
import { elevation } from '../theme/elevation';
import { useTheme } from '../theme/useTheme';
import { CatalogueImage } from './CatalogueImage';
import { CreditSheet } from './CreditSheet';
import { GlassView } from './GlassView';
import { IconButton } from './IconButton';
import { IconHeart, IconHeartFilled, IconInfoCircle, IconMapPin, strokeFor, type AppIcon } from './icons';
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
  /** A ready-made heart (a saved-place heart), shown instead of the built-in one. */
  heart?: ReactNode;
  /** Before the subtitle: a pin by default ("Paris, France"); null for none. */
  subtitleIcon?: AppIcon | null;
  /** The city and near-you cards use the larger title. */
  titleVariant?: 'titleSmall' | 'titleMedium';
  /** At the end of the label: the city card's "open" circle. Decorative: the whole card is the button. */
  trailing?: ReactNode;
  /** Top left, such as My Trips' countdown tag; the (i) then moves to the top right (no heart with a badge). */
  badge?: ReactNode;
  /** Defaults to "title, subtitle". */
  accessibilityLabel?: string;
  width?: number;
  height?: number;
}

// DESIGN.md Photo cards: the tall card is 168 x 236.
const DEFAULT_WIDTH = 168;
const DEFAULT_HEIGHT = 236;
const SUBTITLE_ICON_SIZE = 14;
const SUBTITLE_OPACITY = 0.72;
// Large text (DESIGN.md: layouts hold at 200%): the card grows with the font, up to 1.5x, so names still fit
// in two lines and the label doesn't cover the whole photo. Beyond that the row scrolls sideways anyway.
const MAX_GROW = 1.5;

/** A photo card: the photo, a heart, an (i) credit button, and the name on a glass label. */
export function PhotoCard({
  photo,
  title,
  subtitle,
  onPress,
  favourite = false,
  onToggleFavourite,
  heart,
  subtitleIcon = IconMapPin,
  titleVariant = 'titleSmall',
  trailing,
  badge,
  accessibilityLabel,
  width = DEFAULT_WIDTH,
  height = DEFAULT_HEIGHT,
}: PhotoCardProps) {
  const { colors, rounded, spacing, scheme } = useTheme();
  const { fontScale, width: windowWidth } = useWindowDimensions();
  const [creditOpen, setCreditOpen] = useState(false);
  const SubtitleIcon = subtitleIcon;
  const grow = Math.min(Math.max(fontScale, 1), MAX_GROW);
  let heartButton: ReactNode = heart ?? null;
  if (!heart && onToggleFavourite) {
    heartButton = (
      <IconButton
        onPhoto
        icon={IconHeart}
        selectedIcon={IconHeartFilled}
        label={favourite ? `Remove ${title} from favourites` : `Save ${title} to favourites`}
        selected={favourite}
        onPress={onToggleFavourite}
      />
    );
  }
  return (
    // The background is what lets Android draw the card's shadow.
    <View style={[{ width: Math.min(width * grow, windowWidth - 2 * spacing.gutter), height: height * grow, borderRadius: rounded.photo, backgroundColor: colors.photoPlaceholder }, elevation(scheme, 1)]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? `${title}, ${subtitle}`}
        onPress={onPress}
        style={[styles.fill, { borderRadius: rounded.photo, backgroundColor: colors.photoPlaceholder }]}
      >
        <View style={[styles.fill, styles.clip, { borderRadius: rounded.photo }]}>
          <CatalogueImage photo={photo} fill />
        </View>
      </Pressable>
      <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { padding: spacing[2] }]}>
        <View pointerEvents="box-none" style={styles.top}>
          {badge ?? null}
          {photo ? <IconButton compact onPhoto icon={IconInfoCircle} label={`Photo credit for ${title}`} onPress={() => setCreditOpen(true)} /> : <View />}
          {badge ? null : heartButton}
        </View>
        <GlassView pointerEvents="none" style={[styles.label, { padding: spacing[3], gap: spacing[2] }]}>
          <View style={[styles.fill, { gap: spacing[1] }]}>
            <Text variant={titleVariant} color="onGlass" numberOfLines={2}>
              {title}
            </Text>
            <View style={[styles.place, { gap: spacing[1] }]}>
              {SubtitleIcon ? <SubtitleIcon size={SUBTITLE_ICON_SIZE} strokeWidth={strokeFor(SUBTITLE_ICON_SIZE)} color={colors.onGlass} /> : null}
              <Text variant="bodySmall" color="onGlass" numberOfLines={2} style={[styles.fill, styles.dim]}>
                {subtitle}
              </Text>
            </View>
          </View>
          {trailing}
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
  label: { flexDirection: 'row', alignItems: 'center' },
  place: { flexDirection: 'row', alignItems: 'center' },
  dim: { opacity: SUBTITLE_OPACITY },
});
