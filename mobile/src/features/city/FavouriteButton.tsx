import { useNavigation } from '@react-navigation/native';
import { IconHeart, IconHeartFilled } from '../../components/icons';
import { IconButton } from '../../components/IconButton';
import { errorMessage } from '../../services/apiErrors';
import { useGetFavouritesQuery, useSetFavouriteMutation } from '../../services/backendApi';
import { notify } from '../../services/notify';
import { useAppSelector } from '../../store';

interface FavouriteButtonProps {
  slug: string;
  /** For screen readers: "Save Agra to favourites". */
  title: string;
  onPhoto?: boolean;
}

/** The heart on a city. Signed out, it opens sign-in; signed in, it saves or removes the city at once. */
export function FavouriteButton({ slug, title, onPhoto = false }: FavouriteButtonProps) {
  const navigation = useNavigation();
  const signedIn = useAppSelector(state => state.auth.status === 'signedIn');
  const { data: favourites } = useGetFavouritesQuery(undefined, { skip: !signedIn });
  const [setFavourite, { isLoading: sending }] = useSetFavouriteMutation();
  const saved = signedIn && (favourites?.some(item => item.city_slug === slug) ?? false);

  async function handlePress() {
    if (!signedIn) {
      navigation.navigate('Login');
      return;
    }
    if (sending) {
      return; // two requests in flight could land in either order and leave the heart wrong
    }
    const result = await setFavourite({ slug, favourite: !saved });
    if (result.error) {
      notify(errorMessage(result.error)); // the heart has already gone back
    }
  }

  return (
    <IconButton
      icon={IconHeart}
      selectedIcon={IconHeartFilled}
      label={saved ? `Remove ${title} from favourites` : `Save ${title} to favourites`}
      onPress={handlePress}
      selected={saved}
      onPhoto={onPhoto}
    />
  );
}
