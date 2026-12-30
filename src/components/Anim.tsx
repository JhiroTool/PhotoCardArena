import React, {useEffect, useRef} from 'react';
import {
  Animated,
  Easing,
  Platform,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

/** Use the native animation driver everywhere except the web preview. */
export const USE_NATIVE = Platform.OS !== 'web';

/** Fade and slide content in when it mounts. */
export function Reveal({
  children,
  delay = 0,
  offset = 14,
  scaleFrom = 1,
  style,
}: {
  children: React.ReactNode;
  delay?: number;
  offset?: number;
  scaleFrom?: number;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  const v = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const anim = Animated.timing(v, {
      toValue: 1,
      duration: 420,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE,
    });
    anim.start();
    return () => anim.stop();
  }, [delay, v]);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: v,
          transform: [
            {
              translateY: v.interpolate({
                inputRange: [0, 1],
                outputRange: [offset, 0],
              }),
            },
            {
              scale: v.interpolate({
                inputRange: [0, 1],
                outputRange: [scaleFrom, 1],
              }),
            },
          ],
        },
      ]}>
      {children}
    </Animated.View>
  );
}

/** Springy press feedback for any pressable view. */
export function usePressScale(to = 0.96): {
  style: {transform: {scale: Animated.AnimatedInterpolation<number>}[]};
  onPressIn: () => void;
  onPressOut: () => void;
} {
  const v = useRef(new Animated.Value(0)).current;

  const onPressIn = () => {
    Animated.spring(v, {
      toValue: 1,
      friction: 8,
      tension: 320,
      useNativeDriver: USE_NATIVE,
    }).start();
  };
  const onPressOut = () => {
    Animated.spring(v, {
      toValue: 0,
      friction: 6,
      tension: 220,
      useNativeDriver: USE_NATIVE,
    }).start();
  };

  return {
    style: {
      transform: [
        {
          scale: v.interpolate({
            inputRange: [0, 1],
            outputRange: [1, to],
          }),
        },
      ],
    },
    onPressIn,
    onPressOut,
  };
}
