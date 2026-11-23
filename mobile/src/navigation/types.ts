import type { NavigatorScreenParams } from '@react-navigation/native';

export type MainTabParamList = {
  Home: undefined;
  Explore: undefined;
  Plan: undefined; // never shown: pressing it opens the Planner in the root stack
  Trips: undefined;
  Profile: undefined;
};

export type RootStackParamList = {
  MainTabs: NavigatorScreenParams<MainTabParamList>;
  Planner: undefined;
  Login: undefined; // opens as a modal; closes itself once signed in
  City: { slug: string };
  Trip: { tripId: string };
};

declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
