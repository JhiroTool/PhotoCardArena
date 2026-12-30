import React, {useEffect, useRef, useState} from 'react';
import {Animated, Easing, Platform, StyleSheet, Text, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {colors, fonts} from '../theme/theme';

const NATIVE = Platform.OS !== 'web';
const MIN_SHOW_MS = 1450;

/**
 * Animated opening screen. It plays a short intro, waits for the app to be
 * ready, then fades away while the app scales in underneath.
 */
export function SplashOverlay({
  ready,
  onExitStart,
  onFinish,
}: {
  ready: boolean;
  onExitStart?: () => void;
  onFinish: () => void;
}): React.JSX.Element {
  const [minDone, setMinDone] = useState(false);
  const exited = useRef(false);

  const cardIn = useRef(new Animated.Value(0)).current;
  const titleIn = useRef(new Animated.Value(0)).current;
  const accentIn = useRef(new Animated.Value(0)).current;
  const ruleIn = useRef(new Animated.Value(0)).current;
  const tagIn = useRef(new Animated.Value(0)).current;
  const out = useRef(new Animated.Value(0)).current;

  const halo = useRef(new Animated.Value(0)).current;
  const halo2 = useRef(new Animated.Value(0)).current;
  const sheen = useRef(new Animated.Value(0)).current;
  const drift = useRef(new Animated.Value(0)).current;
  const bar = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const intro = Animated.parallel([
      Animated.spring(cardIn, {
        toValue: 1,
        friction: 6,
        tension: 85,
        useNativeDriver: NATIVE,
      }),
      Animated.sequence([
        Animated.delay(230),
        Animated.timing(titleIn, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: NATIVE,
        }),
      ]),
      Animated.sequence([
        Animated.delay(360),
        Animated.timing(accentIn, {
          toValue: 1,
          duration: 460,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: NATIVE,
        }),
      ]),
      Animated.sequence([
        Animated.delay(500),
        Animated.timing(ruleIn, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: NATIVE,
        }),
      ]),
      Animated.sequence([
        Animated.delay(640),
        Animated.timing(tagIn, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: NATIVE,
        }),
      ]),
    ]);

    const makeLoop = (value: Animated.Value, duration: number, delay = 0) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(value, {
            toValue: 1,
            duration,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: NATIVE,
          }),
          Animated.timing(value, {
            toValue: 0,
            duration: 0,
            useNativeDriver: NATIVE,
          }),
        ]),
      );

    const loops = [
      makeLoop(halo, 1700),
      makeLoop(halo2, 1700, 850),
      makeLoop(drift, 5200),
      Animated.loop(
        Animated.sequence([
          Animated.delay(700),
          Animated.timing(sheen, {
            toValue: 1,
            duration: 1500,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: NATIVE,
          }),
          Animated.timing(sheen, {
            toValue: 0,
            duration: 0,
            useNativeDriver: NATIVE,
          }),
          Animated.delay(900),
        ]),
      ),
      Animated.loop(
        Animated.sequence([
          Animated.timing(bar, {
            toValue: 1,
            duration: 1150,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: NATIVE,
          }),
          Animated.timing(bar, {
            toValue: 0,
            duration: 0,
            useNativeDriver: NATIVE,
          }),
        ]),
      ),
    ];

    intro.start();
    loops.forEach(loop => loop.start());
    return () => {
      intro.stop();
      loops.forEach(loop => loop.stop());
    };
  }, [cardIn, titleIn, accentIn, ruleIn, tagIn, halo, halo2, sheen, drift, bar]);

  useEffect(() => {
    const timer = setTimeout(() => setMinDone(true), MIN_SHOW_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!ready || !minDone || exited.current) {
      return;
    }
    exited.current = true;
    onExitStart?.();
    Animated.timing(out, {
      toValue: 1,
      duration: 460,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: NATIVE,
    }).start(({finished}) => {
      if (finished) {
        onFinish();
      }
    });
  }, [ready, minDone, out, onExitStart, onFinish]);

  const cardScale = cardIn.interpolate({
    inputRange: [0, 1],
    outputRange: [0.55, 1],
  });
  const cardRotate = cardIn.interpolate({
    inputRange: [0, 1],
    outputRange: ['-26deg', '-7deg'],
  });
  const cardOpacity = cardIn.interpolate({
    inputRange: [0, 0.35],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  return (
    <Animated.View
      style={[
        styles.root,
        {
          opacity: out.interpolate({
            inputRange: [0, 1],
            outputRange: [1, 0],
          }),
          transform: [
            {
              scale: out.interpolate({
                inputRange: [0, 1],
                outputRange: [1, 1.07],
              }),
            },
          ],
        },
      ]}>
      <LinearGradient
        colors={['#180B30', '#08060F', '#06131A']}
        style={StyleSheet.absoluteFill}
      />

      <Animated.View
        style={[
          styles.blob,
          styles.blobA,
          {
            transform: [
              {
                translateX: drift.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, 36],
                }),
              },
              {
                translateY: drift.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, 26],
                }),
              },
              {
                scale: drift.interpolate({
                  inputRange: [0, 1],
                  outputRange: [1, 1.14],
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
                translateX: drift.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, -30],
                }),
              },
              {
                translateY: drift.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, -20],
                }),
              },
            ],
          },
        ]}
      />

      <View style={styles.center}>
        <Animated.View
          style={[
            styles.markWrap,
            {
              opacity: cardOpacity,
              transform: [{scale: cardScale}, {rotate: cardRotate}],
            },
          ]}>
          <Animated.View
            style={[
              styles.halo,
              {
                opacity: halo.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.55, 0],
                }),
                transform: [
                  {
                    scale: halo.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.8, 1.4],
                    }),
                  },
                ],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.halo,
              {
                opacity: halo2.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.5, 0],
                }),
                transform: [
                  {
                    scale: halo2.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.8, 1.4],
                    }),
                  },
                ],
              },
            ]}
          />

          <View style={styles.backCard} />
          <View style={styles.card}>
            <View style={styles.cardScreen}>
              <Text style={styles.cardA}>A</Text>
              <View style={styles.cardDot} />
              <Animated.View
                style={[
                  styles.sheen,
                  {
                    opacity: sheen.interpolate({
                      inputRange: [0, 0.15, 0.85, 1],
                      outputRange: [0, 0.9, 0.9, 0],
                    }),
                    transform: [
                      {
                        translateX: sheen.interpolate({
                          inputRange: [0, 1],
                          outputRange: [-90, 90],
                        }),
                      },
                      {rotate: '-18deg'},
                    ],
                  },
                ]}
              />
            </View>
            <View style={styles.cardBarPink} />
            <View style={styles.cardBarMuted} />
          </View>
        </Animated.View>

        <Animated.Text
          style={[
            styles.title,
            {
              opacity: titleIn,
              transform: [
                {
                  translateY: titleIn.interpolate({
                    inputRange: [0, 1],
                    outputRange: [12, 0],
                  }),
                },
              ],
            },
          ]}>
          PHOTOCARD
        </Animated.Text>
        <Animated.Text
          style={[
            styles.accent,
            {
              opacity: accentIn,
              transform: [
                {
                  translateY: accentIn.interpolate({
                    inputRange: [0, 1],
                    outputRange: [16, 0],
                  }),
                },
                {
                  scale: accentIn.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.9, 1],
                  }),
                },
              ],
            },
          ]}>
          ARENA
        </Animated.Text>
        <Animated.View
          style={[
            styles.rule,
            {
              opacity: ruleIn,
              transform: [
                {
                  scaleX: ruleIn.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, 1],
                  }),
                },
              ],
            },
          ]}
        />
        <Animated.Text
          style={[
            styles.tag,
            {
              opacity: tagIn,
              transform: [
                {
                  translateY: tagIn.interpolate({
                    inputRange: [0, 1],
                    outputRange: [8, 0],
                  }),
                },
              ],
            },
          ]}>
          SHOOT IT · RANK IT · BATTLE IT
        </Animated.Text>

        <View style={styles.loaderTrack}>
          <Animated.View
            style={[
              styles.loaderFill,
              {
                transform: [
                  {
                    translateX: bar.interpolate({
                      inputRange: [0, 1],
                      outputRange: [-110, 120],
                    }),
                  },
                ],
              },
            ]}
          />
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 9999,
    elevation: 9999,
    backgroundColor: colors.ink,
  },
  blob: {
    position: 'absolute',
    borderRadius: 999,
  },
  blobA: {
    width: 360,
    height: 360,
    left: -130,
    top: -120,
    backgroundColor: colors.magenta,
    opacity: 0.16,
  },
  blobB: {
    width: 340,
    height: 340,
    right: -140,
    bottom: -100,
    backgroundColor: colors.cyan,
    opacity: 0.12,
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 12,
  },
  markWrap: {
    width: 190,
    height: 196,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  halo: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 95,
    borderWidth: 2,
    borderColor: 'rgba(216,255,62,0.55)',
  },
  backCard: {
    position: 'absolute',
    width: 104,
    height: 142,
    borderRadius: 14,
    backgroundColor: colors.magenta,
    transform: [{translateX: -14}, {translateY: 6}, {rotate: '-20deg'}],
    opacity: 0.95,
  },
  card: {
    width: 104,
    height: 142,
    borderRadius: 14,
    backgroundColor: colors.white,
    padding: 9,
    shadowColor: '#000000',
    shadowOpacity: 0.45,
    shadowRadius: 12,
    shadowOffset: {width: 0, height: 8},
    elevation: 12,
  },
  cardScreen: {
    height: 84,
    borderRadius: 8,
    backgroundColor: '#0C0A1C',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  cardA: {
    fontFamily: fonts.display,
    fontSize: 54,
    lineHeight: 62,
    color: colors.lime,
    includeFontPadding: false,
    marginTop: 4,
  },
  cardDot: {
    position: 'absolute',
    top: 8,
    right: 9,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.magenta,
  },
  sheen: {
    position: 'absolute',
    top: -30,
    bottom: -30,
    width: 30,
    backgroundColor: 'rgba(246,242,255,0.28)',
  },
  cardBarPink: {
    width: 46,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.magenta,
    marginTop: 10,
  },
  cardBarMuted: {
    width: 28,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.muted,
    marginTop: 6,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 13,
    letterSpacing: 6.5,
    color: '#D9D2F0',
    includeFontPadding: false,
  },
  accent: {
    fontFamily: fonts.display,
    fontSize: 42,
    letterSpacing: 5,
    color: colors.lime,
    includeFontPadding: false,
    marginTop: 2,
  },
  rule: {
    width: 132,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.lime,
    marginTop: 12,
    marginBottom: 12,
  },
  tag: {
    fontFamily: fonts.bold,
    fontSize: 9,
    letterSpacing: 2.4,
    color: colors.muted,
    includeFontPadding: false,
  },
  loaderTrack: {
    width: 120,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.12)',
    overflow: 'hidden',
    marginTop: 36,
  },
  loaderFill: {
    width: 44,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.lime,
  },
});
