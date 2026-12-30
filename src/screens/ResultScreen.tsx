import React, {useEffect, useRef, useState} from 'react';
import {
  Animated,
  Easing,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {captureRef} from 'react-native-view-shot';
import {CardView} from '../components/CardView';
import {ArcadeButton} from '../components/ArcadeButton';
import {Reveal, USE_NATIVE} from '../components/Anim';
import {ScreenFrame} from '../components/ScreenFrame';
import {colors, fonts, RARITY_COLORS} from '../theme/theme';
import {qualityLabels, rarityLabel} from '../lib/card';
import {QUALITY_KEYS, type ArenaCard} from '../types';
import {
  requestLegacyStoragePermission,
  saveToGallery,
  shareFile,
} from '../native/arena';

type Props = {
  card: ArenaCard;
  fresh: boolean;
  onBack: () => void;
  onBattle: (card: ArenaCard) => void;
};

function Sparkles({tone}: {tone: string}): React.JSX.Element {
  const pulse = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: USE_NATIVE,
        }),
        Animated.timing(pulse, {
          toValue: 0.4,
          duration: 900,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: USE_NATIVE,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <Animated.View pointerEvents="none" style={[styles.glow, {opacity: pulse}]}>
      <LinearGradient
        colors={[tone, 'rgba(0,0,0,0)']}
        start={{x: 0.5, y: 0.5}}
        end={{x: 1, y: 1}}
        style={[styles.glowBlob, {left: -30, top: 10}]}
      />
      <LinearGradient
        colors={['rgba(0,0,0,0)', tone]}
        start={{x: 0, y: 0}}
        end={{x: 1, y: 1}}
        style={[styles.glowBlob, {right: -40, bottom: -10}]}
      />
    </Animated.View>
  );
}

function ScoreRow({
  label,
  value,
  delay,
}: {
  label: string;
  value: number;
  delay: number;
}): React.JSX.Element {
  const fill = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const anim = Animated.timing(fill, {
      toValue: Math.max(0, Math.min(100, value)),
      duration: 650,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    anim.start();
    return () => anim.stop();
  }, [value, delay, fill]);

  return (
    <View style={styles.scoreRow}>
      <Text style={styles.scoreLabel}>{label}</Text>
      <View style={styles.scoreTrack}>
        <Animated.View
          style={[
            styles.scoreFillWrap,
            {
              width: fill.interpolate({
                inputRange: [0, 100],
                outputRange: ['0%', '100%'],
                extrapolate: 'clamp',
              }),
            },
          ]}>
          <LinearGradient
            colors={[colors.cyan, colors.lime]}
            start={{x: 0, y: 0}}
            end={{x: 1, y: 0}}
            style={styles.scoreFill}
          />
        </Animated.View>
      </View>
      <Text style={styles.scoreValue}>{Math.round(value)}</Text>
    </View>
  );
}

export function ResultScreen({
  card,
  fresh,
  onBack,
  onBattle,
}: Props): React.JSX.Element {
  const cardRef = useRef<View>(null);
  const enter = useRef(new Animated.Value(0)).current;
  const burst = useRef(new Animated.Value(0)).current;
  const sweep = useRef(new Animated.Value(0)).current;
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<'save' | 'share' | null>(null);
  const rarity = RARITY_COLORS[card.rarity];

  useEffect(() => {
    enter.setValue(0);
    Animated.spring(enter, {
      toValue: 1,
      friction: 6,
      tension: 60,
      useNativeDriver: USE_NATIVE,
    }).start();
    if (fresh) {
      burst.setValue(0);
      Animated.timing(burst, {
        toValue: 1,
        duration: 720,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE,
      }).start();
    }
  }, [enter, burst, fresh, card.id]);

  useEffect(() => {
    sweep.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(sweep, {
          toValue: 1,
          duration: 1600,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: USE_NATIVE,
        }),
        Animated.delay(1400),
        Animated.timing(sweep, {
          toValue: 0,
          duration: 0,
          useNativeDriver: USE_NATIVE,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [sweep]);

  const cardAnim = {
    opacity: enter,
    transform: [
      {scale: enter.interpolate({inputRange: [0, 1], outputRange: [0.72, 1]})},
      {rotate: enter.interpolate({inputRange: [0, 1], outputRange: ['-9deg', '0deg']})},
      {translateY: enter.interpolate({inputRange: [0, 1], outputRange: [40, 0]})},
    ],
  };

  const burstAnim = {
    opacity: burst.interpolate({
      inputRange: [0, 0.4, 1],
      outputRange: [0.85, 0.45, 0],
    }),
    transform: [
      {
        scale: burst.interpolate({
          inputRange: [0, 1],
          outputRange: [0.7, 1.4],
        }),
      },
    ],
  };

  const sweepX = sweep.interpolate({
    inputRange: [0, 1],
    outputRange: [-200, 420],
  });

  const renderPng = async (): Promise<string> => {
    if (!cardRef.current) {
      throw new Error('Card is not ready yet.');
    }
    return captureRef(cardRef, {
      format: 'png',
      quality: 1,
      result: 'tmpfile',
      fileName: `photocard-${card.number}`,
    });
  };

  const handleSave = async () => {
    if (busy) {
      return;
    }
    setBusy('save');
    setNotice(null);
    try {
      const allowed = await requestLegacyStoragePermission();
      if (!allowed) {
        setNotice('Storage permission is off, so the card was not saved.');
        return;
      }
      const png = await renderPng();
      await saveToGallery(png, `photocard-${String(card.number).padStart(3, '0')}.png`);
      setNotice('Saved to Pictures/PhotoCardArena.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not save the PNG.');
    } finally {
      setBusy(null);
    }
  };

  const handleShare = async () => {
    if (busy) {
      return;
    }
    setBusy('share');
    setNotice(null);
    try {
      const png = await renderPng();
      await shareFile(png, 'image/png', `${card.name} · PhotoCard Arena`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not share the card.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <ScreenFrame>
      <Reveal offset={8}>
        <View style={styles.topBar}>
          <View style={{flex: 1}}>
            <Text style={styles.kicker}>
              {fresh ? '★ NEW CARD FORGED ★' : 'CARD VIEW'}
            </Text>
            <Text style={styles.heading}>
              {rarityLabel[card.rarity]} pull
            </Text>
          </View>
          <View style={[styles.rarityPill, {backgroundColor: rarity.deep, borderColor: rarity.main}]}>
            <Text style={[styles.rarityPillText, {color: rarity.main}]}>
              {card.holo ? '★ HOLO' : card.rarity.toUpperCase()}
            </Text>
          </View>
        </View>
      </Reveal>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}>
        <View style={styles.cardWrap}>
          <Sparkles tone={card.holo ? rarity.main : 'rgba(53,233,255,0.5)'} />
          {fresh ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.burstRing,
                {borderColor: rarity.main},
                burstAnim,
              ]}
            />
          ) : null}
          <Animated.View style={cardAnim}>
            <View ref={cardRef} collapsable={false} style={styles.captureBox}>
              <CardView card={card} width={318} animateHolo={false} />
            </View>
          </Animated.View>
          <View pointerEvents="none" style={styles.sheenClip}>
            <Animated.View
              style={[
                styles.sheenBand,
                {
                  opacity: card.holo ? 0.75 : 0.35,
                  transform: [{translateX: sweepX}, {rotate: '18deg'}],
                },
              ]}>
              <LinearGradient
                colors={[
                  'rgba(255,255,255,0)',
                  'rgba(255,255,255,0.38)',
                  'rgba(130,255,255,0.18)',
                  'rgba(255,255,255,0)',
                ]}
                start={{x: 0, y: 0}}
                end={{x: 1, y: 1}}
                style={{flex: 1}}
              />
            </Animated.View>
          </View>
        </View>

        <Reveal delay={140} offset={20} style={styles.panelStretch}>
          <View style={styles.scorePanel}>
            <Text style={styles.panelTitle}>WHY IT SCORED {Math.round(card.qualityOverall)} / 100</Text>
            {QUALITY_KEYS.map((key, index) => (
              <ScoreRow
                key={key}
                label={qualityLabels[key]}
                value={card.quality[key]}
                delay={180 + index * 90}
              />
            ))}

            <View style={styles.factsRow}>
              <View style={styles.fact}>
                <Text style={styles.factLabel}>SUBJECT</Text>
                <Text style={styles.factValue}>{card.type}</Text>
                <Text style={styles.factNote}>
                  {card.typeSource === 'detector'
                    ? `ML Kit · ${Math.round(card.typeConfidence * 100)}%`
                    : `Colour + light · ${Math.round(card.typeConfidence * 100)}%`}
                </Text>
              </View>
              <View style={styles.fact}>
                <Text style={styles.factLabel}>TIME OF DAY</Text>
                <Text style={styles.factValue}>{card.time.label}</Text>
                <Text style={styles.factNote}>{card.time.note}</Text>
              </View>
            </View>

            {card.labels.length > 0 ? (
              <View style={styles.tagRow}>
                {card.labels.slice(0, 5).map(label => (
                  <View key={label.text} style={styles.tag}>
                    <Text style={styles.tagText}>
                      {label.text} {Math.round(label.confidence * 100)}%
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        </Reveal>

        {notice ? <Text style={styles.notice}>{notice}</Text> : null}

        <Reveal delay={320} offset={16}>
          <View style={styles.actions}>
            <ArcadeButton
              label={busy === 'save' ? 'Saving…' : 'Save PNG'}
              variant="cyan"
              onPress={handleSave}
              disabled={busy !== null}
            />
            <ArcadeButton
              label={busy === 'share' ? 'Sharing…' : 'Share'}
              variant="magenta"
              onPress={handleShare}
              disabled={busy !== null}
            />
            <ArcadeButton
              label="Battle"
              onPress={() => onBattle(card)}
              disabled={busy !== null}
            />
          </View>
        </Reveal>
        <Reveal delay={400} offset={12}>
          <View style={styles.actionsSecond}>
            <ArcadeButton label="Back to Arena" variant="ghost" onPress={onBack} />
          </View>
        </Reveal>
      </ScrollView>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 6,
    paddingBottom: 6,
  },
  kicker: {
    fontFamily: fonts.bold,
    fontSize: 9,
    letterSpacing: 1.8,
    color: colors.lime,
  },
  heading: {
    fontFamily: fonts.display,
    fontSize: 21,
    color: colors.white,
    marginTop: 2,
  },
  rarityPill: {
    borderWidth: 1.5,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  rarityPillText: {
    fontFamily: fonts.display,
    fontSize: 9,
    letterSpacing: 0.8,
  },
  scroll: {
    paddingBottom: 30,
    alignItems: 'center',
  },
  cardWrap: {
    marginTop: 8,
    alignItems: 'center',
    padding: 14,
  },
  glow: {
    ...StyleSheet.absoluteFillObject,
  },
  glowBlob: {
    position: 'absolute',
    width: 200,
    height: 200,
    borderRadius: 100,
    opacity: 0.35,
  },
  burstRing: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 320,
    height: 320,
    marginLeft: -160,
    marginTop: -160,
    borderRadius: 160,
    borderWidth: 4,
  },
  captureBox: {
    padding: 10,
    backgroundColor: '#0A0813',
    borderRadius: 22,
  },
  sheenClip: {
    position: 'absolute',
    top: 14,
    left: 14,
    right: 14,
    bottom: 14,
    borderRadius: 22,
    overflow: 'hidden',
  },
  sheenBand: {
    position: 'absolute',
    top: -120,
    bottom: -120,
    width: 74,
    left: 0,
  },
  panelStretch: {
    alignSelf: 'stretch',
  },
  scorePanel: {
    alignSelf: 'stretch',
    marginHorizontal: 16,
    backgroundColor: 'rgba(21,16,39,0.94)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 14,
  },
  panelTitle: {
    fontFamily: fonts.display,
    fontSize: 11,
    color: colors.white,
    letterSpacing: 0.6,
    marginBottom: 10,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 7,
  },
  scoreLabel: {
    width: 74,
    fontFamily: fonts.bold,
    fontSize: 8,
    letterSpacing: 0.9,
    color: colors.muted,
  },
  scoreTrack: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
  },
  scoreFillWrap: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  scoreFill: {
    height: 8,
    borderRadius: 4,
  },
  scoreValue: {
    width: 30,
    textAlign: 'right',
    fontFamily: fonts.display,
    fontSize: 11,
    color: colors.lime,
  },
  factsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  fact: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderRadius: 9,
    padding: 9,
  },
  factLabel: {
    fontFamily: fonts.bold,
    fontSize: 7.5,
    letterSpacing: 1,
    color: colors.muted,
  },
  factValue: {
    fontFamily: fonts.display,
    fontSize: 13,
    color: colors.cyan,
    marginTop: 3,
  },
  factNote: {
    fontFamily: fonts.regular,
    fontSize: 9.5,
    lineHeight: 13,
    color: colors.muted,
    marginTop: 3,
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  tag: {
    backgroundColor: 'rgba(53,233,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(53,233,255,0.3)',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  tagText: {
    fontFamily: fonts.semibold,
    fontSize: 8.5,
    color: colors.cyan,
  },
  notice: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    color: colors.lime,
    marginTop: 10,
    paddingHorizontal: 20,
    textAlign: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
    paddingHorizontal: 16,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  actionsSecond: {
    marginTop: 10,
    alignItems: 'center',
  },
});
