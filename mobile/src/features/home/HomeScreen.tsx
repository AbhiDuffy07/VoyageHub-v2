import { Screen } from '../../components/Screen';
import { Text } from '../../components/Text';

// Placeholder for S06 Home; the real screen comes in its own feature branch.
export function HomeScreen() {
  return (
    <Screen title="Home" testID="screen-home">
      <Text color="onSurfaceVariant">Search, featured places, collections and stories will live here.</Text>
    </Screen>
  );
}
