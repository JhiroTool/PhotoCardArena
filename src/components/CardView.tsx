import React, {useEffect, useState} from 'react';
import {Image, StyleSheet, Text, View} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import type {ArenaCard, CardArt} from '../types';
import {SAMPLE_ART} from '../assets';
import {RARITY_COLORS, TYPE_COLORS, colors, fonts} from '../theme/theme';
import {cardNumberLabel} from '../lib/card';
import {HoloSheen} from './HoloSheen';

export const CARD_BASE_W = 344;
export const CARD_BASE_H = 548;

export function artSourceOf(art: CardArt) {
  if (art.kind === 'file') {
    const path = art.path;
    return {uri: path.startsWith('file://') ? path : `file://${path}`};
  }
  if (art.kind === 'url') {
    return {uri: art.url};
  }
  return SAMPLE_ART[art.key] ?? SAMPLE_ART.food;
}

export function artSource(card: ArenaCard) {
  return artSourceOf(card.art);
}

type Props = {
  card: ArenaCard;
  width?: number;
  animateHolo?: boolean;
};

function TypeChip({label, color}: {label: string; color: string}): React.JSX.Element {
  return (
    <View style={[styles.chip, {backgroundColor: color}]}>
      <Text style={styles.chipText}>{label}</Text>
    </View>
  );
}

export function CardView({
  card,
  width = CARD_BASE_W,
  animateHolo = true,
}: Props): React.JSX.Element {
  const scale = width / CARD_BASE_W;
  const type = TYPE_COLORS[card.type];
  const rarity = RARITY_COLORS[card.rarity];
  const height = CARD_BASE_H * scale;
  const movesShown = card.moves.slice(0, 4);
  const [artFailed, setArtFailed] = useState(false);

  useEffect(() => {
    setArtFailed(false);
  }, [card.id, card.art.kind]);

  return (
    <View style={{width, height}}>
      <View
        style={[
          styles.inner,
          {
            left: (width - CARD_BASE_W) / 2,
            top: (height - CARD_BASE_H) / 2,
            transform: [{scale}],
          },
        ]}>
        {/* hard offset shadow */}
        <View style={[styles.drop, {backgroundColor: '#000'}]} />
        <View style={[styles.drop, styles.dropColor, {borderColor: type.main}]} />

        <LinearGradient
          colors={[type.deep, '#0B0817', '#05040B']}
          start={{x: 0.05, y: 0}}
          end={{x: 0.95, y: 1}}
          style={[styles.frame, {borderColor: card.holo ? rarity.main : type.main}]}>
          {/* corner wedges for depth */}
          <View
            style={[
              styles.wedge,
              {backgroundColor: type.main, opacity: 0.22, borderColor: type.main},
            ]}
          />
          <View style={[styles.innerLine, {borderColor: type.main}]} />

          <View style={styles.content}>
            <View style={styles.header}>
              <View style={{flex: 1}}>
                <Text numberOfLines={1} style={styles.name}>
                  {card.name}
                </Text>
                <Text numberOfLines={1} style={styles.title}>
                  {card.title}
                </Text>
              </View>
              <View style={styles.hpBox}>
                <Text style={styles.hpTag}>HP</Text>
                <Text style={[styles.hpValue, {color: colors.lime}]}>
                  {card.hp}
                </Text>
              </View>
            </View>

            <View style={[styles.art, {borderColor: type.main}]}>
              <Image
                source={artFailed ? SAMPLE_ART.food : artSource(card)}
                style={styles.artImage}
                resizeMode="cover"
                onError={() => setArtFailed(true)}
              />
              {card.holo ? (
                <HoloSheen strength={animateHolo ? 1 : 0.7} />
              ) : (
                <LinearGradient
                  colors={['rgba(255,255,255,0.14)', 'rgba(255,255,255,0)']}
                  start={{x: 0, y: 0}}
                  end={{x: 0.7, y: 1}}
                  style={StyleSheet.absoluteFill}
                  pointerEvents="none"
                />
              )}
              <LinearGradient
                colors={['rgba(5,4,11,0)', 'rgba(5,4,11,0.72)']}
                style={styles.artShade}
                pointerEvents="none"
              />
              <View style={styles.artBottom}>
                <TypeChip label={card.type.toUpperCase()} color={type.main} />
                <View style={styles.artBottomRight}>
                  <Text style={[styles.rarityText, {color: rarity.main}]}>
                    {rarity.label}
                  </Text>
                  {card.holo ? (
                    <View style={[styles.holoPill, {backgroundColor: rarity.main}]}>
                      <Text style={styles.holoPillText}>HOLO</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </View>

            <View style={styles.metaRow}>
              <View style={styles.metaBlock}>
                <Text style={styles.metaLabel}>POWER</Text>
                <Text style={[styles.metaValue, {color: colors.lime}]}>
                  {card.power}
                </Text>
              </View>
              <View style={styles.metaBlock}>
                <Text style={styles.metaLabel}>QUALITY</Text>
                <Text style={styles.metaValue}>
                  {Math.round(card.qualityOverall)}
                </Text>
              </View>
              <View style={styles.metaBlock}>
                <Text style={styles.metaLabel}>LIGHT</Text>
                <Text style={[styles.metaValue, {color: colors.cyan}]}>
                  {card.time.label.split(' ')[0].toUpperCase()}
                </Text>
              </View>
              <View style={[styles.tierBox, {borderColor: rarity.main}]}>
                <Text style={[styles.tierValue, {color: rarity.main}]}>
                  {card.tier}
                </Text>
              </View>
            </View>

            <View style={styles.statsRow}>
              {(
                [
                  ['ATK', card.stats.atk],
                  ['DEF', card.stats.def],
                  ['SPD', card.stats.spd],
                  ['LCK', card.stats.luck],
                ] as [string, number][]
              ).map(([label, value]) => (
                <View key={label} style={styles.statCell}>
                  <Text style={styles.statLabel}>{label}</Text>
                  <Text style={styles.statValue}>{value}</Text>
                  <View style={styles.statTrack}>
                    <View
                      style={[
                        styles.statFill,
                        {
                          width: `${Math.min(100, value)}%`,
                          backgroundColor: type.main,
                        },
                      ]}
                    />
                  </View>
                </View>
              ))}
            </View>

            <View style={styles.moves}>
              {movesShown.map(move => (
                <View key={move.name} style={styles.moveRow}>
                  <View
                    style={[
                      styles.moveKind,
                      {
                        backgroundColor:
                          move.kind === 'attack'
                            ? type.main
                            : move.kind === 'guard'
                              ? colors.cyan
                              : colors.magenta,
                      },
                    ]}
                  />
                  <Text numberOfLines={1} style={styles.moveName}>
                    {move.name}
                  </Text>
                  <View style={styles.costDots}>
                    {Array.from({length: move.cost}).map((_, i) => (
                      <View key={i} style={[styles.costDot, {backgroundColor: type.main}]} />
                    ))}
                  </View>
                  <Text style={styles.movePower}>{move.power}</Text>
                </View>
              ))}
              {movesShown.length < 4
                ? Array.from({length: 4 - movesShown.length}).map((_, i) => (
                    <View key={`pad-${i}`} style={[styles.moveRow, styles.movePad]}>
                      <Text style={styles.movePadText}>— OPEN SLOT —</Text>
                    </View>
                  ))
                : null}
            </View>

            <View style={styles.footer}>
              <Text numberOfLines={2} style={styles.flavour}>
                {card.flavour}
              </Text>
              <View style={styles.numberRow}>
                <Text style={styles.numberText}>
                  {card.typeSource === 'colour' ? 'COLOUR-TYPED' : 'DETECTED'} ·{' '}
                  {Math.round(card.typeConfidence * 100)}%
                </Text>
                <Text style={styles.numberText}>
                  № {cardNumberLabel(card.number)}
                </Text>
              </View>
            </View>
          </View>
        </LinearGradient>
      </View>
    </View>
  );
}

type MiniProps = {
  card: ArenaCard;
  width?: number;
  rank?: number;
  selected?: boolean;
  onPress?: () => void;
};

/** Compact card used in the tier board, leaderboard and pickers. */
export function MiniCard({
  card,
  width = 104,
  rank,
  selected,
}: MiniProps): React.JSX.Element {
  const type = TYPE_COLORS[card.type];
  const rarity = RARITY_COLORS[card.rarity];
  const height = width * 1.42;
  const [artFailed, setArtFailed] = useState(false);

  useEffect(() => {
    setArtFailed(false);
  }, [card.id, card.art.kind]);

  return (
    <View style={{width}}>
      <View
        style={[
          styles.mini,
          {
            height,
            borderColor: selected ? colors.lime : card.holo ? rarity.main : type.main,
            borderWidth: selected ? 3 : 2,
          },
        ]}>
        <Image
          source={artFailed ? SAMPLE_ART.food : artSource(card)}
          style={styles.miniArt}
          resizeMode="cover"
          onError={() => setArtFailed(true)}
        />
        <LinearGradient
          colors={['rgba(5,4,11,0.1)', 'rgba(5,4,11,0.92)']}
          style={StyleSheet.absoluteFill}
        />
        {card.holo ? <HoloSheen strength={0.8} /> : null}
        {rank !== undefined ? (
          <View style={[styles.miniRank, {backgroundColor: type.main}]}>
            <Text style={styles.miniRankText}>
              #{rank}
            </Text>
          </View>
        ) : null}
        <View style={styles.miniBottom}>
          <Text numberOfLines={1} style={styles.miniName}>
            {card.name}
          </Text>
          <View style={styles.miniMeta}>
            <Text style={[styles.miniPower, {color: colors.lime}]}>
              {card.power}
            </Text>
            <Text style={[styles.miniTier, {color: rarity.main}]}>
              {card.tier} · {card.type.toUpperCase()}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  inner: {
    position: 'absolute',
    width: CARD_BASE_W,
    height: CARD_BASE_H,
  },
  drop: {
    position: 'absolute',
    left: 4,
    right: -4,
    top: 6,
    bottom: -6,
    borderRadius: 18,
  },
  dropColor: {
    left: 8,
    right: -8,
    top: 10,
    bottom: -10,
    borderWidth: 2,
    opacity: 0.55,
  },
  frame: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 3,
    overflow: 'hidden',
  },
  wedge: {
    position: 'absolute',
    width: 240,
    height: 80,
    right: -90,
    top: -42,
    transform: [{rotate: '-24deg'}],
    borderBottomWidth: 1.5,
  },
  innerLine: {
    position: 'absolute',
    left: 7,
    right: 7,
    top: 7,
    bottom: 7,
    borderRadius: 10,
    borderWidth: 1,
    opacity: 0.35,
  },
  content: {
    flex: 1,
    paddingHorizontal: 15,
    paddingTop: 13,
    paddingBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 34,
    marginBottom: 6,
  },
  name: {
    fontFamily: fonts.display,
    fontSize: 13.5,
    color: colors.white,
    letterSpacing: 0.3,
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: {width: 0, height: 2},
    textShadowRadius: 0,
  },
  title: {
    fontFamily: fonts.semibold,
    fontSize: 8.5,
    color: colors.muted,
    marginTop: 1,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  hpBox: {
    flexDirection: 'row',
    alignItems: 'baseline',
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderWidth: 1.5,
    borderColor: 'rgba(216,255,62,0.5)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginLeft: 8,
  },
  hpTag: {
    fontFamily: fonts.bold,
    fontSize: 8,
    color: colors.lime,
    marginRight: 4,
    letterSpacing: 0.5,
  },
  hpValue: {
    fontFamily: fonts.display,
    fontSize: 15,
  },
  art: {
    height: 224,
    borderRadius: 9,
    borderWidth: 2,
    overflow: 'hidden',
    backgroundColor: '#000',
  },
  artImage: {
    width: '100%',
    height: '100%',
  },
  artShade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 70,
  },
  artBottom: {
    position: 'absolute',
    left: 8,
    right: 8,
    bottom: 7,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  artBottomRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  chip: {
    borderRadius: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    transform: [{skewX: '-10deg'}],
  },
  chipText: {
    fontFamily: fonts.display,
    fontSize: 9,
    color: '#0A0714',
    letterSpacing: 0.6,
  },
  rarityText: {
    fontFamily: fonts.bold,
    fontSize: 8.5,
    letterSpacing: 1,
  },
  holoPill: {
    marginLeft: 6,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  holoPillText: {
    fontFamily: fonts.display,
    fontSize: 7,
    color: '#1A0A04',
    letterSpacing: 0.8,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 34,
    marginTop: 6,
    gap: 6,
  },
  metaBlock: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 7,
    paddingHorizontal: 7,
    paddingVertical: 3,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  metaLabel: {
    fontFamily: fonts.bold,
    fontSize: 7,
    color: colors.muted,
    letterSpacing: 0.7,
  },
  metaValue: {
    fontFamily: fonts.display,
    fontSize: 11.5,
    color: colors.white,
  },
  tierBox: {
    marginLeft: 'auto',
    borderWidth: 1.5,
    borderRadius: 7,
    width: 26,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tierValue: {
    fontFamily: fonts.display,
    fontSize: 12,
  },
  statsRow: {
    flexDirection: 'row',
    marginTop: 6,
    gap: 5,
  },
  statCell: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderRadius: 7,
    paddingHorizontal: 6,
    paddingTop: 4,
    paddingBottom: 5,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
  },
  statLabel: {
    fontFamily: fonts.bold,
    fontSize: 7,
    color: colors.muted,
    letterSpacing: 0.8,
  },
  statValue: {
    fontFamily: fonts.display,
    fontSize: 13,
    color: colors.white,
    marginTop: 0,
  },
  statTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.12)',
    marginTop: 3,
    overflow: 'hidden',
  },
  statFill: {
    height: 4,
    borderRadius: 2,
  },
  moves: {
    marginTop: 7,
    flex: 1,
    justifyContent: 'flex-start',
    gap: 3,
  },
  moveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 21,
    backgroundColor: 'rgba(255,255,255,0.045)',
    borderRadius: 6,
    paddingHorizontal: 6,
  },
  moveKind: {
    width: 3,
    height: 13,
    borderRadius: 2,
    marginRight: 6,
  },
  moveName: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: 9.5,
    color: colors.white,
    letterSpacing: 0.2,
  },
  costDots: {
    flexDirection: 'row',
    gap: 2,
    marginRight: 7,
  },
  costDot: {
    width: 4.5,
    height: 4.5,
    borderRadius: 3,
    opacity: 0.85,
  },
  movePower: {
    fontFamily: fonts.display,
    fontSize: 10.5,
    color: colors.lime,
    minWidth: 22,
    textAlign: 'right',
  },
  movePad: {
    justifyContent: 'center',
    opacity: 0.4,
    backgroundColor: 'transparent',
  },
  movePadText: {
    fontFamily: fonts.bold,
    fontSize: 7.5,
    letterSpacing: 1.5,
    color: colors.muted2,
  },
  footer: {
    marginTop: 5,
  },
  flavour: {
    fontFamily: fonts.regular,
    fontSize: 8.2,
    lineHeight: 11,
    color: '#CFC7E8',
    fontStyle: 'italic',
  },
  numberRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
    paddingTop: 4,
  },
  numberText: {
    fontFamily: fonts.bold,
    fontSize: 7,
    color: colors.muted,
    letterSpacing: 0.8,
  },
  mini: {
    borderRadius: 11,
    overflow: 'hidden',
    backgroundColor: colors.ink2,
  },
  miniArt: {
    width: '100%',
    height: '100%',
  },
  miniRank: {
    position: 'absolute',
    top: 5,
    left: 5,
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  miniRankText: {
    fontFamily: fonts.display,
    fontSize: 9,
    color: '#0A0714',
  },
  miniBottom: {
    position: 'absolute',
    left: 6,
    right: 6,
    bottom: 6,
  },
  miniName: {
    fontFamily: fonts.display,
    fontSize: 8.5,
    color: colors.white,
    letterSpacing: 0.2,
  },
  miniMeta: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  miniPower: {
    fontFamily: fonts.display,
    fontSize: 11,
  },
  miniTier: {
    fontFamily: fonts.bold,
    fontSize: 6.5,
    letterSpacing: 0.4,
  },
});
