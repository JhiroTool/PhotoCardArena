import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Alert,
  Animated,
  AppState,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {StatusBar} from 'react-native';
import {CaptureScreen} from './screens/CaptureScreen';
import {ScanScreen} from './screens/ScanScreen';
import {ResultScreen} from './screens/ResultScreen';
import {BinderScreen} from './screens/BinderScreen';
import {BattleScreen} from './screens/BattleScreen';
import {DailyPackModal} from './components/DailyPackModal';
import {USE_NATIVE} from './components/Anim';
import {colors, fonts} from './theme/theme';
import {useArena} from './state/ArenaProvider';
import {useAuth} from './state/AuthProvider';
import {LoginScreen} from './screens/LoginScreen';
import {
  ensureProfile,
  fetchDeletedCards,
  fetchUserCards,
  markCardDeleted,
  mergeProfileStats,
  syncCardToCloud,
  type CloudSyncStatus,
} from './lib/cloud';
import {analyzeImage, importToCollection, readExifTime} from './native/arena';
import {mergeStats, sameStats, statsOf} from './lib/stats';
import {APP_VERSION} from './lib/version';
import {buildCard} from './lib/card';
import {hashString} from './lib/naming';
import {todayKey, buildDailyPack} from './lib/samples';
import type {ArenaCard} from './types';

export type Tab = 'arena' | 'binder' | 'battle';

type Overlay =
  | {kind: 'scan'; path: string; step: number}
  | {kind: 'result'; card: ArenaCard; fresh: boolean}
  | null;

const delay = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
const RETRY_MS = 15000;

const TABS: {key: Tab; label: string; glyph: string}[] = [
  {key: 'arena', label: 'ARENA', glyph: '◉'},
  {key: 'binder', label: 'BINDER', glyph: '▤'},
  {key: 'battle', label: 'BATTLE', glyph: '⚔'},
];

function LoadingSplash(): React.JSX.Element {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 850,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: USE_NATIVE,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 850,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: USE_NATIVE,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <View style={styles.loading}>
      <StatusBar barStyle="light-content" backgroundColor={colors.ink} />
      <Animated.View
        style={{
          alignItems: 'center',
          opacity: pulse.interpolate({
            inputRange: [0, 1],
            outputRange: [0.55, 1],
          }),
          transform: [
            {
              scale: pulse.interpolate({
                inputRange: [0, 1],
                outputRange: [0.96, 1.04],
              }),
            },
          ],
        }}>
        <Text style={styles.loadingText}>PHOTOCARD ARENA</Text>
        <Text style={styles.loadingSub}>SHUFFLING YOUR BINDER…</Text>
      </Animated.View>
    </View>
  );
}

function TabItem({
  item,
  active,
  onPress,
}: {
  item: {key: Tab; label: string; glyph: string};
  active: boolean;
  onPress: () => void;
}): React.JSX.Element {
  const anim = useRef(new Animated.Value(active ? 1 : 0)).current;

  useEffect(() => {
    Animated.spring(anim, {
      toValue: active ? 1 : 0,
      friction: 7,
      tension: 150,
      useNativeDriver: USE_NATIVE,
    }).start();
  }, [active, anim]);

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{selected: active}}
      onPress={onPress}
      style={styles.tab}>
      <Animated.View
        style={[
          styles.tabActiveBg,
          {
            opacity: anim,
          },
        ]}
      />
      <Animated.View
        style={[
          styles.tabMark,
          {
            opacity: anim,
            transform: [
              {
                scaleX: anim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.3, 1],
                }),
              },
            ],
          },
        ]}
      />
      <Animated.View
        style={{
          alignItems: 'center',
          transform: [
            {
              translateY: anim.interpolate({
                inputRange: [0, 1],
                outputRange: [0, -2],
              }),
            },
            {
              scale: anim.interpolate({
                inputRange: [0, 1],
                outputRange: [1, 1.1],
              }),
            },
          ],
        }}>
        <Text style={[styles.tabGlyph, active && styles.tabGlyphActive]}>
          {item.glyph}
        </Text>
        <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
          {item.label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

export function AppShell({
  initialTab = 'arena',
  initialResult = null,
  initialPack = false,
}: {
  initialTab?: Tab;
  initialResult?: ArenaCard | null;
  initialPack?: boolean;
}): React.JSX.Element {
  const {
    save,
    ready,
    owner,
    addCards,
    claimGuestCards,
    applyStats,
    deleteCard,
    markPack,
    nextNumber,
    ranked,
    resetArena,
  } = useArena();
  const {user, signOut, deleteAccount} = useAuth();
  const [showLogin, setShowLogin] = useState(false);
  const [loginMode, setLoginMode] = useState<'signin' | 'signup'>('signin');
  const [tab, setTab] = useState<Tab>(initialTab);
  const [overlay, setOverlay] = useState<Overlay>(
    initialResult ? {kind: 'result', card: initialResult, fresh: true} : null,
  );
  const [presetBattle, setPresetBattle] = useState<ArenaCard | null>(
    initialResult ?? null,
  );
  const [packCards, setPackCards] = useState<ArenaCard[] | null>(
    initialPack ? buildDailyPack('demo-pack', 901) : null,
  );
  const [packOpen, setPackOpen] = useState(initialPack);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>({state: 'idle'});
  const screenAnim = useRef(new Animated.Value(1)).current;

  // Always read the newest values from async sync tasks.
  const userRef = useRef(user);
  userRef.current = user;
  const readyRef = useRef(ready);
  readyRef.current = ready;
  const ownerRef = useRef(owner);
  ownerRef.current = owner;
  const saveRef = useRef(save);
  saveRef.current = save;
  const syncRunning = useRef(false);
  const syncQueued = useRef(false);
  const claimedUser = useRef<string | null>(null);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const runSyncRef = useRef<() => Promise<void>>(async () => {});

  // Fade and lift each screen when the tab changes.
  useEffect(() => {
    screenAnim.setValue(0);
    const anim = Animated.timing(screenAnim, {
      toValue: 1,
      duration: 280,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE,
    });
    anim.start();
    return () => anim.stop();
  }, [tab, screenAnim]);

  const scheduleRetry = useCallback(() => {
    if (retryTimer.current) {
      clearTimeout(retryTimer.current);
    }
    retryTimer.current = setTimeout(() => {
      retryTimer.current = null;
      void runSyncRef.current();
    }, RETRY_MS);
  }, []);

  // Upload one new card right away. If it fails, the full sync retries it.
  const uploadCardNow = useCallback(
    async (card: ArenaCard) => {
      const currentUser = userRef.current;
      if (!currentUser) {
        return;
      }
      const r = await syncCardToCloud(card, currentUser.id);
      if (userRef.current?.id !== currentUser.id) {
        return;
      }
      if (!r.success) {
        setSyncStatus({
          state: 'error',
          error: r.error ?? 'Upload failed.',
          at: Date.now(),
        });
        scheduleRetry();
      } else {
        setSyncStatus({state: 'ok', at: Date.now()});
      }
    },
    [scheduleRetry],
  );

  const handleCaptured = useCallback(
    (path: string, takenAt: number, source: 'camera' | 'gallery' = 'camera') => {
      const id = `${takenAt.toString(36)}-${hashString(path).toString(36)}`;
      setOverlay({kind: 'scan', path, step: 0});
      let step = 0;
      const ticker = setInterval(() => {
        step = Math.min(3, step + 1);
        setOverlay(current =>
          current && current.kind === 'scan' ? {...current, step} : current,
        );
      }, 420);

      (async () => {
        try {
          let capturedAt = takenAt;
          if (source === 'gallery') {
            try {
              const exifAt = await readExifTime(path);
              if (exifAt) {
                capturedAt = exifAt;
              }
            } catch {
              // No EXIF date. Use the time the photo was picked.
            }
          }
          const storedPath = await importToCollection(path, id);
          const raw = await analyzeImage(storedPath);
          const card = buildCard({
            raw: {...raw, uri: storedPath, capturedAt},
            art: {kind: 'file', path: storedPath},
            number: nextNumber(),
            id,
          });
          clearInterval(ticker);
          setOverlay({kind: 'scan', path: storedPath, step: 4});
          await delay(420);
          addCards([card]);
          uploadCardNow(card).catch(() => {});
          setOverlay({kind: 'result', card, fresh: true});
        } catch (err) {
          clearInterval(ticker);
          setOverlay(null);
          Alert.alert(
            'Could not read that photo',
            err instanceof Error
              ? err.message
              : 'Pick another photo, or try the camera again.',
          );
        }
      })();
    },
    [addCards, nextNumber, uploadCardNow],
  );

  const openPack = () => {
    if (save.lastPackDate === todayKey()) {
      Alert.alert(
        'Pack already claimed',
        'A new daily pack lands tomorrow. Take a photo to keep the streak alive.',
      );
      return;
    }
    setPackCards(buildDailyPack(todayKey(), nextNumber()));
    setPackOpen(true);
  };

  const claimPack = () => {
    if (packCards) {
      addCards(packCards);
      packCards.forEach(c => {
        uploadCardNow(c).catch(() => {});
      });
    }
    markPack(todayKey());
    setPackOpen(false);
  };

  const goBattle = (card: ArenaCard) => {
    setPresetBattle(card);
    setOverlay(null);
    setTab('battle');
  };

  // Keep the battle preset valid when a card gets deleted.
  useEffect(() => {
    if (presetBattle && !ranked.some(card => card.id === presetBattle.id)) {
      setPresetBattle(null);
    }
  }, [ranked, presetBattle]);

  // Two-way sync: pull cloud cards into the binder, then upload every local
  // card that is missing from the cloud or still has no usable photo link.
  const runSync = useCallback(async (): Promise<void> => {
    const currentUser = userRef.current;
    if (
      !currentUser ||
      !readyRef.current ||
      ownerRef.current !== currentUser.id
    ) {
      return;
    }
    if (syncRunning.current) {
      syncQueued.current = true;
      return;
    }
    syncRunning.current = true;
    setSyncStatus(prev => ({state: 'syncing', at: prev.at}));

    let failures = 0;
    let firstError: string | undefined;
    try {
      await ensureProfile(currentUser.id, currentUser.email ?? '');

      // Merge account progress (XP, streak, battle record, pack date).
      const localStats = statsOf(saveRef.current);
      const statsRes = await mergeProfileStats(localStats);
      if (statsRes.error) {
        failures += 1;
        firstError = firstError ?? statsRes.error;
      } else if (statsRes.stats) {
        const nowLocal = statsOf(saveRef.current);
        const merged = mergeStats(nowLocal, statsRes.stats);
        if (!sameStats(merged, nowLocal)) {
          applyStats(merged);
        }
        if (!sameStats(merged, statsRes.stats)) {
          const again = await mergeProfileStats(merged);
          if (again.error) {
            failures += 1;
            firstError = firstError ?? again.error;
          }
        }
      }

      // Cards and delete markers from the guest binder (old app version or
      // offline use) belong to this account. Move them once.
      let guestCards: ArenaCard[] = [];
      let guestDeleted: {id: string; at: number}[] = [];
      if (claimedUser.current !== currentUser.id) {
        const claimed = claimGuestCards();
        guestCards = claimed.cards;
        guestDeleted = claimed.deleted;
        claimedUser.current = currentUser.id;
      }
      const seen = new Set<string>();
      const localCards = [...saveRef.current.cards, ...guestCards].filter(card => {
        if (seen.has(card.id)) {
          return false;
        }
        seen.add(card.id);
        return true;
      });

      const [fetched, deletedRes] = await Promise.all([
        fetchUserCards(currentUser.id),
        fetchDeletedCards(currentUser.id),
      ]);
      if (
        userRef.current?.id !== currentUser.id ||
        ownerRef.current !== currentUser.id
      ) {
        syncRunning.current = false;
        return;
      }
      if (fetched.error) {
        failures += 1;
        firstError = fetched.error;
      }
      if (deletedRes.error) {
        failures += 1;
        firstError = firstError ?? deletedRes.error;
      }

      const cloudDeleted = new Map<string, number>();
      deletedRes.deleted.forEach(item => cloudDeleted.set(item.cardId, item.at));

      // Send deletes made on this phone (also when it was offline) to the cloud.
      const deletedSeen = new Set<string>();
      const localDeleted = [
        ...(saveRef.current.deleted ?? []),
        ...guestDeleted,
      ].filter(item => {
        if (deletedSeen.has(item.id)) {
          return false;
        }
        deletedSeen.add(item.id);
        return true;
      });
      for (const item of localDeleted) {
        if (cloudDeleted.has(item.id)) {
          continue;
        }
        if (userRef.current?.id !== currentUser.id) {
          break;
        }
        const ok = await markCardDeleted(item.id, currentUser.id);
        if (ok) {
          cloudDeleted.set(item.id, item.at);
        } else {
          failures += 1;
          firstError = firstError ?? 'Could not sync a deleted card.';
        }
      }

      // Apply deletes made on other phones to this binder.
      for (const card of saveRef.current.cards) {
        if (cloudDeleted.has(card.id)) {
          deleteCard(card);
        }
      }

      const deadIds = new Set<string>(cloudDeleted.keys());
      localDeleted.forEach(item => deadIds.add(item.id));

      if (fetched.cards.length > 0) {
        addCards(fetched.cards.filter(card => !deadIds.has(card.id)));
      }

      const cloudById = new Map(fetched.cards.map(card => [card.id, card]));
      for (const card of localCards) {
        if (userRef.current?.id !== currentUser.id) {
          break;
        }
        if (deadIds.has(card.id)) {
          continue;
        }
        const cloud = cloudById.get(card.id);
        const needsUpload =
          !cloud ||
          cloud.art.kind === 'file' ||
          (cloud.art.kind === 'art' && card.art.kind !== 'art');
        if (!needsUpload) {
          continue;
        }
        const r = await syncCardToCloud(card, currentUser.id);
        if (!r.success) {
          failures += 1;
          firstError = firstError ?? r.error;
        }
      }
    } catch (err) {
      failures += 1;
      firstError = err instanceof Error ? err.message : 'Cloud sync failed.';
    }

    syncRunning.current = false;
    if (userRef.current?.id !== currentUser.id) {
      return;
    }
    if (failures === 0) {
      setSyncStatus({state: 'ok', at: Date.now()});
    } else {
      setSyncStatus({
        state: 'error',
        error: firstError ?? `${failures} item(s) did not sync.`,
        at: Date.now(),
      });
      scheduleRetry();
    }
    if (syncQueued.current) {
      syncQueued.current = false;
      void runSyncRef.current();
    }
  }, [addCards, claimGuestCards, applyStats, deleteCard, scheduleRetry]);

  runSyncRef.current = runSync;

  const triggerSync = useCallback(() => {
    void runSyncRef.current();
  }, []);

  // Sync when the account or binder is ready.
  useEffect(() => {
    if (!user) {
      claimedUser.current = null;
      syncRunning.current = false;
      syncQueued.current = false;
      if (retryTimer.current) {
        clearTimeout(retryTimer.current);
        retryTimer.current = null;
      }
      setSyncStatus({state: 'idle'});
      return;
    }
    if (!ready || owner !== user.id) {
      return;
    }
    void runSyncRef.current();
  }, [user, ready, owner]);

  // Sync when the app comes back to the front.
  useEffect(() => {
    if (!user) {
      return undefined;
    }
    try {
      if (typeof AppState?.addEventListener !== 'function') {
        return undefined;
      }
      const sub = AppState.addEventListener('change', state => {
        if (state === 'active') {
          void runSyncRef.current();
        }
      });
      return () => {
        if (sub && typeof sub.remove === 'function') {
          sub.remove();
        }
      };
    } catch {
      return undefined;
    }
  }, [user]);

  // Sync when the binder opens, so cards from other phones show up.
  useEffect(() => {
    if (tab === 'binder' && user) {
      void runSyncRef.current();
    }
  }, [tab, user]);

  useEffect(
    () => () => {
      if (retryTimer.current) {
        clearTimeout(retryTimer.current);
        retryTimer.current = null;
      }
    },
    [],
  );

  // Push new battle and pack progress to the cloud shortly after it changes.
  useEffect(() => {
    if (!user || !ready || owner !== user.id || !save.statsAt) {
      return undefined;
    }
    const userId = user.id;
    const timer = setTimeout(async () => {
      if (userRef.current?.id !== userId) {
        return;
      }
      const local = statsOf(saveRef.current);
      const res = await mergeProfileStats(local);
      if (userRef.current?.id !== userId || !res.stats) {
        return;
      }
      const nowLocal = statsOf(saveRef.current);
      const merged = mergeStats(nowLocal, res.stats);
      if (!sameStats(merged, nowLocal)) {
        applyStats(merged);
      }
    }, 1200);
    return () => clearTimeout(timer);
  }, [save.statsAt, user, ready, owner, applyStats]);

  const confirmDeleteAccount = () => {
    Alert.alert(
      'Delete account?',
      'All cards, photos and battle records will be removed from this phone and the cloud. This cannot be undone.',
      [
        {text: 'Keep', style: 'cancel'},
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const res = await deleteAccount();
            if (res.error) {
              Alert.alert('Could not delete the account', res.error);
              return;
            }
            resetArena();
            await signOut();
          },
        },
      ],
    );
  };

  if (!ready) {
    return <LoadingSplash />;
  }

  if (showLogin) {
    return (
      <>
        <StatusBar barStyle="light-content" backgroundColor={colors.ink} />
        <LoginScreen onDone={() => setShowLogin(false)} initialMode={loginMode} />
      </>
    );
  }

  if (overlay?.kind === 'scan') {
    return (
      <>
        <StatusBar barStyle="light-content" backgroundColor={colors.ink} />
        <ScanScreen photoPath={overlay.path} step={overlay.step} />
      </>
    );
  }

  if (overlay?.kind === 'result') {
    return (
      <>
        <StatusBar barStyle="light-content" backgroundColor={colors.ink} />
        <ResultScreen
          card={overlay.card}
          fresh={overlay.fresh}
          onBack={() => setOverlay(null)}
          onBattle={goBattle}
        />
      </>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor={colors.ink} />
      <View style={styles.topBar}>
        <Text style={styles.versionText}>v{APP_VERSION}</Text>
        {!user ? (
          <>
            <Pressable
              onPress={() => {
                setLoginMode('signin');
                setShowLogin(true);
              }}
              style={styles.accountBtn}>
              <Text style={styles.accountText}>SIGN IN</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setLoginMode('signup');
                setShowLogin(true);
              }}
              style={styles.accountBtn}>
              <Text style={styles.accountText}>SIGN UP</Text>
            </Pressable>
          </>
        ) : (
          <View style={styles.topActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Delete account and cloud data"
              onPress={confirmDeleteAccount}
              style={styles.accountBtn}>
              <Text style={styles.accountText}>DELETE ACCOUNT</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Sign out"
              onPress={() => signOut()}
              style={styles.accountBtn}>
              <Text style={styles.accountText}>SIGN OUT</Text>
            </Pressable>
          </View>
        )}
      </View>
      <Animated.View
        style={[
          styles.screen,
          {
            opacity: screenAnim,
            transform: [
              {
                translateY: screenAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [14, 0],
                }),
              },
            ],
          },
        ]}>
        {tab === 'arena' ? (
          <CaptureScreen
            onCaptured={handleCaptured}
            onOpenPack={openPack}
            onOpenBinder={() => setTab('binder')}
            onOpenCard={card => setOverlay({kind: 'result', card, fresh: false})}
          />
        ) : null}
        {tab === 'binder' ? (
          <BinderScreen
            onCapture={() => setTab('arena')}
            onBattle={goBattle}
            syncStatus={user ? syncStatus : null}
            onSyncNow={triggerSync}
          />
        ) : null}
        {tab === 'battle' ? (
          <BattleScreen presetCard={presetBattle} onCapture={() => setTab('arena')} />
        ) : null}
      </Animated.View>

      <View style={styles.tabBar}>
        {TABS.map(item => (
          <TabItem
            key={item.key}
            item={item}
            active={tab === item.key}
            onPress={() => setTab(item.key)}
          />
        ))}
      </View>

      <DailyPackModal
        cards={packCards ?? []}
        visible={packOpen}
        onClaim={claimPack}
        onClose={() => setPackOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.ink,
  },
  screen: {
    flex: 1,
  },
  loading: {
    flex: 1,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    fontFamily: fonts.display,
    fontSize: 24,
    color: colors.lime,
    letterSpacing: 2,
  },
  loadingSub: {
    fontFamily: fonts.bold,
    fontSize: 9,
    letterSpacing: 2,
    color: colors.muted,
    marginTop: 8,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#0B0816',
    borderTopWidth: 1,
    borderTopColor: 'rgba(216,255,62,0.22)',
    paddingBottom: 10,
    paddingTop: 8,
    paddingHorizontal: 10,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    borderRadius: 12,
  },
  tabActiveBg: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 12,
    backgroundColor: 'rgba(216,255,62,0.08)',
  },
  tabMark: {
    position: 'absolute',
    top: -9,
    height: 3,
    width: 34,
    borderRadius: 2,
    backgroundColor: colors.lime,
  },
  tabGlyph: {
    fontSize: 16,
    color: colors.muted2,
    lineHeight: 20,
  },
  tabGlyphActive: {
    color: colors.lime,
  },
  tabLabel: {
    fontFamily: fonts.bold,
    fontSize: 8,
    letterSpacing: 1.6,
    color: colors.muted2,
    marginTop: 2,
  },
  tabLabelActive: {
    color: colors.lime,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 2,
  },
  versionText: {
    fontFamily: fonts.bold,
    fontSize: 9,
    letterSpacing: 0.8,
    color: colors.muted2,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  accountBtn: {
    backgroundColor: 'rgba(21,16,39,0.9)',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  accountText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: colors.white,
    letterSpacing: 0.8,
  },
});
