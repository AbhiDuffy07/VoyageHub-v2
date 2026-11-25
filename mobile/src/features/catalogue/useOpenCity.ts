import { useNavigation } from '@react-navigation/native';
import { useCallback } from 'react';
import type { IndexCity } from '../../services/catalogue/types';

/** Opens a city page above the tabs, with its name in the header while the file loads. */
export function useOpenCity(): (city: IndexCity) => void {
  const navigation = useNavigation();
  return useCallback((city: IndexCity) => navigation.navigate('City', { slug: city.slug, title: city.title }), [navigation]);
}
