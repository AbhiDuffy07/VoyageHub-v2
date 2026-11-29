import { useNavigation } from '@react-navigation/native';
import { memo, useMemo, type ReactNode } from 'react';
import { PhotoCard } from '../../components/PhotoCard';
import type { AppIcon } from '../../components/icons';
import { PlaceHeartButton } from './PlaceHeartButton';
import { placeSubtitle, toPlaceRef } from './placeText';
import type { ShowcasePlace } from './showcasePlaces';

interface PlaceCardProps {
  place: ShowcasePlace;
  /** Defaults to "City, Country". */
  subtitle?: string;
  subtitleIcon?: AppIcon | null;
  titleVariant?: 'titleSmall' | 'titleMedium';
  width?: number;
  height?: number;
  trailing?: ReactNode;
}

/** A real place on a photo card, with its saved-place heart. Opens its city (there is no place page yet). */
export const PlaceCard = memo(function PlaceCardView({ place, subtitle, subtitleIcon, titleVariant, width, height, trailing }: PlaceCardProps) {
  const navigation = useNavigation();
  const ref = useMemo(() => toPlaceRef(place), [place]);
  return (
    <PhotoCard
      photo={place.photo}
      title={place.name}
      subtitle={subtitle ?? placeSubtitle(place)}
      subtitleIcon={subtitleIcon}
      titleVariant={titleVariant}
      width={width}
      height={height}
      trailing={trailing}
      heart={<PlaceHeartButton place={ref} />}
      onPress={() => navigation.navigate('City', { slug: place.citySlug, title: place.cityTitle })}
    />
  );
});
