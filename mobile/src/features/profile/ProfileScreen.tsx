import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { Screen } from '../../components/Screen';
import { Text } from '../../components/Text';
import type { RootStackParamList } from '../../navigation/types';
import { useAppSelector } from '../../store';
import { signOut } from '../auth/authApi';

// S33 Profile: only the account section so far (sign in / sign out). Favourites, currency, theme and legal come later.
export function ProfileScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { status, email } = useAppSelector(state => state.auth);
  const [error, setError] = useState<string | null>(null);

  async function handleSignOut() {
    setError(null);
    const result = await signOut();
    if (!result.ok) {
      setError(result.message);
    }
  }

  return (
    <Screen title="Profile" clearNav testID="screen-profile">
      {status === 'signedIn' ? (
        <>
          <Text>{email}</Text>
          {error ? (
            <Text color="error" accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
          <Button label="Sign out" variant="tonal" onPress={handleSignOut} />
          <Button label="Delete account" variant="text" onPress={() => navigation.navigate('DeleteAccount')} />
        </>
      ) : null}
      {status === 'signedOut' ? (
        <>
          <Text color="onSurfaceVariant">Sign in to save trips and generate plans.</Text>
          <Button label="Sign in" onPress={() => navigation.navigate('Login')} />
        </>
      ) : null}
    </Screen>
  );
}
