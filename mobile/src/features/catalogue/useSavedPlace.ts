import { useNavigation } from '@react-navigation/native';
import { useRef } from 'react';
import { errorMessage } from '../../services/apiErrors';
import {
  findSavedPlace,
  useGetFavouritePlacesQuery,
  useSetFavouritePlaceMutation,
  type PlaceRef,
} from '../../services/favouritePlacesApi';
import { notify } from '../../services/notify';
import { useAppSelector } from '../../store';

export interface SavedPlaceState {
  saved: boolean;
  /** Saves or removes the place. Signed out, it opens sign-in instead. Errors are shown; the heart goes back by itself. */
  setSaved: (next: boolean) => Promise<void>;
}

/** One place's saved state, shared by every heart on Home and Explore and by swipe-right. */
export function useSavedPlace(place: PlaceRef): SavedPlaceState {
  const navigation = useNavigation();
  const signedIn = useAppSelector(state => state.auth.status === 'signedIn');
  const { data: rows } = useGetFavouritePlacesQuery(undefined, { skip: !signedIn });
  const [setFavouritePlace] = useSetFavouritePlaceMutation();
  // Two requests for one place in flight could land in either order and leave the heart wrong.
  const sending = useRef(false);
  const saved = signedIn && rows !== undefined && findSavedPlace(rows, place) !== undefined;

  async function setSaved(next: boolean) {
    if (!signedIn) {
      navigation.navigate('Login');
      return;
    }
    if (sending.current || next === saved) {
      return;
    }
    sending.current = true;
    try {
      const result = await setFavouritePlace({ place, favourite: next });
      if (result.error) {
        notify(errorMessage(result.error));
      }
    } finally {
      sending.current = false;
    }
  }

  return { saved, setSaved };
}
