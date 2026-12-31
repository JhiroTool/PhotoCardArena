import React, {useEffect, useRef, useState} from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {colors, fonts} from '../theme/theme';
import {CardView} from './CardView';
import {ArcadeButton} from './ArcadeButton';
import {USE_NATIVE} from './Anim';
import type {ArenaCard} from '../types';

export function DailyPackModal({
  cards,
  visible,
  onClaim,
  onClose,
}: {
  cards: ArenaCard[];
  visible: boolean;
  onClaim: () => void;
  onClose: () => void;
}): React.JSX.Element {
  const [stage, setStage] = useState<'closed' | 'open'>('closed');
  const reveal = useRef(new Animated.Value(0)).current;
  const float = useRef(new Animated.Value(0)).current;
  const shine = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;
  const burst = useRef(new Animated.Value(0)).current;
  const glowLoopRef = useRef<Animated.CompositeAnimation | null>(null);
  const cardAnims = useRef([
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0),
  ]).current;

  useEffect(() => {
    if (visible) {
      setStage('closed');
      reveal.setValue(0);
      burst.setValue(0);
      cardAnims.forEach(v => v.setValue(0));
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(float, {
            toValue: 1,
            duration: 1400,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: USE_NATIVE,
          }),
          Animated.timing(float, {
            toValue: 0,
            duration: 1400,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: USE_NATIVE,
          }),
        ]),
      );
      const shineLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(shine, {
            toValue: 1,
            duration: 1700,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: USE_NATIVE,
          }),
          Animated.delay(700),
          Animated.timing(shine, {
            toValue: 0,
            duration: 0,
            useNativeDriver: USE_NATIVE,
          }),
        ]),
      );
      loop.start();
      shineLoop.start();
      return () => {
        loop.stop();
        shineLoop.stop();
        glowLoopRef.current?.stop();
        glowLoopRef.current = null;
      };
    }
    return undefined;
  }, [visible, reveal, float, shine, burst, cardAnims]);

  const open = () => {
    setStage('open');
    reveal.setValue(0);
    burst.setValue(0);
    cardAnims.forEach(v => v.setValue(0));
    Animated.timing(reveal, {
      toValue: 1,
      duration: 360,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE,
    }).start();
    Animated.timing(burst, {
      toValue: 1,
      duration: 700,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE,
    }).start();
    Animated.stagger(
      160,
      cardAnims.map(v =>
        Animated.spring(v, {
          toValue: 1,
          friction: 6,
          tension: 90,
          useNativeDriver: USE_NATIVE,
        }),
      ),
    ).start();
    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, {
          toValue: 1,
          duration: 1000,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: USE_NATIVE,
        }),
        Animated.timing(glow, {
          toValue: 0,
          duration: 1000,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: USE_NATIVE,
        }),
      ]),
    );
    glowLoopRef.current?.stop();
    glowLoopRef.current = glowLoop;
    glowLoop.start();
  };

  const current = cards[stage === 'open' ? cards.length - 1 : 0] ?? cards[0];
  const shineX = shine.interpolate({
    inputRange: [0, 1],
    outputRange: [-120, 260],
  });

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <LinearGradient
          colors={['#1B1233', '#0A0714', '#131A0A']}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.topRow}>
          <Text style={styles.kicker}>DAILY PACK · 3 CARDS</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close daily pack"
            onPress={onClose}
            hitSlop={12}>
            <Text style={styles.close}>✕</Text>
          </Pressable>
        </View>

        {stage === 'closed' ? (
          <View style={styles.center}>
            <Animated.View
              style={{
                transform: [
                  {translateY: float.interpolate({inputRange: [0, 1], outputRange: [0, -12]})},
                  {rotate: float.interpolate({inputRange: [0, 1], outputRange: ['-5deg', '-3deg']})},
                ],
              }}>
              <View style={styles.foilStack}>
                <View style={[styles.foilCard, styles.foilBack]} />
                <LinearGradient
                  colors={['#D8FF3E', '#35E9FF', '#FF2E88']}
                  start={{x: 0, y: 0}}
                  end={{x: 1, y: 1}}
                  style={styles.foilCard}>
                  <View style={styles.foilInner}>
                    <Text style={styles.foilMark}>PCA</Text>
                    <Text style={styles.foilLabel}>ARENA PACK</Text>
                    <View style={styles.foilLine} />
                    <Text style={styles.foilSub}>3 SAMPLE CARDS · TODAY ONLY</Text>
                  </View>
                  <View pointerEvents="none" style={styles.foilShineClip}>
                    <Animated.View
                      style={[
                        styles.foilShineBand,
                        {transform: [{translateX: shineX}, {rotate: '18deg'}]},
                      ]}>
                      <LinearGradient
                        colors={[
                          'rgba(255,255,255,0)',
                          'rgba(255,255,255,0.55)',
                          'rgba(255,255,255,0)',
                        ]}
                        start={{x: 0, y: 0}}
                        end={{x: 1, y: 1}}
                        style={{flex: 1}}
                      />
                    </Animated.View>
                  </View>
                </LinearGradient>
              </View>
            </Animated.View>
            <Text style={styles.title}>A FRESH PACK</Text>
            <Text style={styles.body}>
              Three sample cards to get the binder going. New art and stats every
              day. No camera needed.
            </Text>
            <ArcadeButton label="Tear it open" onPress={open} full />
          </View>
        ) : (
          <Animated.View style={[styles.openWrap, {opacity: reveal}]}>
            <View style={styles.cardRow}>
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.burst,
                  {
                    opacity: burst.interpolate({
                      inputRange: [0, 0.4, 1],
                      outputRange: [0.8, 0.4, 0],
                    }),
                    transform: [
                      {
                        scale: burst.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0.5, 1.5],
                        }),
                      },
                    ],
                  },
                ]}
              />
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.halo,
                  {
                    opacity: glow.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.25, 0.5],
                    }),
                    transform: [
                      {
                        scale: glow.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0.95, 1.12],
                        }),
                      },
                    ],
                  },
                ]}
              />
              {cards.slice(0, 3).map((card, index) => {
                const anim = cardAnims[index] ?? reveal;
                return (
                  <Animated.View
                    key={card.id}
                    style={{
                      opacity: anim,
                      transform: [
                        {
                          translateY: anim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [110 + index * 26, 0],
                          }),
                        },
                        {
                          scale: anim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0.35, 1],
                          }),
                        },
                        {
                          rotate: anim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [
                              `${(index - 1) * 18 - 10}deg`,
                              `${(index - 1) * 5}deg`,
                            ],
                          }),
                        },
                      ],
                    }}>
                    <Pressable>
                      <CardView card={card} width={104} animateHolo={false} />
                    </Pressable>
                  </Animated.View>
                );
              })}
            </View>
            <Text style={styles.openTitle}>
              {current ? `${current.name} leads the pack` : 'NICE PULL'}
            </Text>
            <Text style={styles.body}>
              The three cards are added to your binder and ranked the moment you
              claim them.
            </Text>
            <ArcadeButton label="Add to binder" onPress={onClaim} full />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Hold the pack for later"
              onPress={onClose}
              style={styles.laterBtn}>
              <Text style={styles.laterText}>Hold them for later</Text>
            </Pressable>
          </Animated.View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 54,
    paddingBottom: 28,
    overflow: 'hidden',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  kicker: {
    fontFamily: fonts.bold,
    fontSize: 9,
    letterSpacing: 1.8,
    color: colors.lime,
  },
  close: {
    fontFamily: fonts.bold,
    fontSize: 16,
    color: colors.muted,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  foilStack: {
    width: 200,
    height: 280,
    marginBottom: 26,
  },
  foilCard: {
    position: 'absolute',
    width: 196,
    height: 272,
    borderRadius: 14,
    padding: 5,
    borderWidth: 2,
    borderColor: 'rgba(8,6,15,0.6)',
    overflow: 'hidden',
  },
  foilBack: {
    backgroundColor: '#0C0918',
    left: 10,
    top: 10,
    transform: [{rotate: '6deg'}],
  },
  foilInner: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: 'rgba(8,6,15,0.75)',
    backgroundColor: 'rgba(8,6,15,0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 14,
  },
  foilMark: {
    fontFamily: fonts.display,
    fontSize: 44,
    color: colors.white,
    letterSpacing: 2,
  },
  foilLabel: {
    fontFamily: fonts.display,
    fontSize: 12,
    color: colors.lime,
    letterSpacing: 4,
    marginTop: 2,
  },
  foilLine: {
    height: 2,
    width: 90,
    backgroundColor: colors.magenta,
    marginVertical: 14,
  },
  foilSub: {
    fontFamily: fonts.bold,
    fontSize: 8,
    letterSpacing: 1.2,
    color: colors.muted,
    textAlign: 'center',
  },
  foilShineClip: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 12,
    overflow: 'hidden',
  },
  foilShineBand: {
    position: 'absolute',
    top: -120,
    bottom: -120,
    width: 56,
    left: 0,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 25,
    color: colors.white,
    textAlign: 'center',
  },
  body: {
    fontFamily: fonts.regular,
    fontSize: 12,
    lineHeight: 18,
    color: colors.muted,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 18,
    maxWidth: 320,
  },
  openWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardRow: {
    flexDirection: 'row',
    gap: 4,
    alignItems: 'flex-end',
    marginBottom: 18,
  },
  burst: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 260,
    height: 260,
    marginLeft: -130,
    marginTop: -130,
    borderRadius: 130,
    borderWidth: 4,
    borderColor: colors.lime,
  },
  halo: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 230,
    height: 230,
    marginLeft: -115,
    marginTop: -115,
    borderRadius: 115,
    backgroundColor: 'rgba(216,255,62,0.22)',
  },
  openTitle: {
    fontFamily: fonts.display,
    fontSize: 18,
    color: colors.lime,
    textAlign: 'center',
  },
  laterBtn: {
    marginTop: 12,
  },
  laterText: {
    fontFamily: fonts.semibold,
    fontSize: 10,
    color: colors.muted,
    letterSpacing: 0.6,
  },
});
