import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { PlannerScreen } from '../features/planner/PlannerScreen';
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
    </Stack.Navigator>
  );
}
