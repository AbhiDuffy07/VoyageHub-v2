import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen } from '../../components/Screen';
import { Text } from '../../components/Text';
import type { RootStackParamList } from '../../navigation/types';

// Placeholder for S11 City (destination detail); the real screen comes in its own feature branch.
export function CityScreen({ route }: NativeStackScreenProps<RootStackParamList, 'City'>) {
  return (
    <Screen edges={['left', 'right', 'bottom']} testID="screen-city">
      <Text color="onSurfaceVariant">City: {route.params.slug}</Text>
    </Screen>
  );
}
