import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen } from '../../components/Screen';
import { Text } from '../../components/Text';
import type { RootStackParamList } from '../../navigation/types';

// Placeholder for S19 Trip detail; the real screen comes in its own feature branch.
export function TripScreen({ route }: NativeStackScreenProps<RootStackParamList, 'Trip'>) {
  return (
    <Screen edges={['left', 'right', 'bottom']} testID="screen-trip">
      <Text color="onSurfaceVariant">Trip: {route.params.tripId}</Text>
    </Screen>
  );
}
