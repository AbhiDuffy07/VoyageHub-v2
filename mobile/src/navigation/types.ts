import type { NavigatorScreenParams } from '@react-navigation/native';

export type MainTabParamList = {
  Home: undefined;
  Explore: { focusSearch?: boolean } | undefined; // focusSearch: Home's search box puts the keyboard up
  Plan: undefined; // never shown: pressing it opens the Planner in the root stack
  Trips: undefined;
  Profile: undefined;
};

export type RootStackParamList = {
  MainTabs: NavigatorScreenParams<MainTabParamList>;
  Planner: undefined;
  Login: undefined; // opens as a modal; closes itself once signed in
  City: { slug: string; title?: string }; // title: shown in the header while the city file loads
  Trip: { tripId: string };
  DeleteAccount: undefined;
};

declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
