import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Alert,
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {ScreenFrame} from '../components/ScreenFrame';
import {ArcadeButton} from '../components/ArcadeButton';
import {Reveal, USE_NATIVE} from '../components/Anim';
import {CardView, MiniCard} from '../components/CardView';
import {colors, fonts, RARITY_COLORS, TIER_COLORS} from '../theme/theme';
import {useArena} from '../state/ArenaProvider';
import {useAuth} from '../state/AuthProvider';
import {markCardDeleted, type CloudSyncStatus} from '../lib/cloud';
import type {ArenaCard, Tier} from '../types';
import {rarityLabel} from '../lib/card';

type Props = {
  onCapture: () => void;
  onBattle: (card: ArenaCard) => void;
  syncStatus?: CloudSyncStatus | null;
  onSyncNow?: () => void;
};

const TIERS: Tier[] = ['S', 'A', 'B', 'C'];

export function BinderScreen({
  onCapture,
  onBattle,
  syncStatus,
  onSyncNow,
}: Props): React.JSX.Element {
  const {save, ranked, tiers, level, deleteCard} = useArena();
  const {user} = useAuth();
  const [mode, setMode] = useState<'book' | 'ranks'>('book');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<ArenaCard | null>(null);
  const pageAnim = useRef(new Animated.Value(1)).current;
  const dir = useRef<1 | -1>(1);
  const slotAnims = useRef(
    Array.from({length: 16}, () => new Animated.Value(1)),
  ).current;

  const bestTier = useMemo<Tier | null>(() => {
    for (const tier of TIERS) {
      if (tiers[tier].length > 0) {
        return tier;
      }
    }
    return null;
  }, [tiers]);

  const pageCount = Math.max(1, Math.ceil(save.cards.length / 16));
  const safePage = Math.min(page, pageCount - 1);

  // Keep the page in range when cards are deleted or the account changes.
  useEffect(() => {
    if (page > pageCount - 1) {
      setPage(pageCount - 1);
    }
  }, [page, pageCount]);

  // Slide and fade the page when the page or view changes.
  useEffect(() => {
    pageAnim.setValue(0);
    const anim = Animated.timing(pageAnim, {
      toValue: 1,
      duration: 300,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE,
    });
    const slots = Animated.stagger(
      26,
      slotAnims.map(v =>
        Animated.timing(v, {
          toValue: 1,
          duration: 260,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: USE_NATIVE,
        }),
      ),
    );
    slotAnims.forEach(v => v.setValue(0));
    anim.start();
    if (mode === 'book') {
      slots.start();
    }
    return () => {
      anim.stop();
      slots.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, mode, pageAnim]);

  const goPage = (delta: 1 | -1) => {
    dir.current = delta;
    setPage(Math.max(0, Math.min(pageCount - 1, safePage + delta)));
  };

  const confirmDelete = (card: ArenaCard) => {
    Alert.alert(
      'Delete this card?',
      `${card.name} and its photo will be removed from this phone.`,
      [
        {text: 'Keep', style: 'cancel'},
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            setSelected(null);
            deleteCard(card);
            if (user) {
              markCardDeleted(card.id, user.id).catch(() => {});
            }
          },
        },
      ],
    );
  };

  const pageStyle = {
    opacity: pageAnim,
    transform: [
      {
        translateX: pageAnim.interpolate({
          inputRange: [0, 1],
          outputRange: [dir.current * 22, 0],
        }),
      },
    ],
  };

  return (
    <ScreenFrame tone="binder">
      <View style={styles.header}>
        <View style={{flex: 1}}>
          <Text style={styles.kicker}>SESSION {save.battles} · {save.wins}W-{save.losses}L</Text>
          <Text style={styles.title}>THE BINDER</Text>
        </View>
        <View style={styles.headerRight}>
          <View style={styles.levelMini}>
            <Text style={styles.levelMiniValue}>LV {level.level}</Text>
            <Text style={styles.levelMiniLabel}>{save.xp} XP</Text>
          </View>
          {syncStatus ? (
            <Pressable
              onPress={onSyncNow}
              accessibilityRole="button"
              accessibilityLabel="Sync cards with the cloud"
              style={[
                styles.syncChip,
                syncStatus.state === 'ok' && styles.syncChipOk,
                syncStatus.state === 'error' && styles.syncChipError,
              ]}>
              <Text
                style={[
                  styles.syncText,
                  syncStatus.state === 'ok' && styles.syncTextOk,
                  syncStatus.state === 'error' && styles.syncTextError,
                ]}>
                {syncStatus.state === 'syncing'
                  ? 'SYNCING…'
                  : syncStatus.state === 'ok'
                    ? 'CLOUD SYNCED'
                    : syncStatus.state === 'error'
                      ? 'SYNC FAILED · RETRY'
                      : 'SYNC NOW'}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <View style={styles.statRow}>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{save.cards.length}</Text>
          <Text style={styles.statLabel}>CARDS</Text>
        </View>
        <View style={styles.stat}>
          <Text style={[styles.statValue, {color: bestTier ? TIER_COLORS[bestTier] : colors.muted}]}>
            {bestTier ?? '—'}
          </Text>
          <Text style={styles.statLabel}>BEST TIER</Text>
        </View>
        <View style={styles.stat}>
          <Text style={[styles.statValue, {color: colors.amber}]}>{save.streak}</Text>
          <Text style={styles.statLabel}>STREAK</Text>
        </View>
        <View style={styles.stat}>
          <Text style={[styles.statValue, {color: colors.magenta}]}>{save.bestStreak}</Text>
          <Text style={styles.statLabel}>BEST</Text>
        </View>
      </View>

      <View style={styles.segment}>
        {(
          [
            ['book', 'BOOK'],
            ['ranks', 'LEADERBOARD'],
          ] as const
        ).map(([key, label]) => (
          <Pressable
            key={key}
            onPress={() => {
              dir.current = 1;
              setMode(key);
            }}
            style={[styles.segmentBtn, mode === key && styles.segmentBtnActive]}>
            <Text style={[styles.segmentText, mode === key && styles.segmentTextActive]}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>

      {save.cards.length === 0 ? (
        <Reveal style={styles.emptyWrap}>
          <View style={styles.empty}>
            <Text style={styles.emptyEmblem}>∅</Text>
            <Text style={styles.emptyTitle}>No cards yet</Text>
            <Text style={styles.emptyBody}>
              Take one photo. The Arena scores it, types it, and puts it in a tier
              for you. Ranking is automatic.
            </Text>
            <ArcadeButton label="Take the first photo" onPress={onCapture} />
          </View>
        </Reveal>
      ) : mode === 'book' ? (
        <View style={styles.binder}>
          <View style={styles.binderCover}>
            <View style={{flex: 1}}>
              <Text style={styles.binderCoverTitle}>ELITE PREMIUM BINDER</Text>
              <Text style={styles.binderCoverSub}>ARENA TCG · 16-POCKET PAGE</Text>
            </View>
            <View style={styles.binderChip}>
              <Text style={styles.binderChipText}>{save.cards.length} CARDS</Text>
            </View>
          </View>
          <View style={styles.binderPage}>
            <Animated.View style={[styles.bookPage, pageStyle]}>
              {Array.from({length: 16}).map((_, i) => {
                const idx = safePage * 16 + i;
                const card = save.cards[idx];
                const slotAnim = slotAnims[i];
                return (
                  <Animated.View
                    key={i}
                    style={[
                      styles.slot,
                      {
                        opacity: slotAnim,
                        transform: [
                          {
                            scale: slotAnim.interpolate({
                              inputRange: [0, 1],
                              outputRange: [0.82, 1],
                            }),
                          },
                        ],
                      },
                    ]}>
                    {card ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${card.name}, power ${card.power}`}
                        onPress={() => setSelected(card)}>
                        <MiniCard card={card} width={60} />
                      </Pressable>
                    ) : (
                      <View style={styles.emptySlot} />
                    )}
                    <View style={styles.pocketGloss} pointerEvents="none" />
                  </Animated.View>
                );
              })}
            </Animated.View>
            <View style={styles.pageNav}>
              <Text style={styles.pageNum}>PAGE {safePage + 1} / {pageCount}</Text>
              <View style={styles.pageArrows}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Previous binder page"
                  onPress={() => goPage(-1)}
                  disabled={safePage === 0}>
                  <Text style={[styles.pageBtn, safePage === 0 && styles.pageBtnDisabled]}>◀ PREV</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Next binder page"
                  onPress={() => goPage(1)}
                  disabled={safePage >= pageCount - 1}>
                  <Text style={[styles.pageBtn, safePage >= pageCount - 1 && styles.pageBtnDisabled]}>NEXT ▶</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </View>
      ) : (
        <View style={styles.binder}>
          <View style={styles.binderCover}>
            <View style={{flex: 1}}>
              <Text style={styles.binderCoverTitle}>LEADERBOARD</Text>
              <Text style={styles.binderCoverSub}>SORTED BY POWER SCORE · LIVE</Text>
            </View>
            <View style={styles.binderChip}>
              <Text style={styles.binderChipText}>{save.cards.length} CARDS</Text>
            </View>
          </View>
          <View style={styles.binderPage}>
            <Animated.View style={[styles.rankWrap, pageStyle]}>
              <ScrollView
                contentContainerStyle={styles.rankScroll}
                showsVerticalScrollIndicator={false}>
                {ranked.map((card, index) => {
                  const rarity = RARITY_COLORS[card.rarity];
                  return (
                    <Reveal
                      key={card.id}
                      delay={Math.min(index, 8) * 45}
                      offset={18}
                      scaleFrom={0.97}
                      style={styles.rankReveal}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${card.name}, power ${card.power}`}
                        onPress={() => setSelected(card)}
                        style={[styles.rankRow, index === 0 && styles.rankRowTop]}>
                        <Text style={[styles.rankNum, index < 3 && {color: colors.lime}]}>
                          {(index + 1).toString().padStart(2, '0')}
                        </Text>
                        <MiniCard card={card} width={52} />
                        <View style={styles.rankMid}>
                          <Text numberOfLines={1} style={styles.rankName}>
                            {card.name}
                          </Text>
                          <Text style={styles.rankMeta}>
                            {card.tier} TIER · {card.type.toUpperCase()} · {rarityLabel[card.rarity].toUpperCase()}
                          </Text>
                          <View style={styles.rankTrack}>
                            <View
                              style={[
                                styles.rankFill,
                                {
                                  width: `${Math.min(100, card.power / 10)}%`,
                                  backgroundColor: rarity.main,
                                },
                              ]}
                            />
                          </View>
                        </View>
                        <Text style={styles.rankPower}>{card.power}</Text>
                      </Pressable>
                    </Reveal>
                  );
                })}
                <Text style={styles.autoNote}>SORTED BY POWER SCORE · LIVE</Text>
              </ScrollView>
            </Animated.View>
          </View>
        </View>
      )}

      <Modal
        visible={selected !== null}
        animationType="slide"
        transparent
        onRequestClose={() => setSelected(null)}>
        <View style={styles.sheetBackdrop}>
          <View style={styles.sheet}>
            <ScrollView showsVerticalScrollIndicator={false}>
              {selected ? (
                <>
                  <View style={styles.sheetHead}>
                    <Text style={styles.sheetTitle}>CARD DETAIL</Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Close card detail"
                      onPress={() => setSelected(null)}>
                      <Text style={styles.sheetClose}>CLOSE ✕</Text>
                    </Pressable>
                  </View>
                  <View style={styles.sheetCard}>
                    <CardView card={selected} width={296} animateHolo={false} />
                  </View>
                  <View style={styles.sheetMeta}>
                    <Text style={styles.sheetMetaText}>
                      Pulled {new Date(selected.createdAt).toLocaleDateString()} ·{' '}
                      {selected.time.label} · Photo {selected.width}×{selected.height}
                    </Text>
                  </View>
                  <View style={styles.sheetActions}>
                    <ArcadeButton
                      label="Battle with it"
                      onPress={() => {
                        const card = selected;
                        setSelected(null);
                        onBattle(card);
                      }}
                    />
                    <ArcadeButton
                      label="Delete"
                      variant="ghost"
                      onPress={() => confirmDelete(selected)}
                    />
                  </View>
                </>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  bookPage: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 5,
    padding: 6,
  },
  rankWrap: {
    flex: 1,
  },
  rankReveal: {
    marginBottom: 0,
  },
  slot: {
    width: 70,
    height: 96,
    borderRadius: 6,
    backgroundColor: '#151027',
    borderWidth: 1,
    borderColor: colors.line,
    padding: 3,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  pocketGloss: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 12,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  emptySlot: {
    width: 60,
    height: 85,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(167,158,199,0.3)',
    borderStyle: 'dashed',
    backgroundColor: 'rgba(255,255,255,0.02)',
  },
  pageNav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 'auto',
  },
  pageArrows: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  pageBtn: {
    fontFamily: fonts.bold,
    fontSize: 9,
    color: colors.lime,
    letterSpacing: 1,
  },
  pageBtnDisabled: {
    color: colors.muted2,
  },
  pageNum: {
    fontFamily: fonts.display,
    fontSize: 9,
    color: colors.muted,
  },
  binder: {
    flex: 1,
    marginHorizontal: 12,
    marginTop: 8,
    marginBottom: 8,
    backgroundColor: '#1A1230',
    borderRadius: 16,
    borderWidth: 2,
    borderColor: 'rgba(216,255,62,0.4)',
    padding: 8,
  },
  binderCover: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingTop: 2,
    paddingBottom: 6,
  },
  binderCoverTitle: {
    fontFamily: fonts.display,
    fontSize: 11,
    color: colors.lime,
    letterSpacing: 1,
  },
  binderCoverSub: {
    fontFamily: fonts.bold,
    fontSize: 7,
    letterSpacing: 1.2,
    color: colors.muted,
    marginTop: 2,
  },
  binderChip: {
    backgroundColor: 'rgba(216,255,62,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(216,255,62,0.4)',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  binderChipText: {
    fontFamily: fonts.bold,
    fontSize: 7,
    letterSpacing: 0.8,
    color: colors.lime,
  },
  binderPage: {
    flex: 1,
    backgroundColor: '#0C0918',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 18,
    paddingTop: 6,
  },
  kicker: {
    fontFamily: fonts.bold,
    fontSize: 8,
    letterSpacing: 1.5,
    color: colors.cyan,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 27,
    color: colors.white,
    marginTop: 2,
  },
  headerRight: {
    alignItems: 'flex-end',
    gap: 6,
  },
  syncChip: {
    backgroundColor: 'rgba(21,16,39,0.9)',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 9,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  syncChipOk: {
    borderColor: 'rgba(87,227,155,0.55)',
  },
  syncChipError: {
    borderColor: 'rgba(255,92,108,0.75)',
  },
  syncText: {
    fontFamily: fonts.bold,
    fontSize: 7,
    letterSpacing: 0.8,
    color: colors.muted,
  },
  syncTextOk: {
    color: colors.good,
  },
  syncTextError: {
    color: colors.bad,
  },
  levelMini: {
    alignItems: 'flex-end',
    backgroundColor: 'rgba(21,16,39,0.9)',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  levelMiniValue: {
    fontFamily: fonts.display,
    fontSize: 11,
    color: colors.lime,
  },
  levelMiniLabel: {
    fontFamily: fonts.bold,
    fontSize: 7.5,
    letterSpacing: 0.8,
    color: colors.muted,
  },
  statRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 18,
    marginTop: 12,
  },
  stat: {
    flex: 1,
    backgroundColor: 'rgba(21,16,39,0.9)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.line,
    paddingVertical: 7,
    alignItems: 'center',
  },
  statValue: {
    fontFamily: fonts.display,
    fontSize: 16,
    color: colors.white,
  },
  statLabel: {
    fontFamily: fonts.bold,
    fontSize: 6.5,
    letterSpacing: 0.9,
    color: colors.muted,
    marginTop: 1,
  },
  segment: {
    flexDirection: 'row',
    marginHorizontal: 18,
    marginTop: 14,
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderRadius: 10,
    padding: 3,
    borderWidth: 1,
    borderColor: colors.line,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 8,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: colors.lime,
  },
  segmentText: {
    fontFamily: fonts.bold,
    fontSize: 9,
    letterSpacing: 1.1,
    color: colors.muted,
  },
  segmentTextActive: {
    color: '#131800',
  },
  tierScroll: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 20,
  },
  tierRow: {
    flexDirection: 'row',
    marginBottom: 12,
    alignItems: 'center',
  },
  tierHead: {
    width: 46,
    alignItems: 'center',
  },
  tierLetter: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 34,
  },
  tierCount: {
    fontFamily: fonts.bold,
    fontSize: 8,
    color: '#3A2F5E',
    letterSpacing: 0.8,
  },
  tierBody: {
    flex: 1,
    minHeight: 138,
    justifyContent: 'center',
    borderLeftWidth: 1,
    borderLeftColor: 'rgba(255,255,255,0.1)',
    paddingLeft: 10,
  },
  tierCards: {
    flexDirection: 'row',
    gap: 9,
    paddingVertical: 4,
  },
  tierEmpty: {
    fontFamily: fonts.bold,
    fontSize: 8,
    letterSpacing: 1.2,
    color: '#3A2F5E',
  },
  autoNote: {
    fontFamily: fonts.bold,
    fontSize: 7.5,
    letterSpacing: 1.1,
    color: colors.muted2,
    textAlign: 'center',
    marginTop: 6,
  },
  rankScroll: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 16,
  },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(21,16,39,0.85)',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    padding: 8,
    marginBottom: 8,
  },
  rankRowTop: {
    borderColor: 'rgba(216,255,62,0.55)',
  },
  rankNum: {
    width: 22,
    fontFamily: fonts.display,
    fontSize: 13,
    color: colors.muted2,
    textAlign: 'center',
  },
  rankMid: {
    flex: 1,
  },
  rankName: {
    fontFamily: fonts.display,
    fontSize: 11,
    color: colors.white,
  },
  rankMeta: {
    fontFamily: fonts.bold,
    fontSize: 7,
    letterSpacing: 0.7,
    color: colors.muted,
    marginTop: 2,
  },
  rankTrack: {
    height: 5,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 3,
    overflow: 'hidden',
    marginTop: 5,
  },
  rankFill: {
    height: 5,
    borderRadius: 3,
  },
  rankPower: {
    fontFamily: fonts.display,
    fontSize: 14,
    color: colors.white,
    width: 44,
    textAlign: 'right',
  },
  emptyWrap: {
    flex: 1,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  emptyEmblem: {
    fontFamily: fonts.display,
    fontSize: 52,
    color: colors.panel3,
  },
  emptyTitle: {
    fontFamily: fonts.display,
    fontSize: 20,
    color: colors.white,
    marginTop: 6,
  },
  emptyBody: {
    fontFamily: fonts.regular,
    fontSize: 12,
    lineHeight: 18,
    color: colors.muted,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 16,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(4,3,10,0.85)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '94%',
    backgroundColor: '#0C0918',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 16,
  },
  sheetHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sheetTitle: {
    fontFamily: fonts.display,
    fontSize: 12,
    color: colors.lime,
    letterSpacing: 1,
  },
  sheetClose: {
    fontFamily: fonts.bold,
    fontSize: 9,
    color: colors.muted,
    letterSpacing: 1,
  },
  sheetCard: {
    alignItems: 'center',
    marginTop: 10,
  },
  sheetMeta: {
    alignItems: 'center',
    marginTop: 4,
  },
  sheetMetaText: {
    fontFamily: fonts.regular,
    fontSize: 9.5,
    color: colors.muted,
    textAlign: 'center',
  },
  sheetActions: {
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'center',
    marginTop: 12,
    marginBottom: 8,
  },
});
