import { useMemo } from 'react';
import { useGetFeaturedCitiesQuery } from '../../services/catalogueApi';
import { FEATURED_CITIES } from './featuredCities';
import { buildShowcase } from './showcase';

/** The featured cities, loaded once and shared by Home and Explore (RTK Query caches the one request). */
export function useShowcase() {
  const query = useGetFeaturedCitiesQuery(FEATURED_CITIES);
  const showcase = useMemo(() => buildShowcase(query.data?.cities ?? []), [query.data]);
  return { ...query, showcase };
}
