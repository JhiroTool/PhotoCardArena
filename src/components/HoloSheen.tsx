import React, {useEffect, useRef} from 'react';
import {Animated, Easing, Platform, StyleSheet, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';

/** Animated foil sweep used on Epic and Legendary cards. */
export function HoloSheen({strength = 1}: {strength?: number}): React.JSX.Element {
  const sweep = useRef(new Animated.Value(0)).current;
  const nativeDriver = Platform.OS !== 'web';

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(sweep, {
          toValue: 1,
          duration: 2600,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: nativeDriver,
        }),
        Animated.delay(900),
        Animated.timing(sweep, {
          toValue: 0,
          duration: 0,
          useNativeDriver: nativeDriver,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [sweep]);

  const translateX = sweep.interpolate({
    inputRange: [0, 1],
    outputRange: [-360, 360],
  });

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient
        colors={[
          'rgba(255,46,136,0.16)',
          'rgba(53,233,255,0.14)',
          'rgba(216,255,62,0.13)',
          'rgba(166,107,255,0.18)',
        ]}
        start={{x: 0, y: 0}}
        end={{x: 1, y: 1}}
        style={[StyleSheet.absoluteFill, {opacity: 0.5 * strength}]}
      />
      <Animated.View
        style={[
          styles.band,
          {transform: [{translateX}, {rotate: '-18deg'}]},
        ]}>
        <LinearGradient
          colors={[
            'rgba(255,255,255,0)',
            'rgba(255,255,255,0.42)',
            'rgba(130,255,255,0.2)',
            'rgba(255,255,255,0)',
          ]}
          start={{x: 0, y: 0}}
          end={{x: 1, y: 1}}
          style={{flex: 1}}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  band: {
    position: 'absolute',
    top: -160,
    bottom: -160,
    width: 96,
    left: '35%',
    opacity: 0.85,
  },
});
