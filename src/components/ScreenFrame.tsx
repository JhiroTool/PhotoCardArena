import React, {useEffect, useRef} from 'react';
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {colors} from '../theme/theme';

export function ScreenFrame({
  children,
  style,
  tone = 'arena',
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  tone?: 'arena' | 'binder' | 'battle';
}): React.JSX.Element {
  const driftA = useRef(new Animated.Value(0)).current;
  const driftB = useRef(new Animated.Value(0)).current;
  const driftC = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const useNative = Platform.OS !== 'web';
    const makeLoop = (value: Animated.Value, duration: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(value, {
            toValue: 1,
            duration,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: useNative,
          }),
          Animated.timing(value, {
            toValue: 0,
            duration,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: useNative,
          }),
        ]),
      );
    const a = makeLoop(driftA, 5200);
    const b = makeLoop(driftB, 6400);
    const c = makeLoop(driftC, 7600);
    a.start();
    b.start();
    c.start();
    return () => {
      a.stop();
      b.stop();
      c.stop();
    };
  }, [driftA, driftB, driftC]);

  const tint =
    tone === 'binder'
      ? ['#140B2C', '#08060F', '#06131A']
      : tone === 'battle'
        ? ['#200818', '#08060F', '#0A1220']
        : ['#101A2E', '#08060F', '#160A24'];
  return (
    <View style={styles.root}>
      <LinearGradient colors={tint} style={StyleSheet.absoluteFill} />
      <Animated.View
        style={[
          styles.blob,
          styles.blobA,
          {
            transform: [
              {
                translateX: driftA.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, 42],
                }),
              },
              {
                translateY: driftA.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, 28],
                }),
              },
              {
                scale: driftA.interpolate({
                  inputRange: [0, 1],
                  outputRange: [1, 1.12],
                }),
              },
            ],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.blob,
          styles.blobB,
          {
            transform: [
              {
                translateX: driftB.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, -36],
                }),
              },
              {
                translateY: driftB.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, -24],
                }),
              },
              {
                scale: driftB.interpolate({
                  inputRange: [0, 1],
                  outputRange: [1, 1.16],
                }),
              },
            ],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.blob,
          styles.blobC,
          {
            transform: [
              {
                translateX: driftC.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, -30],
                }),
              },
              {
                translateY: driftC.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, -18],
                }),
              },
            ],
          },
        ]}
      />
      <View style={[styles.grid, {pointerEvents: 'none'}]} />
      <View
        style={[
          styles.content,
          {
            paddingTop:
              Platform.OS === 'android' ? 8 : Platform.OS === 'ios' ? 54 : 10,
          },
          style,
        ]}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.ink,
  },
  content: {
    flex: 1,
  },
  blob: {
    position: 'absolute',
    borderRadius: 999,
    opacity: 0.18,
  },
  blobA: {
    width: 320,
    height: 320,
    left: -120,
    top: -100,
    backgroundColor: colors.magenta,
  },
  blobB: {
    width: 260,
    height: 260,
    right: -110,
    top: 180,
    backgroundColor: colors.cyan,
    opacity: 0.12,
  },
  blobC: {
    width: 380,
    height: 380,
    left: 40,
    bottom: -220,
    backgroundColor: colors.lime,
    opacity: 0.08,
  },
  grid: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.05,
    borderWidth: 0,
  },
});
