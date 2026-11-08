import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Compass, House, Luggage, Plus, User } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { ExploreScreen } from '../features/explore/ExploreScreen';
import { HomeScreen } from '../features/home/HomeScreen';
import { ProfileScreen } from '../features/profile/ProfileScreen';
import { TripsScreen } from '../features/trips/TripsScreen';
import { useTheme } from '../theme/useTheme';
import type { MainTabParamList, RootStackParamList } from './types';

const Tab = createBottomTabNavigator<MainTabParamList>();

interface TabIconProps {
  color: string;
  size: number;
}

const homeIcon = ({ color, size }: TabIconProps) => <House color={color} size={size} />;
const exploreIcon = ({ color, size }: TabIconProps) => <Compass color={color} size={size} />;
const tripsIcon = ({ color, size }: TabIconProps) => <Luggage color={color} size={size} />;
const profileIcon = ({ color, size }: TabIconProps) => <User color={color} size={size} />;

/** The centre Plan button: a violet pill with a plus (violet = "you can act here"). */
function PlanIcon(_: TabIconProps) {
  const { colors, rounded } = useTheme();
  return (
    <View style={[styles.planPill, { backgroundColor: colors.primary, borderRadius: rounded.pill }]}>
      <Plus color={colors.onPrimary} size={PLAN_ICON_SIZE} />
    </View>
  );
}
const planIcon = (props: TabIconProps) => <PlanIcon {...props} />;

// The Plan tab never shows a page: pressing it opens the Planner above the tabs (screen-plan §1).
function NoScreen() {
  return null;
}

export function MainTabs() {
  const { colors, typography } = useTheme();
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.onSurfaceVariant,
        tabBarLabelStyle: typography.labelMedium,
        tabBarStyle: { backgroundColor: colors.surfaceContainerLowest, borderTopWidth: 0 },
      }}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ tabBarIcon: homeIcon }} />
      <Tab.Screen name="Explore" component={ExploreScreen} options={{ tabBarIcon: exploreIcon }} />
      <Tab.Screen
        name="Plan"
        component={NoScreen}
        options={{ tabBarIcon: planIcon, tabBarAccessibilityLabel: 'Plan a trip' }}
        listeners={({ navigation }) => ({
          tabPress: event => {
            event.preventDefault();
            navigation.getParent<NativeStackNavigationProp<RootStackParamList>>()?.navigate('Planner');
          },
        })}
      />
      <Tab.Screen name="Trips" component={TripsScreen} options={{ tabBarIcon: tripsIcon }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ tabBarIcon: profileIcon }} />
    </Tab.Navigator>
  );
}

// The pill must fit bottom-tabs' 28dp icon slot or it covers the "Plan" label; the hit area is the whole tab.
const PLAN_PILL_WIDTH = 52;
const PLAN_PILL_HEIGHT = 28;
const PLAN_ICON_SIZE = 20;

const styles = StyleSheet.create({
  planPill: {
    width: PLAN_PILL_WIDTH,
    height: PLAN_PILL_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
