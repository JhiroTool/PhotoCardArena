import React, {useEffect, useState} from 'react';
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {ScreenFrame} from '../components/ScreenFrame';
import {ArcadeButton} from '../components/ArcadeButton';
import {colors, fonts} from '../theme/theme';
import {useAuth} from '../state/AuthProvider';
import {APP_VERSION} from '../lib/version';

type Props = {
  onDone: () => void;
  initialMode?: 'signin' | 'signup';
};

type Mode = 'signin' | 'signup' | 'reset';

export function LoginScreen({onDone, initialMode}: Props): React.JSX.Element {
  const {signIn, signUp, resetPassword} = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<Mode>('signin');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (initialMode) {
      setMode(initialMode);
    }
  }, [initialMode]);

  const submit = async () => {
    if (!email.trim()) {
      Alert.alert('Missing field', 'Enter your email.');
      return;
    }
    if (mode === 'reset') {
      setBusy(true);
      const {error} = await resetPassword(email);
      setBusy(false);
      if (error) {
        Alert.alert('Could not send the email', error);
        return;
      }
      Alert.alert(
        'Check your email',
        'We sent a link to reset your password. Open it on this phone, then sign in with the new password.',
      );
      setMode('signin');
      return;
    }
    if (!password) {
      Alert.alert('Missing field', 'Enter your password.');
      return;
    }
    setBusy(true);
    if (mode === 'signin') {
      const {error} = await signIn(email.trim(), password);
      setBusy(false);
      if (error) {
        Alert.alert('Sign in failed', error);
        return;
      }
      onDone();
      return;
    }
    const {error, needsConfirm} = await signUp(email.trim(), password);
    setBusy(false);
    if (error) {
      Alert.alert('Sign up failed', error);
      return;
    }
    if (needsConfirm) {
      Alert.alert(
        'Check your email',
        'Open the link in the email to confirm the account. Then sign in here.',
      );
      setMode('signin');
      return;
    }
    onDone();
  };

  const title =
    mode === 'signin'
      ? 'ARENA ACCOUNT'
      : mode === 'signup'
        ? 'NEW ACCOUNT'
        : 'RESET PASSWORD';
  const sub =
    mode === 'signin'
      ? 'Sign in to sync your binder.'
      : mode === 'signup'
        ? 'Create an account to sync your binder.'
        : 'Enter your email. We will send a reset link.';
  const action =
    mode === 'signin'
      ? 'SIGN IN'
      : mode === 'signup'
        ? 'SIGN UP'
        : 'SEND RESET EMAIL';

  return (
    <ScreenFrame tone="arena">
      <View style={styles.wrap}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.sub}>{sub}</Text>
        <TextInput
          style={styles.input}
          placeholder="Email"
          placeholderTextColor={colors.muted2}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          accessibilityLabel="Email"
        />
        {mode !== 'reset' ? (
          <TextInput
            style={styles.input}
            placeholder="Password"
            placeholderTextColor={colors.muted2}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            accessibilityLabel="Password"
          />
        ) : null}
        <ArcadeButton
          label={busy ? 'WORKING...' : action}
          onPress={submit}
          full
        />
        {mode === 'signin' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Forgot password"
            onPress={() => setMode('reset')}>
            <Text style={styles.switch}>Forgot password?</Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={mode === 'signin' ? 'Go to sign up' : 'Go to sign in'}
          onPress={() => setMode(mode === 'signin' ? 'signup' : 'signin')}>
          <Text style={styles.switch}>
            {mode === 'signin' ? 'No account? Sign up' : 'Back to sign in'}
          </Text>
        </Pressable>
        <Text style={styles.version}>v{APP_VERSION}</Text>
      </View>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.white,
    textAlign: 'center',
    marginBottom: 8,
  },
  sub: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.muted,
    textAlign: 'center',
    marginBottom: 24,
  },
  input: {
    backgroundColor: 'rgba(21,16,39,0.9)',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: colors.white,
    fontFamily: fonts.regular,
    fontSize: 14,
    marginBottom: 12,
  },
  switch: {
    fontFamily: fonts.bold,
    fontSize: 9,
    color: colors.cyan,
    textAlign: 'center',
    marginTop: 16,
    letterSpacing: 1,
  },
  version: {
    fontFamily: fonts.bold,
    fontSize: 9,
    color: colors.muted2,
    textAlign: 'center',
    marginTop: 28,
    letterSpacing: 0.8,
  },
});
