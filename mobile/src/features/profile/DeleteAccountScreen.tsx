import { useNavigation } from '@react-navigation/native';
import { IconAlertCircle, IconHeart, IconLuggage, IconUserCircle, type AppIcon } from '../../components/icons';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { Screen } from '../../components/Screen';
import { Text } from '../../components/Text';
import { TextField } from '../../components/TextField';
import { api } from '../../services/api';
import { errorCode, errorMessage } from '../../services/apiErrors';
import { useDeleteAccountMutation } from '../../services/backendApi';
import { useAppDispatch, useAppSelector } from '../../store';
import { useTheme } from '../../theme/useTheme';
import { signOut } from '../auth/authApi';

const CONFIRM_WORD = 'DELETE';
const ICON_SIZE = 20;

const DELETED: { icon: AppIcon; text: string }[] = [
  { icon: IconLuggage, text: 'Your trips, with their days and plans' },
  { icon: IconHeart, text: 'Your favourite cities' },
  { icon: IconUserCircle, text: 'Your profile and sign-in' },
];

// A lost answer (no connection, timeout) may hide a deletion that went through: a retry would then just get 401.
const MAY_HAVE_WORKED = new Set(['account_delete_unconfirmed', 'network_error', 'timeout']);
const mayHaveWorked = (code: string | null) => code !== null && MAY_HAVE_WORKED.has(code);

/** S05 Delete account (a Google Play requirement). Plain words, never playful: what goes, then a typed confirmation. */
export function DeleteAccountScreen() {
  const { colors, spacing } = useTheme();
  const navigation = useNavigation();
  const dispatch = useAppDispatch();
  const email = useAppSelector(state => state.auth.email);
  const [deleteAccount, { isLoading }] = useDeleteAccountMutation();
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [unconfirmed, setUnconfirmed] = useState(false);

  async function handleDelete() {
    setError(null);
    const result = await deleteAccount();
    if (result.error) {
      if (mayHaveWorked(errorCode(result.error))) {
        setUnconfirmed(true);
        setError(errorMessage({ ...result.error, code: 'account_delete_unconfirmed' }));
        return;
      }
      setError(errorMessage(result.error));
      return;
    }
    dispatch(api.util.resetApiState()); // nothing of the deleted account stays cached
    // Local only: the server session went with the account. Even if clearing fails, the account is gone.
    await signOut('local');
    navigation.navigate('MainTabs', { screen: 'Home' });
  }

  // The delete may have worked: signing in again shows whether the account still exists.
  async function handleSignInToCheck() {
    await signOut('local');
    navigation.navigate('Login');
  }

  return (
    <Screen edges={['left', 'right', 'bottom']} testID="screen-delete-account">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing[6], paddingBottom: spacing[4] }}>
        <View style={{ gap: spacing[2] }}>
          <Text variant="bodyLarge">Deleting your account removes all of this straight away. It can't be undone.</Text>
          {email ? <Text color="onSurfaceVariant">Signed in as {email}</Text> : null}
        </View>

        <Card>
          <View style={{ gap: spacing[4] }} accessibilityRole="list">
            {DELETED.map(({ icon: Icon, text }) => (
              <View key={text} style={[styles.row, { gap: spacing[3] }]}>
                <Icon size={ICON_SIZE} color={colors.onSurfaceVariant} />
                <Text style={styles.fill}>{text}</Text>
              </View>
            ))}
          </View>
        </Card>

        {error ? (
          <View accessible accessibilityRole="alert" style={[styles.row, { gap: spacing[2] }]}>
            <IconAlertCircle size={ICON_SIZE} color={colors.error} />
            <Text color="error" style={styles.fill}>
              {error}
            </Text>
          </View>
        ) : null}

        {unconfirmed ? (
          <Button label="Sign in to check" onPress={handleSignInToCheck} />
        ) : (
          <View style={{ gap: spacing[4] }}>
            <TextField
              label={`Type ${CONFIRM_WORD} to confirm`}
              value={confirm}
              onChangeText={setConfirm}
              autoCapitalize="characters"
              autoCorrect={false}
              editable={!isLoading}
            />
            <Button
              label="Delete my account"
              variant="danger"
              onPress={handleDelete}
              disabled={confirm !== CONFIRM_WORD}
              loading={isLoading}
            />
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  fill: { flex: 1 },
});
