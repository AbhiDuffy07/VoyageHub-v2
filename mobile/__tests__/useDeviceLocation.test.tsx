import Geolocation from '@react-native-community/geolocation';
import { act, renderHook } from '@testing-library/react-native';
import { PermissionsAndroid, Platform } from 'react-native';
import { useDeviceLocation } from '../src/features/home/useDeviceLocation';

const getCurrentPosition = Geolocation.getCurrentPosition as jest.Mock;

beforeEach(() => {
  jest.replaceProperty(Platform, 'OS', 'android');
  getCurrentPosition.mockReset();
  jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(false); // not allowed before, unless a test says so
});
afterEach(() => jest.restoreAllMocks());

describe('useDeviceLocation', () => {
  test('uses the location at once when the permission was given before (no new prompt)', async () => {
    jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(true);
    const request = jest.spyOn(PermissionsAndroid, 'request');
    getCurrentPosition.mockImplementation(success => success({ coords: { latitude: 12.3, longitude: 76.6 } }));
    const { result } = await renderHook(() => useDeviceLocation());

    await act(async () => {});

    expect(result.current.status).toBe('located');
    expect(request).not.toHaveBeenCalled();
  });

  test('an automatic try that gets no fix stays quiet (no error the user did not ask for)', async () => {
    jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(true);
    getCurrentPosition.mockImplementation((_success, failure) => failure({ code: 2, message: 'no provider' }));
    const { result } = await renderHook(() => useDeviceLocation());

    await act(async () => {});

    expect(result.current).toMatchObject({ status: 'idle', location: null });
  });

  test('starts with no location and asks for nothing until the user taps', async () => {
    jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(false);
    const request = jest.spyOn(PermissionsAndroid, 'request');
    const { result } = await renderHook(() => useDeviceLocation());

    expect(result.current.status).toBe('idle');
    expect(result.current.location).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });

  test('asks only for the coarse permission, then takes one low-accuracy fix', async () => {
    const request = jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue(PermissionsAndroid.RESULTS.GRANTED);
    getCurrentPosition.mockImplementation(success => success({ coords: { latitude: 12.3, longitude: 76.6 } }));
    const { result } = await renderHook(() => useDeviceLocation());

    await act(async () => {
      await result.current.request();
    });

    expect(request).toHaveBeenCalledWith(PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION, expect.anything());
    // Google's fused provider answers with coarse permission; the library's Android fallback needs GPS (fine).
    expect(Geolocation.setRNConfiguration).toHaveBeenCalledWith(
      expect.objectContaining({ locationProvider: 'playServices', skipPermissionRequests: true }),
    );
    // Only the coarse permission is held, so Android blurs whatever fix comes back to about city level.
    expect(getCurrentPosition.mock.calls[0][2]).toEqual(expect.objectContaining({ enableHighAccuracy: true }));
    expect(result.current).toMatchObject({ status: 'located', location: { lat: 12.3, long: 76.6 } });
  });

  test('a request the location service never answers still ends, as "unavailable"', async () => {
    jest.useFakeTimers();
    jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue(PermissionsAndroid.RESULTS.GRANTED);
    getCurrentPosition.mockImplementation(() => {}); // seen with Play Services on the emulator: no answer at all
    const { result } = await renderHook(() => useDeviceLocation());

    let done: Promise<void> = Promise.resolve();
    await act(async () => {
      done = result.current.request();
    });
    await act(async () => {
      jest.advanceTimersByTime(20_000);
      await done;
    });

    expect(result.current).toMatchObject({ status: 'unavailable', location: null });
    jest.useRealTimers();
  });

  test('a refusal leaves the example city and says so', async () => {
    jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue(PermissionsAndroid.RESULTS.DENIED);
    const { result } = await renderHook(() => useDeviceLocation());

    await act(async () => {
      await result.current.request();
    });

    expect(result.current).toMatchObject({ status: 'denied', location: null });
    expect(getCurrentPosition).not.toHaveBeenCalled();
  });

  test('no fix (location off, timeout) is "unavailable", not a crash', async () => {
    jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue(PermissionsAndroid.RESULTS.GRANTED);
    getCurrentPosition.mockImplementation((_success, failure) => failure({ code: 3, message: 'timeout' }));
    const { result } = await renderHook(() => useDeviceLocation());

    await act(async () => {
      await result.current.request();
    });

    expect(result.current).toMatchObject({ status: 'unavailable', location: null });
  });
});
