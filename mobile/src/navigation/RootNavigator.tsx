import { createNativeStackNavigator } from '@react-navigation/native-stack';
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
      {/* The City hero runs under the status bar with its own glass Back and heart buttons. */}
      <Stack.Screen name="City" component={CityScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Trip" component={TripScreen} options={{ title: 'Trip' }} />
      <Stack.Screen name="DeleteAccount" component={DeleteAccountScreen} options={{ title: 'Delete account' }} />
    </Stack.Navigator>
  );
}
