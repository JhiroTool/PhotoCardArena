import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Animated, Easing, StatusBar, StyleSheet, View} from 'react-native';
import {ArenaProvider, useArena} from './src/state/ArenaProvider';
import {AuthProvider, useAuth} from './src/state/AuthProvider';
import {AppShell} from './src/AppShell';
import {SplashOverlay} from './src/components/SplashOverlay';
import {colors} from './src/theme/theme';

function Root(): React.JSX.Element {
  const {loading} = useAuth();
  const {ready} = useArena();
  const [splashGone, setSplashGone] = useState(false);
  const content = useRef(new Animated.Value(0)).current;

  const handleExitStart = useCallback(() => {
    Animated.timing(content, {
      toValue: 1,
      duration: 620,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [content]);

  const handleSplashFinish = useCallback(() => setSplashGone(true), []);

  useEffect(() => {
    if (splashGone) {
      content.setValue(1);
    }
  }, [splashGone, content]);

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor={colors.ink} />
      <Animated.View
        style={[
          styles.app,
          {
            opacity: content.interpolate({
              inputRange: [0, 1],
              outputRange: [0.6, 1],
            }),
            transform: [
              {
                scale: content.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.96, 1],
                }),
              },
            ],
          },
        ]}>
        <AppShell />
      </Animated.View>
      {!splashGone ? (
        <SplashOverlay
          ready={ready && !loading}
          onExitStart={handleExitStart}
          onFinish={handleSplashFinish}
        />
      ) : null}
    </View>
  );
}

function AppContent(): React.JSX.Element {
  const {user, loading} = useAuth();
  return (
    <ArenaProvider accountId={user?.id ?? null} authLoading={loading}>
      <Root />
    </ArenaProvider>
  );
}

function App(): React.JSX.Element {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.ink,
  },
  app: {
    flex: 1,
  },
});

export default App;
