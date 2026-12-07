import type { NavigatorScreenParams } from '@react-navigation/native';
import type { CategoryFilter } from '../features/catalogue/CategoryChips';
import type { PlanDraftRequest } from '../services/backendTypes';

/** What Save needs beyond the draft's four inputs (api-contract.md: POST /v1/plans). */
export interface PlanSettings {
  travellers: number;
  budgetMinor: number;
  currency: string;
  /** "2026-03-12"; null when the trip is undated. */
  startDate: string | null;
}

export type MainTabParamList = {
  Home: undefined;
  // focusSearch: Home's search box opens search with the keyboard up. category: a Home row's "See all".
  Explore: { focusSearch?: boolean; category?: CategoryFilter } | undefined;
  Plan: undefined; // never shown: pressing it opens the Planner in the root stack
  Trips: undefined;
  Profile: undefined;
};

export type RootStackParamList = {
  MainTabs: NavigatorScreenParams<MainTabParamList>;
  Planner: { city?: string } | undefined; // city: a catalogue slug to fill in ("Plan a trip here")
  PlanDraft: { request: PlanDraftRequest; cityTitle: string; settings: PlanSettings };
  Login: undefined; // opens as a modal; closes itself once signed in
  City: { slug: string; title?: string }; // title: shown in the header while the city file loads
  Trip: { tripId: string };
  DeleteAccount: undefined;
  Favourites: undefined; // hearted cities and places in one list (opened from Profile)
};

declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
