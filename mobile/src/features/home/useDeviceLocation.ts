import Geolocation from '@react-native-community/geolocation';
import { useCallback, useEffect, useState } from 'react';
import { PermissionsAndroid, Platform } from 'react-native';
import type { LatLong } from './nearYou';

export type LocationStatus = 'idle' | 'asking' | 'located' | 'denied' | 'unavailable';

// A coarse fix is all "near you" needs (city scale); an hour-old fix is fine and answers at once.
const FIX_TIMEOUT_MS = 15_000;
const FIX_MAX_AGE_MS = 60 * 60 * 1000;

function currentPosition(): Promise<LatLong | null> {
  return new Promise(resolve => {
    Geolocation.getCurrentPosition(
      position => resolve({ lat: position.coords.latitude, long: position.coords.longitude }),
      () => resolve(null), // location off, no fix in time: the screen keeps the example city
      { enableHighAccuracy: false, timeout: FIX_TIMEOUT_MS, maximumAge: FIX_MAX_AGE_MS },
    );
  });
}

async function askPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true; // shortcut: iOS asks through the library on the first fix; set it up when the iOS app starts.
  }
  const answer = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION, {
    title: 'Show places near you',
    message: 'VoyageHub uses your approximate location only to sort places by distance. It is not saved.',
    buttonPositive: 'Allow',
    buttonNegative: 'Not now',
  });
  return answer === PermissionsAndroid.RESULTS.GRANTED;
}

/** The user's approximate location, asked for only when they tap "Use my location". Kept in memory, never saved. */
export function useDeviceLocation() {
  const [status, setStatus] = useState<LocationStatus>('idle');
  const [location, setLocation] = useState<LatLong | null>(null);

  // quiet: the app tried on its own, so a missing fix is not reported as an error.
  const locate = useCallback(async (quiet: boolean) => {
    const fix = await currentPosition();
    setLocation(fix);
    if (fix) {
      setStatus('located');
    } else {
      setStatus(quiet ? 'idle' : 'unavailable');
    }
  }, []);

  const request = useCallback(async () => {
    setStatus('asking');
    if (!(await askPermission())) {
      setStatus('denied');
      return;
    }
    await locate(false);
  }, [locate]);

  // Allowed on an earlier visit: use it straight away, with no new prompt.
  useEffect(() => {
    let active = true;
    if (Platform.OS === 'android') {
      PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION)
        .then(granted => (granted && active ? locate(true) : undefined))
        .catch(() => undefined); // checking is best-effort: the button still works
    }
    return () => {
      active = false;
    };
  }, [locate]);

  return { status, location, request };
}
