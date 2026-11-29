import { IconHeart, IconHeartFilled } from '../../components/icons';
import { IconButton } from '../../components/IconButton';
import type { PlaceRef } from '../../services/favouritePlacesApi';
import { useSavedPlace } from './useSavedPlace';

interface PlaceHeartButtonProps {
  place: PlaceRef;
  onPhoto?: boolean;
}

/** The heart on a place card. Signed out, it opens sign-in; signed in, it saves or removes the place at once. */
export function PlaceHeartButton({ place, onPhoto = true }: PlaceHeartButtonProps) {
  const { saved, setSaved } = useSavedPlace(place);
  return (
    <IconButton
      icon={IconHeart}
      selectedIcon={IconHeartFilled}
      label={saved ? `Remove ${place.name} from saved places` : `Save ${place.name}`}
      onPress={() => void setSaved(!saved)}
      selected={saved}
      onPhoto={onPhoto}
    />
  );
}
