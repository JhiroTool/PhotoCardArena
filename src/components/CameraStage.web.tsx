import React from 'react';
import {Image, StyleSheet, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {SAMPLE_ART} from '../assets';
import {colors} from '../theme/theme';

/**
 * Browser-only stand-in for the camera stage. The docs harness renders the real
 * screens, but react-native-web has no native camera view, so this shows a
 * still frame with the same frame, brackets and reticle.
 */
export function CameraStage({
  children,
}: {
  active: boolean;
  children?: React.ReactNode;
}): React.JSX.Element {
  return (
    <View style={styles.stage}>
      <View style={StyleSheet.absoluteFill}>
        <Image
          source={SAMPLE_ART.food}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
        />
        <LinearGradient
          colors={['rgba(8,6,15,0.55)', 'rgba(8,6,15,0.2)', 'rgba(8,6,15,0.75)']}
          style={StyleSheet.absoluteFill}
        />
      </View>

      <View style={styles.brackets} pointerEvents="none">
        <View style={[styles.corner, styles.tl]} />
        <View style={[styles.corner, styles.tr]} />
        <View style={[styles.corner, styles.bl]} />
        <View style={[styles.corner, styles.br]} />
        <View style={styles.reticleH} />
        <View style={styles.reticleV} />
      </View>
      <View style={styles.overlay} pointerEvents="box-none">
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    flex: 1,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: '#05040B',
    borderWidth: 2,
    borderColor: 'rgba(216,255,62,0.35)',
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
  },
  brackets: {
    ...StyleSheet.absoluteFillObject,
  },
  corner: {
    position: 'absolute',
    width: 34,
    height: 34,
    borderColor: colors.lime,
  },
  tl: {
    top: 12,
    left: 12,
    borderTopWidth: 3,
    borderLeftWidth: 3,
    borderTopLeftRadius: 8,
  },
  tr: {
    top: 12,
    right: 12,
    borderTopWidth: 3,
    borderRightWidth: 3,
    borderTopRightRadius: 8,
  },
  bl: {
    bottom: 12,
    left: 12,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
    borderBottomLeftRadius: 8,
  },
  br: {
    bottom: 12,
    right: 12,
    borderBottomWidth: 3,
    borderRightWidth: 3,
    borderBottomRightRadius: 8,
  },
  reticleH: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    marginLeft: -14,
    width: 28,
    height: 2,
    backgroundColor: 'rgba(216,255,62,0.6)',
  },
  reticleV: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    marginTop: -14,
    height: 28,
    width: 2,
    backgroundColor: 'rgba(216,255,62,0.6)',
  },
});
