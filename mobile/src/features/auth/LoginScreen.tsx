import { useNavigation } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { Button } from '../../components/Button';
import { Screen } from '../../components/Screen';
import { Text } from '../../components/Text';
import { TextField } from '../../components/TextField';
import { useAppSelector } from '../../store';
import { sendEmailCode, verifyEmailCode } from './authApi';
import { signInWithGoogle } from './googleSignIn';

/** S02 + S03 in one screen: email, then the 6-digit code. Plain on purpose; the real design comes with the Login screen. */
export function LoginScreen() {
  const navigation = useNavigation();
  const status = useAppSelector(state => state.auth.status);
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [googleBusy, setGoogleBusy] = useState(false);

  // Sign-in finished (the Supabase listener updated Redux): return to the screen that asked for it.
  useEffect(() => {
    if (status === 'signedIn' && navigation.canGoBack()) {
      navigation.goBack();
    }
  }, [status, navigation]);

  async function submit() {
    setBusy(true);
    setError(null);
    setGoogleError(null);
    const result = step === 'email' ? await sendEmailCode(email) : await verifyEmailCode(email, code);
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
    } else if (step === 'email') {
      setStep('code');
    }
  }

  // Success needs no handling here: the Supabase listener updates Redux and the effect above closes this screen.
  async function continueWithGoogle() {
    setGoogleBusy(true);
    setGoogleError(null);
    setError(null);
    const result = await signInWithGoogle();
    setGoogleBusy(false);
    if (!result.ok && 'message' in result) {
      setGoogleError(result.message);
    }
  }

  return (
    <Screen edges={['left', 'right', 'bottom']} testID="screen-login">
      <Text variant="titleMedium" accessibilityRole="header">
        {step === 'email' ? 'Sign in to save trips and generate plans' : 'Enter your code'}
      </Text>
      {step === 'email' ? (
        <TextField
          label="Email address"
          autoCapitalize="none"
          autoComplete="email"
          autoCorrect={false}
          keyboardType="email-address"
          onChangeText={setEmail}
          value={email}
          error={error}
        />
      ) : (
        <>
          <Text color="onSurfaceVariant">We sent a code to {email.trim().toLowerCase()}</Text>
          <TextField
            label="6-digit code"
            autoComplete="one-time-code"
            keyboardType="number-pad"
            maxLength={6}
            onChangeText={setCode}
            value={code}
            error={error}
          />
        </>
      )}
      <Button label={step === 'email' ? 'Send code' : 'Verify'} onPress={submit} loading={busy} disabled={googleBusy} />
      {step === 'email' ? (
        <>
          <Button label="Continue with Google" variant="tonal" onPress={continueWithGoogle} loading={googleBusy} disabled={busy} />
          {googleError ? (
            <Text color="error" accessibilityRole="alert">
              {googleError}
            </Text>
          ) : null}
        </>
      ) : null}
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
