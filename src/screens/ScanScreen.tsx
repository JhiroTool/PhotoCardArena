import React, {useEffect, useRef} from 'react';
import {
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {colors, fonts} from '../theme/theme';
import {USE_NATIVE} from '../components/Anim';

const STEPS = [
  'READING PIXELS',
  'SCORING SHARPNESS + LIGHT',
  'LABELLING THE SUBJECT',
  'CHECKING THE CLOCK',
  'BUILDING THE CARD',
];

function StepRow({
  label,
  index,
  step,
}: {
  label: string;
  index: number;
  step: number;
}): React.JSX.Element {
  const active = index === step;
  const done = index < step;
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active) {
      pulse.setValue(0);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 520,
          easing: Easing.out(Easing.quad),
          useNativeDriver: USE_NATIVE,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 520,
          easing: Easing.in(Easing.quad),
          useNativeDriver: USE_NATIVE,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, pulse]);

  return (
    <View style={styles.stepRow}>
      <Animated.View
        style={[
          styles.dot,
          done && styles.dotDone,
          active && styles.dotActive,
          {
            transform: [
              {
                scale: active
                  ? pulse.interpolate({
                      inputRange: [0, 1],
                      outputRange: [1, 1.22],
                    })
                  : 1,
              },
            ],
          },
        ]}>
        <Text style={[styles.dotText, done && styles.dotTextDone]}>
          {done ? '✓' : index + 1}
        </Text>
      </Animated.View>
      <Text
        style={[
          styles.stepText,
          done && styles.stepDone,
          active && styles.stepActive,
        ]}>
        {label}
      </Text>
    </View>
  );
}

export function ScanScreen({
  photoPath,
  step,
}: {
  photoPath: string;
  step: number;
}): React.JSX.Element {
  const scan = useRef(new Animated.Value(0)).current;
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(scan, {
        toValue: 1,
        duration: 1500,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: USE_NATIVE,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [scan]);

  useEffect(() => {
    Animated.timing(progress, {
      toValue: Math.min(1, step / STEPS.length + 0.08),
      duration: 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [step, progress]);

  const translateY = scan.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 300],
  });
  const photoScale = scan.interpolate({
    inputRange: [0, 1],
    outputRange: [1.04, 0.99],
  });

  return (
    <View style={styles.root}>
      <View style={styles.photoWrap}>
        <Animated.Image
          source={{
            uri: photoPath.startsWith('file://')
              ? photoPath
              : `file://${photoPath}`,
          }}
          style={[styles.photo, {transform: [{scale: photoScale}]}]}
          resizeMode="cover"
          blurRadius={2}
        />
        <LinearGradient
          colors={['rgba(8,6,15,0.75)', 'rgba(8,6,15,0.2)', 'rgba(8,6,15,0.9)']}
          style={StyleSheet.absoluteFill}
        />
        <Animated.View style={[styles.scanLine, {transform: [{translateY}]}]}>
          <LinearGradient
            colors={[
              'rgba(216,255,62,0)',
              'rgba(216,255,62,0.9)',
              'rgba(216,255,62,0)',
            ]}
            style={{flex: 1}}
          />
        </Animated.View>
        <View style={styles.photoTag}>
          <Text style={styles.photoTagText}>ON-DEVICE SCAN</Text>
        </View>
      </View>

      <View style={styles.panel}>
        <Text style={styles.kicker}>CARD FORGE</Text>
        <Text style={styles.title}>
          RANKING{'\n'}YOUR SHOT
        </Text>
        {STEPS.map((label, index) => (
          <StepRow key={label} label={label} index={index} step={step} />
        ))}
        <View style={styles.track}>
          <Animated.View
            style={[
              styles.fill,
              {
                width: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: ['0%', '100%'],
                }),
              },
            ]}
          />
        </View>
        <Text style={styles.note}>
          No internet. No account. The photo never leaves this phone.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.ink,
  },
  photoWrap: {
    height: '38%',
    overflow: 'hidden',
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  scanLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: 4,
  },
  photoTag: {
    position: 'absolute',
    top: 54,
    alignSelf: 'center',
    borderWidth: 1,
    borderColor: 'rgba(216,255,62,0.6)',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: 'rgba(8,6,15,0.6)',
  },
  photoTagText: {
    fontFamily: fonts.bold,
    fontSize: 8,
    letterSpacing: 1.4,
    color: colors.lime,
  },
  panel: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 22,
  },
  kicker: {
    fontFamily: fonts.bold,
    fontSize: 9,
    letterSpacing: 2,
    color: colors.magenta,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 32,
    lineHeight: 35,
    color: colors.white,
    marginTop: 6,
    marginBottom: 16,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 11,
  },
  dot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  dotDone: {
    backgroundColor: colors.lime,
    borderColor: colors.lime,
  },
  dotActive: {
    borderColor: colors.lime,
    backgroundColor: 'rgba(216,255,62,0.12)',
  },
  dotText: {
    fontFamily: fonts.bold,
    fontSize: 9,
    color: colors.white,
  },
  dotTextDone: {
    color: '#131800',
  },
  stepText: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    letterSpacing: 1.1,
    color: colors.muted2,
  },
  stepDone: {
    color: colors.muted,
  },
  stepActive: {
    color: colors.lime,
  },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.08)',
    marginTop: 10,
    overflow: 'hidden',
  },
  fill: {
    height: 6,
    backgroundColor: colors.lime,
  },
  note: {
    fontFamily: fonts.regular,
    fontSize: 10,
    color: colors.muted2,
    marginTop: 14,
  },
});
