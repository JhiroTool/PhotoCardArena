import React from 'react';
import {Animated, Pressable, StyleSheet, Text, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {colors, fonts} from '../theme/theme';
import {USE_NATIVE} from './Anim';

type Variant = 'lime' | 'magenta' | 'ghost' | 'dark' | 'cyan';

type Props = {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  sublabel?: string;
  disabled?: boolean;
  full?: boolean;
  compact?: boolean;
};

const VARIANTS: Record<Variant, {face: string; edge: string; text: string}> = {
  lime: {face: colors.lime, edge: '#7F9A16', text: '#131800'},
  magenta: {face: colors.magenta, edge: '#8C0E45', text: '#FFF1F7'},
  cyan: {face: colors.cyan, edge: '#0E7C8C', text: '#04171A'},
  ghost: {face: 'transparent', edge: colors.line, text: colors.white},
  dark: {face: colors.panel2, edge: '#0B0816', text: colors.white},
};

export function ArcadeButton({
  label,
  onPress,
  variant = 'lime',
  sublabel,
  disabled,
  full,
  compact,
}: Props): React.JSX.Element {
  const tone = VARIANTS[variant];
  const isGhost = variant === 'ghost';
  const press = React.useRef(new Animated.Value(0)).current;

  const down = () => {
    Animated.spring(press, {
      toValue: 1,
      friction: 7,
      tension: 320,
      useNativeDriver: USE_NATIVE,
    }).start();
  };
  const up = () => {
    Animated.spring(press, {
      toValue: 0,
      friction: 5,
      tension: 220,
      useNativeDriver: USE_NATIVE,
    }).start();
  };

  const pressDepth = compact ? 2 : 3;
  const faceTransform = [
    {
      translateY: press.interpolate({
        inputRange: [0, 1],
        outputRange: [0, pressDepth],
      }),
    },
    {
      scale: press.interpolate({
        inputRange: [0, 1],
        outputRange: [1, 0.97],
      }),
    },
  ];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      onPressIn={down}
      onPressOut={up}
      style={[styles.wrap, full && styles.full, disabled && styles.disabled]}>
      <View
        style={[
          styles.edge,
          {backgroundColor: isGhost ? colors.ink : tone.edge},
          compact && styles.edgeCompact,
        ]}
      />
      <Animated.View
        style={[
          styles.face,
          {
            backgroundColor: tone.face,
            borderColor: isGhost ? colors.line : 'rgba(255,255,255,0.28)',
            transform: faceTransform,
          },
          compact && styles.faceCompact,
        ]}>
        {isGhost ? (
          <View style={styles.ghostWash} />
        ) : (
          <LinearGradient
            colors={['rgba(255,255,255,0.35)', 'rgba(255,255,255,0)']}
            start={{x: 0, y: 0}}
            end={{x: 0.4, y: 1}}
            style={StyleSheet.absoluteFill}
          />
        )}
        <View style={styles.labelRow}>
          <Text
            numberOfLines={1}
            style={[
              styles.label,
              {
                color: tone.text,
                fontSize: compact ? 12 : 15,
              },
            ]}>
            {label}
          </Text>
        </View>
        {sublabel ? (
          <Text
            style={[
              styles.sublabel,
              {color: isGhost ? colors.muted : tone.text},
            ]}>
            {sublabel}
          </Text>
        ) : null}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignSelf: 'flex-start',
    borderRadius: 12,
  },
  full: {
    alignSelf: 'stretch',
  },
  disabled: {
    opacity: 0.45,
  },
  edge: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 12,
    transform: [{translateY: 4}],
  },
  edgeCompact: {
    transform: [{translateY: 3}],
  },
  face: {
    borderRadius: 12,
    borderWidth: 1.5,
    paddingVertical: 13,
    paddingHorizontal: 18,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
  faceCompact: {
    paddingVertical: 9,
    paddingHorizontal: 14,
    minHeight: 38,
  },
  ghostWash: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  label: {
    fontFamily: fonts.bold,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  sublabel: {
    fontFamily: fonts.regular,
    fontSize: 10,
    marginTop: 2,
    letterSpacing: 0.4,
  },
});
