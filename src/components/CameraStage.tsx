import React from 'react';
import {
  Image,
  Platform,
  StyleSheet,
  Text,
  View,
  requireNativeComponent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {SAMPLE_ART} from '../assets';
import {colors, fonts} from '../theme/theme';
import {isNativeRuntime} from '../native/arena';

type NativeProps = {active?: boolean; style?: StyleProp<ViewStyle>};

const NativeCameraView = requireNativeComponent<NativeProps>('ArenaCameraView');

export function CameraStage({
  active,
  children,
}: {
  active: boolean;
  children?: React.ReactNode;
}): React.JSX.Element {
  const useNative = Platform.OS === 'android' && isNativeRuntime;
  return (
    <View style={styles.stage}>
      {useNative ? (
        <NativeCameraView active={active} style={StyleSheet.absoluteFill} />
      ) : (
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
          <Text style={styles.previewNote}>
            {Platform.OS === 'android'
              ? 'CAMERA PREVIEW'
              : 'PREVIEW ONLY · OPEN ON ANDROID FOR LIVE CAMERA'}
          </Text>
        </View>
      )}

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
  previewNote: {
    position: 'absolute',
    top: 16,
    alignSelf: 'center',
    fontFamily: fonts.bold,
    fontSize: 9,
    letterSpacing: 1.4,
    color: 'rgba(246,242,255,0.75)',
  },
});
