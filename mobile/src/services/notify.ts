import { Alert, Platform, ToastAndroid } from 'react-native';

/** A short message about something that just failed, without taking the user off the screen. */
export function notify(message: string): void {
  if (Platform.OS === 'android') {
    ToastAndroid.show(message, ToastAndroid.SHORT);
  } else {
    // shortcut: iOS has no toast; an alert until a shared snackbar component exists (iOS comes later).
    Alert.alert(message);
  }
}
