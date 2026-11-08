import { Screen } from '../../components/Screen';
import { Text } from '../../components/Text';

// Placeholder for S07 Explore; the real screen comes in its own feature branch.
export function ExploreScreen() {
  return (
    <Screen title="Explore" testID="screen-explore">
      <Text color="onSurfaceVariant">Search and filter every destination in VoyageHub here.</Text>
    </Screen>
  );
}
