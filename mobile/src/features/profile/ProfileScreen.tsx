import { Screen } from '../../components/Screen';
import { Text } from '../../components/Text';

// Placeholder for S33 Profile; the real screen comes in its own feature branch.
export function ProfileScreen() {
  return (
    <Screen title="Profile" testID="screen-profile">
      <Text color="onSurfaceVariant">Your account, favourites, currency and theme settings will live here.</Text>
    </Screen>
  );
}
