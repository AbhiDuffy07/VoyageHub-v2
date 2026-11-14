import { useNavigation } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';
import { Button } from '../../components/Button';
import { Screen } from '../../components/Screen';
import { Text } from '../../components/Text';
import { useAppSelector } from '../../store';
import { useTheme } from '../../theme/useTheme';
import { sendEmailCode, verifyEmailCode } from './authApi';

/** S02 + S03 in one screen: email, then the 6-digit code. Plain on purpose; the real design comes with the Login screen. */
export function LoginScreen() {
  const navigation = useNavigation();
  const status = useAppSelector(state => state.auth.status);
  const { colors, spacing, rounded, typography } = useTheme();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Sign-in finished (the Supabase listener updated Redux): return to the screen that asked for it.
  useEffect(() => {
    if (status === 'signedIn' && navigation.canGoBack()) {
      navigation.goBack();
    }
  }, [status, navigation]);

  async function submit() {
    setBusy(true);
    setError(null);
    const result = step === 'email' ? await sendEmailCode(email) : await verifyEmailCode(email, code);
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
    } else if (step === 'email') {
      setStep('code');
    }
  }

  const inputStyle = [
    typography.bodyLarge,
    styles.input,
    {
      color: colors.onSurface,
      backgroundColor: colors.surfaceContainerHigh,
      borderRadius: rounded.pill,
      paddingHorizontal: spacing[4],
    },
  ];

  return (
    <Screen edges={['left', 'right', 'bottom']} testID="screen-login">
      <Text variant="titleMedium" accessibilityRole="header">
        {step === 'email' ? 'Sign in to save trips and generate plans' : 'Enter your code'}
      </Text>
      {step === 'email' ? (
        <TextInput
          accessibilityLabel="Email address"
          autoCapitalize="none"
          autoComplete="email"
          autoCorrect={false}
          keyboardType="email-address"
          onChangeText={setEmail}
          placeholder="Email address"
          placeholderTextColor={colors.onSurfaceVariant}
          style={inputStyle}
          value={email}
        />
      ) : (
        <>
          <Text color="onSurfaceVariant">We sent a code to {email.trim().toLowerCase()}</Text>
          <TextInput
            accessibilityLabel="6-digit code"
            autoComplete="one-time-code"
            keyboardType="number-pad"
            maxLength={6}
            onChangeText={setCode}
            placeholder="6-digit code"
            placeholderTextColor={colors.onSurfaceVariant}
            style={inputStyle}
            value={code}
          />
        </>
      )}
      {error ? (
        <Text color="error" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <Button label={step === 'email' ? 'Send code' : 'Verify'} onPress={submit} loading={busy} />
      {step === 'code' ? (
        <Button
          label="Use a different email"
          variant="text"
          onPress={() => {
            setStep('email');
            setCode('');
            setError(null);
          }}
        />
      ) : null}
    </Screen>
  );
}

// Same touch-target height as Button (DESIGN.md: 48dp).
const INPUT_HEIGHT = 48;
const styles = StyleSheet.create({ input: { minHeight: INPUT_HEIGHT } });
