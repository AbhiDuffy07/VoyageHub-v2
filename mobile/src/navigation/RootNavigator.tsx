import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { LoginScreen } from '../features/auth/LoginScreen';
import { CityScreen } from '../features/city/CityScreen';
import { FavouritesScreen } from '../features/favourites/FavouritesScreen';
import { PlanDraftScreen } from '../features/planner/PlanDraftScreen';
import { PlannerScreen } from '../features/planner/PlannerScreen';
import { DeleteAccountScreen } from '../features/profile/DeleteAccountScreen';
import { TripScreen } from '../features/trips/TripScreen';
import { MainTabs } from './MainTabs';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

/** Root stack: the tabs, plus full-screen pages that open above them (Back returns). */
export function RootNavigator() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="MainTabs" component={MainTabs} options={{ headerShown: false }} />
      {/* The planner flow draws its own header (close, step N of 5); the draft has the Trip cover. */}
      <Stack.Screen name="Planner" component={PlannerScreen} options={{ headerShown: false }} />
      <Stack.Screen name="PlanDraft" component={PlanDraftScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Login"component={LoginScreen} options={{ title: 'Sign in', presentation: 'modal' }} />
      {/* The City hero runs under the status bar with its own glass Back and heart buttons. */}
      <Stack.Screen name="City" component={CityScreen} options={{ headerShown: false }} />
      {/* The Trip cover runs under the status bar with its own glass Back button. */}
      <Stack.Screen name="Trip" component={TripScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Favourites" component={FavouritesScreen} options={{ title: 'Favourites' }} />
      <Stack.Screen name="DeleteAccount" component={DeleteAccountScreen} options={{ title: 'Delete account' }} />
    </Stack.Navigator>
  );
}
