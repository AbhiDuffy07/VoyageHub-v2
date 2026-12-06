import { IconPhotoOff } from './icons';
import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import type { Photo } from '../services/catalogue/types';
import { useTheme } from '../theme/useTheme';
import { Text } from './Text';

// Wikimedia answers 403 to the app's default agent ("okhttp/..."), so photos say who is asking.
// Wikimedia's policy asks for a contact link; this is the public catalogue repo (no personal email).
export const PHOTO_USER_AGENT = 'VoyageHub/0.1 (Android app; https://github.com/AbhiDuffy07/voyagehub-catalogue)';

const ICON_SIZE = 24;
// The words fit an 88 dp thumbnail: they grow with the user's font size only a little.
const PLACEHOLDER_TEXT_GROWTH = 1.2;

interface CatalogueImageProps {
  photo: Photo | null;
  /** width / height of the frame; the photo is cropped to fill it. Not needed with `fill`. */
  aspectRatio?: number;
  /** Fixed width for thumbnails; full width when left out. */
  width?: number;
  /** What the photo shows, for screen readers. Left out: the photo is decorative. */
  accessibilityLabel?: string;
  /** Fill the parent (a photo card) instead of sizing itself; the parent rounds the corners. */
  fill?: boolean;
}

/** A Commons photo, or a plain placeholder. Never a stand-in photo of another place (screen-plan S12). */
export function CatalogueImage({ photo, aspectRatio = 1, width, accessibilityLabel, fill = false }: CatalogueImageProps) {
  const { colors, rounded, spacing } = useTheme();
  // Remember which URL failed, so a new photo in the same frame is tried again.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const failed = photo !== null && failedUrl === photo.thumb_url;
  const frame = fill ? StyleSheet.absoluteFill : ({ aspectRatio, width: width ?? '100%', borderRadius: rounded.md } as const);

  if (!photo || failed) {
    return (
      <View style={[frame, styles.centre, { backgroundColor: colors.photoPlaceholder, gap: spacing[1] }]}>
        <IconPhotoOff size={ICON_SIZE} color={colors.onPhotoPlaceholder} />
        <Text variant="bodySmall" color="onPhotoPlaceholder" numberOfLines={2} maxFontSizeMultiplier={PLACEHOLDER_TEXT_GROWTH} style={styles.centreText}>
          {photo ? 'Photo unavailable' : 'No photo yet'}
        </Text>
      </View>
    );
  }
  return (
    <Image
      testID="catalogue-image"
      source={{ uri: photo.thumb_url, headers: { 'User-Agent': PHOTO_USER_AGENT } }}
      onError={() => setFailedUrl(photo.thumb_url)}
      resizeMode="cover"
      accessible={Boolean(accessibilityLabel)}
      accessibilityRole={accessibilityLabel ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
      style={[frame, { backgroundColor: colors.photoPlaceholder }]}
    />
  );
}

const styles = StyleSheet.create({ centre: { alignItems: 'center', justifyContent: 'center' }, centreText: { textAlign: 'center' } });
