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

type Props = {
  onDone: () => void;
  initialMode?: 'signin' | 'signup';
};

export function LoginScreen({onDone, initialMode}: Props): React.JSX.Element {
  const {signIn, signUp} = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  useEffect(() => {
    if (initialMode) {
      setMode(initialMode);
    }
  }, [initialMode]);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!email || !password) {
      Alert.alert('Missing fields', 'Enter email and password.');
      return;
    }
    setBusy(true);
    const fn = mode === 'signin' ? signIn : signUp;
    const {error} = await fn(email, password);
    setBusy(false);
    if (error) {
      Alert.alert('Auth error', error);
    } else {
      onDone();
    }
  };

  return (
    <ScreenFrame tone="arena">
      <View style={styles.wrap}>
        <Text style={styles.title}>ARENA ACCOUNT</Text>
        <Text style={styles.sub}>
          {mode === 'signin' ? 'Sign in to sync your binder.' : 'Create an account to sync your binder.'}
        </Text>
        <TextInput
          style={styles.input}
          placeholder="Email"
          placeholderTextColor={colors.muted2}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
        />
        <TextInput
          style={styles.input}
          placeholder="Password"
          placeholderTextColor={colors.muted2}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
        />
        <ArcadeButton
          label={busy ? 'WORKING...' : mode === 'signin' ? 'SIGN IN' : 'SIGN UP'}
          onPress={submit}
          full
        />
        <Pressable onPress={() => setMode(mode === 'signin' ? 'signup' : 'signin')}>
          <Text style={styles.switch}>
            {mode === 'signin' ? 'No account? Sign up' : 'Have an account? Sign in'}
          </Text>
        </Pressable>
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
});