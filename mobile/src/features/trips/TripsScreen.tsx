import { Screen } from '../../components/Screen';
import { Text } from '../../components/Text';

// Placeholder for S32 My Trips; the real screen comes in its own feature branch.
export function TripsScreen() {
  return (
    <Screen title="Trips" testID="screen-trips">
      <Text color="onSurfaceVariant">Your upcoming, past and saved trips will live here.</Text>
    </Screen>
  );
}
