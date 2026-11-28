import type { RouteProp } from '@react-navigation/native';
import { createNativeStackNavigator, type NativeStackNavigationOptions } from '@react-navigation/native-stack';
import { FavouriteButton } from '../features/city/FavouriteButton';
import { LoginScreen } from '../features/auth/LoginScreen';
import { CityScreen } from '../features/city/CityScreen';
import { PlanDraftScreen } from '../features/planner/PlanDraftScreen';
import { PlannerScreen } from '../features/planner/PlannerScreen';
import { DeleteAccountScreen } from '../features/profile/DeleteAccountScreen';
import { TripScreen } from '../features/trips/TripScreen';
import { useTheme } from '../theme/useTheme';
import { MainTabs } from './MainTabs';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

// shortcut: the heart sits in the stack header until the visual pass puts it in the photo hero (PR 4).
function cityOptions({ route }: { route: RouteProp<RootStackParamList, 'City'> }): NativeStackNavigationOptions {
  const title = route.params.title ?? 'City';
  return {
    title,
    headerRight: () => <FavouriteButton slug={route.params.slug} title={route.params.title ?? 'this city'} />,
  };
}

/** Root stack: the tabs, plus full-screen pages that open above them (Back returns). */
export function RootNavigator() {
  const { typography } = useTheme();
  return (
    <Stack.Navigator>
      <Stack.Screen name="MainTabs" component={MainTabs} options={{ headerShown: false }} />
      <Stack.Screen
        name="Planner"
        component={PlannerScreen}
        options={{ title: 'Plan a trip', headerTitleStyle: { fontFamily: typography.titleMedium.fontFamily } }}
      />
      <Stack.Screen name="PlanDraft" component={PlanDraftScreen} options={{ title: 'Your plan' }} />
      <Stack.Screen name="Login"component={LoginScreen} options={{ title: 'Sign in', presentation: 'modal' }} />
      <Stack.Screen name="City" component={CityScreen} options={cityOptions} />
      <Stack.Screen name="Trip" component={TripScreen} options={{ title: 'Trip' }} />
      <Stack.Screen name="DeleteAccount" component={DeleteAccountScreen} options={{ title: 'Delete account' }} />
    </Stack.Navigator>
  );
}
