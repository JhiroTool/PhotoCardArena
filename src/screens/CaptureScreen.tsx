import React, {useEffect, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {ScreenFrame} from '../components/ScreenFrame';
import {CameraStage} from '../components/CameraStage';
import {ArcadeButton} from '../components/ArcadeButton';
import {USE_NATIVE} from '../components/Anim';
import {MiniCard} from '../components/CardView';
import {colors, fonts} from '../theme/theme';
import {useArena} from '../state/ArenaProvider';
import {
  capturePhoto,
  hapticTick,
  isNativeRuntime,
  pickImage,
  requestCameraPermission,
  setCameraFacing,
  type CameraPermission,
} from '../native/arena';
import {todayKey} from '../lib/samples';
import type {ArenaCard} from '../types';

type Props = {
  onCaptured: (
    path: string,
    takenAt: number,
    source?: 'camera' | 'gallery',
  ) => void;
  onOpenPack: () => void;
  onOpenBinder: () => void;
  onOpenCard: (card: ArenaCard) => void;
};

export function CaptureScreen({
  onCaptured,
  onOpenPack,
  onOpenBinder,
  onOpenCard,
}: Props): React.JSX.Element {
  const {save, level, ranked} = useArena();
  const [permission, setPermission] = useState<CameraPermission>('granted');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [facing, setFacing] = useState<'back' | 'front'>('back');
  const pulse = useRef(new Animated.Value(0)).current;
  const float = useRef(new Animated.Value(0)).current;
  const xp = useRef(new Animated.Value(0)).current;
  const xpInit = useRef(false);

  useEffect(() => {
    let alive = true;
    if (!isNativeRuntime) {
      setPermission('granted');
      return undefined;
    }
    requestCameraPermission().then(result => {
      if (alive) {
        setPermission(result);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  // Shutter pulse ring.
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(pulse, {
        toValue: 1,
        duration: 1500,
        easing: Easing.out(Easing.quad),
        useNativeDriver: USE_NATIVE,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  // Gentle bob for the daily pack panel.
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(float, {
          toValue: 1,
          duration: 1300,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE,
        }),
        Animated.timing(float, {
          toValue: 0,
          duration: 1300,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [float]);

  // Animate the XP bar when progress changes.
  useEffect(() => {
    const target = Math.max(0, Math.min(1, level.progress));
    if (!xpInit.current) {
      xpInit.current = true;
      xp.setValue(target);
      return undefined;
    }
    const anim = Animated.timing(xp, {
      toValue: target,
      duration: 600,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    anim.start();
    return () => anim.stop();
  }, [level.progress, xp]);

  const packReady = save.lastPackDate !== todayKey();

  const shoot = async () => {
    if (busy) {
      return;
    }
    setError(null);
    setBusy(true);
    hapticTick();
    try {
      const shot = await capturePhoto();
      onCaptured(shot.path, shot.capturedAt);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'The camera did not take the photo. Try the gallery.',
      );
    } finally {
      setBusy(false);
    }
  };

  const openGallery = async () => {
    if (busy) {
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const path = await pickImage();
      if (path) {
        onCaptured(path, Date.now(), 'gallery');
      }
    } catch {
      setError('Could not open the photo picker.');
    } finally {
      setBusy(false);
    }
  };

  const retryPermission = async () => {
    const result = await requestCameraPermission();
    setPermission(result);
  };

  const bestCard = ranked[0] ?? null;
  const showCamera = permission === 'granted';

  return (
    <ScreenFrame>
      <View style={styles.header}>
        <View>
          <Text style={styles.wordmark}>PHOTOCARD</Text>
          <View style={styles.arenaRow}>
            <Text style={styles.arenaWord}>ARENA</Text>
            <Animated.View
              style={[
                styles.liveDot,
                {
                  opacity: pulse.interpolate({
                    inputRange: [0, 1],
                    outputRange: [1, 0.25],
                  }),
                },
              ]}
            />
            <Text style={styles.liveText}>OFFLINE</Text>
          </View>
        </View>
        <Pressable onPress={onOpenBinder} style={styles.levelPill}>
          <Text style={styles.levelLabel}>LVL {level.level}</Text>
          <Text numberOfLines={1} style={styles.levelTitle}>
            {level.title}
          </Text>
          <View style={styles.xpTrack}>
            <Animated.View
              style={[
                styles.xpFill,
                {
                  width: xp.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0%', '100%'],
                    extrapolate: 'clamp',
                  }),
                },
              ]}
            />
          </View>
          <View style={styles.streakRow}>
            <Text style={styles.streakText}>🔥 {save.streak} STREAK</Text>
            <Text style={styles.xpText}>{save.xp} XP</Text>
          </View>
        </Pressable>
      </View>

      <View style={styles.headlineRow}>
        <View style={{flex: 1}}>
          <Text style={styles.headline}>SHOOT IT.</Text>
          <Text style={[styles.headline, styles.headlineAccent]}>RANK IT.</Text>
          <Text style={styles.sub}>
            One photo becomes one card. Scored on this phone: sharpness, light,
            colour, framing, subject and time.
          </Text>
        </View>
      </View>

      <View style={styles.stageWrap}>
        {showCamera ? (
          <CameraStage active={true}>
            <View style={styles.promptChip}>
              <Text style={styles.promptText}>STEP 1 · TAKE A PHOTO</Text>
            </View>
            {busy ? (
              <View style={styles.busyOverlay}>
                <ActivityIndicator color={colors.lime} size="large" />
                <Text style={styles.busyText}>HOLD STILL…</Text>
              </View>
            ) : null}
            <View style={styles.shutterRow}>
              <Pressable
                accessibilityLabel="Pick a photo from the gallery"
                onPress={openGallery}
                style={styles.sideButton}>
                <Text style={styles.sideIcon}>▣</Text>
                <Text style={styles.sideLabel}>GALLERY</Text>
              </Pressable>

              <Pressable
                accessibilityLabel="Take a photo"
                onPress={shoot}
                disabled={busy}
                style={styles.shutterOuter}>
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.shutterPulse,
                    {
                      opacity: pulse.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0.7, 0],
                      }),
                      transform: [
                        {
                          scale: pulse.interpolate({
                            inputRange: [0, 1],
                            outputRange: [1, 1.32],
                          }),
                        },
                      ],
                    },
                  ]}
                />
                <LinearGradient
                  colors={[colors.lime, '#A9D400']}
                  style={styles.shutterInner}
                />
                <View style={styles.shutterCore} />
              </Pressable>

              <Pressable
                accessibilityLabel="Switch camera"
                onPress={() => {
                  const next = facing === 'back' ? 'front' : 'back';
                  setFacing(next);
                  setCameraFacing(next);
                }}
                style={styles.sideButton}>
                <Text style={styles.sideIcon}>⟳</Text>
                <Text style={styles.sideLabel}>FLIP</Text>
              </Pressable>
            </View>
          </CameraStage>
        ) : (
          <View style={styles.blocked}>
            <Text style={styles.blockedKicker}>
              {permission === 'blocked' ? 'CAMERA IS BLOCKED' : 'CAMERA IS OFF'}
            </Text>
            <Text style={styles.blockedTitle}>No camera? No problem.</Text>
            <Text style={styles.blockedBody}>
              PhotoCard Arena needs the camera only to take the photo for your
              card. Nothing is uploaded. You can still pick a photo you already
              have.
            </Text>
            <View style={styles.blockedButtons}>
              <ArcadeButton label="Pick from gallery" onPress={openGallery} />
              {permission === 'blocked' ? (
                <ArcadeButton
                  label="Open settings"
                  variant="ghost"
                  onPress={() => Linking.openSettings()}
                />
              ) : (
                <ArcadeButton
                  label="Allow camera"
                  variant="ghost"
                  onPress={retryPermission}
                />
              )}
            </View>
            <Text style={styles.privacy}>
              Permission: {permission}. Photos stay in this app's private folder
              until you export them.
            </Text>
          </View>
        )}
      </View>

      {error ? (
        <Pressable onPress={() => setError(null)}>
          <Text style={styles.error}>{error} · tap to dismiss</Text>
        </Pressable>
      ) : null}

      <View style={styles.bottomRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Daily pack"
          onPress={onOpenPack}
          style={[styles.packPanel, packReady && styles.packPanelReady]}>
          <Animated.View
            style={[
              styles.packCards,
              {
                transform: [
                  {
                    translateY: packReady
                      ? float.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0, -5],
                        })
                      : 0,
                  },
                ],
              },
            ]}>
            <View style={[styles.cardBack, styles.cardBackB]} />
            <View style={[styles.cardBack, styles.cardBackA]} />
          </Animated.View>
          <View style={{flex: 1}}>
            <View style={styles.packTitleRow}>
              <Text style={styles.packKicker}>
                {packReady ? 'DAILY PACK READY' : 'PACK CLAIMED'}
              </Text>
              {packReady ? (
                <Animated.View
                  style={[
                    styles.newBadge,
                    {
                      transform: [
                        {
                          scale: float.interpolate({
                            inputRange: [0, 1],
                            outputRange: [1, 1.12],
                          }),
                        },
                      ],
                    },
                  ]}>
                  <Text style={styles.newBadgeText}>NEW</Text>
                </Animated.View>
              ) : null}
            </View>
            <Text style={styles.packTitle}>
              {packReady ? 'Open 3 free cards' : 'Come back tomorrow'}
            </Text>
            <Text style={styles.packSub}>
              {packReady
                ? 'Sample pulls. No camera needed.'
                : 'A new pack lands every day.'}
            </Text>
          </View>
        </Pressable>

        {bestCard ? (
          <Pressable onPress={() => onOpenCard(bestCard)} style={styles.bestWrap}>
            <MiniCard card={bestCard} width={92} />
            <Text style={styles.bestLabel}>TOP PULL</Text>
          </Pressable>
        ) : (
          <View style={styles.emptyBest}>
            <Text style={styles.emptyBestText}>
              {Platform.OS === 'android' ? 'YOUR\nFIRST CARD\nSTARTS\nHERE' : 'FIRST\nCARD\nSTARTS\nHERE'}
            </Text>
          </View>
        )}
      </View>
      <View style={{height: 6}} />
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 16,
    paddingTop: 4,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  wordmark: {
    fontFamily: fonts.display,
    fontSize: 19,
    letterSpacing: 0.5,
    color: colors.white,
    lineHeight: 22,
  },
  arenaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 1,
  },
  arenaWord: {
    fontFamily: fonts.display,
    fontSize: 15,
    color: colors.lime,
    letterSpacing: 6,
  },
  liveDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.lime,
    marginLeft: 8,
    marginRight: 4,
  },
  liveText: {
    fontFamily: fonts.bold,
    fontSize: 7,
    color: colors.muted,
    letterSpacing: 1.2,
  },
  levelPill: {
    width: 156,
    backgroundColor: 'rgba(21,16,39,0.9)',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  levelLabel: {
    fontFamily: fonts.display,
    fontSize: 10,
    color: colors.lime,
  },
  levelTitle: {
    fontFamily: fonts.semibold,
    fontSize: 8,
    color: colors.muted,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginTop: 1,
  },
  xpTrack: {
    height: 4,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 2,
    marginTop: 5,
    overflow: 'hidden',
  },
  xpFill: {
    height: 4,
    backgroundColor: colors.lime,
    borderRadius: 2,
  },
  streakRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  streakText: {
    fontFamily: fonts.bold,
    fontSize: 7,
    letterSpacing: 0.6,
    color: colors.amber,
  },
  xpText: {
    fontFamily: fonts.bold,
    fontSize: 7,
    letterSpacing: 0.6,
    color: colors.muted,
  },
  headlineRow: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
    flexDirection: 'row',
  },
  headline: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 33,
    color: colors.white,
    letterSpacing: -0.5,
  },
  headlineAccent: {
    color: colors.lime,
  },
  sub: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    lineHeight: 16,
    color: colors.muted,
    marginTop: 6,
    maxWidth: 320,
  },
  stageWrap: {
    flex: 1,
    marginHorizontal: 16,
    minHeight: 280,
  },
  promptChip: {
    position: 'absolute',
    top: 20,
    alignSelf: 'center',
    backgroundColor: 'rgba(8,6,15,0.78)',
    borderWidth: 1,
    borderColor: 'rgba(216,255,62,0.5)',
    borderRadius: 20,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  promptText: {
    fontFamily: fonts.bold,
    fontSize: 8.5,
    letterSpacing: 1.3,
    color: colors.lime,
  },
  busyOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(8,6,15,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  busyText: {
    fontFamily: fonts.display,
    fontSize: 12,
    color: colors.white,
    letterSpacing: 2,
    marginTop: 10,
  },
  shutterRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 18,
  },
  sideButton: {
    width: 62,
    height: 50,
    borderRadius: 12,
    backgroundColor: 'rgba(8,6,15,0.6)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sideIcon: {
    fontSize: 17,
    color: colors.white,
  },
  sideLabel: {
    fontFamily: fonts.bold,
    fontSize: 7,
    letterSpacing: 1,
    color: colors.muted,
    marginTop: 3,
  },
  shutterOuter: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 3,
    borderColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(8,6,15,0.5)',
  },
  shutterPulse: {
    position: 'absolute',
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 2,
    borderColor: colors.lime,
  },
  shutterInner: {
    position: 'absolute',
    width: 64,
    height: 64,
    borderRadius: 32,
  },
  shutterCore: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(8,6,15,0.28)',
    borderWidth: 2,
    borderColor: 'rgba(8,6,15,0.5)',
  },
  blocked: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: 'rgba(21,16,39,0.94)',
    padding: 20,
    justifyContent: 'center',
  },
  blockedKicker: {
    fontFamily: fonts.bold,
    fontSize: 9,
    letterSpacing: 1.6,
    color: colors.amber,
  },
  blockedTitle: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.white,
    marginTop: 6,
    lineHeight: 27,
  },
  blockedBody: {
    fontFamily: fonts.regular,
    fontSize: 12,
    lineHeight: 18,
    color: colors.muted,
    marginTop: 8,
  },
  blockedButtons: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
    flexWrap: 'wrap',
  },
  privacy: {
    fontFamily: fonts.regular,
    fontSize: 9,
    color: colors.muted2,
    marginTop: 14,
    lineHeight: 13,
  },
  error: {
    fontFamily: fonts.semibold,
    fontSize: 10,
    color: colors.bad,
    paddingHorizontal: 18,
    paddingTop: 8,
  },
  bottomRow: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 10,
    alignItems: 'flex-end',
  },
  packPanel: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(21,16,39,0.92)',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.line,
    padding: 12,
    minHeight: 104,
  },
  packPanelReady: {
    borderColor: colors.lime,
  },
  packCards: {
    width: 44,
    height: 58,
  },
  cardBack: {
    position: 'absolute',
    width: 34,
    height: 48,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: colors.lime,
    backgroundColor: '#1B2B12',
  },
  cardBackA: {
    left: 8,
    top: 2,
    transform: [{rotate: '8deg'}],
  },
  cardBackB: {
    left: 0,
    top: 8,
    transform: [{rotate: '-8deg'}],
    borderColor: colors.magenta,
    backgroundColor: '#2B1020',
  },
  packTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  packKicker: {
    fontFamily: fonts.bold,
    fontSize: 8,
    letterSpacing: 1.2,
    color: colors.lime,
  },
  newBadge: {
    backgroundColor: colors.magenta,
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  newBadgeText: {
    fontFamily: fonts.display,
    fontSize: 6.5,
    color: colors.white,
    letterSpacing: 0.5,
  },
  packTitle: {
    fontFamily: fonts.display,
    fontSize: 13,
    color: colors.white,
    marginTop: 3,
  },
  packSub: {
    fontFamily: fonts.regular,
    fontSize: 9.5,
    color: colors.muted,
    marginTop: 2,
  },
  bestWrap: {
    alignItems: 'center',
  },
  bestLabel: {
    fontFamily: fonts.bold,
    fontSize: 7,
    letterSpacing: 1.2,
    color: colors.muted,
    marginTop: 5,
  },
  emptyBest: {
    width: 92,
    height: 120,
    borderRadius: 10,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBestText: {
    fontFamily: fonts.display,
    fontSize: 8,
    color: colors.muted2,
    textAlign: 'center',
    lineHeight: 12,
    letterSpacing: 1,
  },
});
