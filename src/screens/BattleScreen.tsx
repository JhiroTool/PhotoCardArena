import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Animated,
  Easing,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import {ScreenFrame} from '../components/ScreenFrame';
import {ArcadeButton} from '../components/ArcadeButton';
import {artSource, artSourceOf, MiniCard} from '../components/CardView';
import {USE_NATIVE} from '../components/Anim';
import {colors, fonts, TYPE_COLORS} from '../theme/theme';
import {useArena} from '../state/ArenaProvider';
import type {ArenaCard, BattleResult} from '../types';
import {
  cardToCombatant,
  finishBattle,
  generateRival,
  MAX_ROUNDS,
  playRound,
  type RivalCard,
} from '../lib/battle';
import {rarityLabel} from '../lib/card';
import {xpForBattle} from '../lib/scoring';
import {hapticTick} from '../native/arena';
import {useAuth} from '../state/AuthProvider';
import {
  cancelRoom,
  cleanupOldRooms,
  createRoom,
  fetchRoom,
  isLiveBattleState,
  joinRoom,
  payloadAsCombatant,
  payloadAsRival,
  saveRoomResult,
  saveRoomState,
  type FriendBattleResult,
  type FriendBattleState,
  type OnlineRoom,
} from '../lib/onlineBattle';

type Props = {
  presetCard?: ArenaCard | null;
  onCapture: () => void;
};

function flipResultForGuest(
  stored: BattleResult,
  myName: string,
  foeName: string,
): BattleResult {
  const winner: BattleResult['winner'] =
    stored.winner === 'player' ? 'rival' : stored.winner === 'rival' ? 'player' : 'draw';
  return {
    ...stored,
    winner,
    rounds: stored.rounds.map(round => ({
      ...round,
      attacker: round.attacker === 'player' ? 'rival' : 'player',
      playerHp: round.rivalHp,
      rivalHp: round.playerHp,
    })),
    playerHp: stored.rivalHp,
    rivalHp: stored.playerHp,
    xp: 0,
    headline:
      winner === 'player'
        ? `${myName} takes the round!`
        : winner === 'rival'
          ? `${foeName} holds the Arena.`
          : 'Both cards stand. A draw.',
  };
}

function liveResultFor(
  state: FriendBattleState,
  isHost: boolean,
): BattleResult {
  if (isHost) {
    return {
      winner: 'draw',
      rounds: state.rounds,
      playerHp: state.hostHp,
      rivalHp: state.guestHp,
      xp: 0,
      headline: '',
    };
  }
  return {
    winner: 'draw',
    rounds: state.rounds.map(round => ({
      ...round,
      attacker: round.attacker === 'player' ? 'rival' : 'player',
      playerHp: round.rivalHp,
      rivalHp: round.playerHp,
    })),
    playerHp: state.guestHp,
    rivalHp: state.hostHp,
    xp: 0,
    headline: '',
  };
}

function displayedFriendResult(
  room: OnlineRoom,
  isHost: boolean,
  myName: string,
  foeName: string,
): BattleResult | null {
  if (!room.result) {
    return null;
  }
  if (isLiveBattleState(room.result)) {
    return liveResultFor(room.result, isHost);
  }
  const stored: BattleResult = room.result;
  return isHost ? stored : flipResultForGuest(stored, myName, foeName);
}

function HpBar({
  hp,
  maxHp,
  color,
  align,
}: {
  hp: number;
  maxHp: number;
  color: string;
  align: 'left' | 'right';
}): React.JSX.Element {
  const width = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.timing(width, {
      toValue: Math.max(0, hp / Math.max(1, maxHp)),
      duration: 420,
      useNativeDriver: false,
    }).start();
  }, [hp, maxHp, width]);
  return (
    <View style={styles.hpTrack}>
      <Animated.View
        style={[
          styles.hpFill,
          {
            backgroundColor: color,
            width: width.interpolate({
              inputRange: [0, 1],
              outputRange: ['0%', '100%'],
            }),
            alignSelf: align === 'left' ? 'flex-start' : 'flex-end',
          },
        ]}
      />
    </View>
  );
}

export function BattleScreen({presetCard, onCapture}: Props): React.JSX.Element {
  const {ranked, save, recordBattle} = useArena();
  const [cardId, setCardId] = useState<string | null>(presetCard?.id ?? null);
  const [rival, setRival] = useState<RivalCard | null>(null);
  const [phase, setPhase] = useState<'pick' | 'fight' | 'done'>('pick');
  const [result, setResult] = useState<BattleResult | null>(null);
  const [revealed, setRevealed] = useState(0);
  const [shake] = useState(new Animated.Value(0));
  const playerShake = useRef(new Animated.Value(0)).current;
  const rivalShake = useRef(new Animated.Value(0)).current;
  const vsPulse = useRef(new Animated.Value(1)).current;
  const resultScale = useRef(new Animated.Value(0.8)).current;
  const bob = useRef(new Animated.Value(0)).current;
  const playerLunge = useRef(new Animated.Value(0)).current;
  const rivalLunge = useRef(new Animated.Value(0)).current;
  const playerFlash = useRef(new Animated.Value(0)).current;
  const rivalFlash = useRef(new Animated.Value(0)).current;
  const settled = useRef(false);
  const {user} = useAuth();
  const [battleMode, setBattleMode] = useState<'friend' | 'rival'>('friend');

  // Clear out old rooms when the battle hall opens.
  useEffect(() => {
    if (user?.id) {
      void cleanupOldRooms();
    }
  }, [user?.id]);
  const [friendPhase, setFriendPhase] = useState<'idle' | 'hosting' | 'joining'>('idle');
  const [room, setRoom] = useState<OnlineRoom | null>(null);
  const [joinCode, setJoinCode] = useState('');
  const [friendBusy, setFriendBusy] = useState(false);
  const [friendError, setFriendError] = useState<string | null>(null);
  const [friendBattle, setFriendBattle] = useState(false);
  const [pickBusy, setPickBusy] = useState(false);
  const startedRoom = useRef<string | null>(null);
  const startedGame = useRef<number | null>(null);
  const initRoom = useRef<string | null>(null);

  const friendLive =
    battleMode === 'friend' && friendBattle && room && isLiveBattleState(room.result)
      ? room.result
      : null;
  const isHost = !!room && !!user && room.host_id === user.id;
  const myRole: 'host' | 'guest' = isHost ? 'host' : 'guest';
  const foeName = isHost ? room?.guest_name ?? 'your friend' : room?.host_name ?? 'your friend';

  const card = useMemo(
    () => ranked.find(item => item.id === cardId) ?? presetCard ?? ranked[0] ?? null,
    [ranked, cardId, presetCard],
  );

  useEffect(() => {
    if (card && !rival) {
      setRival(generateRival(card.power));
    }
  }, [card, rival]);

  useEffect(() => {
    if (phase !== 'fight' || !result) {
      return undefined;
    }
    const timer = setInterval(() => {
      setRevealed(prev => {
        if (prev >= result.rounds.length) {
          clearInterval(timer);
          return prev;
        }
        hapticTick();
        const round = result.rounds[prev];
        const targetIsPlayer = round.attacker === 'rival';
        const target = targetIsPlayer ? playerShake : rivalShake;
        // Attacker lunges toward the target and the target flashes.
        const attackerLunge = round.attacker === 'player' ? playerLunge : rivalLunge;
        Animated.sequence([
          Animated.timing(attackerLunge, {toValue: 1, duration: 110, easing: Easing.out(Easing.quad), useNativeDriver: USE_NATIVE}),
          Animated.timing(attackerLunge, {toValue: 0, duration: 220, easing: Easing.out(Easing.quad), useNativeDriver: USE_NATIVE}),
        ]).start();
        const targetFlash = targetIsPlayer ? playerFlash : rivalFlash;
        Animated.sequence([
          Animated.timing(targetFlash, {toValue: 1, duration: 70, useNativeDriver: USE_NATIVE}),
          Animated.timing(targetFlash, {toValue: 0, duration: 260, useNativeDriver: USE_NATIVE}),
        ]).start();
        // VS badge pulse on every round.
        Animated.sequence([
          Animated.timing(vsPulse, {toValue: 1.25, duration: 120, useNativeDriver: true}),
          Animated.timing(vsPulse, {toValue: 1, duration: 120, useNativeDriver: true}),
        ]).start();
        // Hit shake on the attacked fighter.
        Animated.sequence([
          Animated.timing(target, {toValue: targetIsPlayer ? 10 : -10, duration: 70, useNativeDriver: true}),
          Animated.timing(target, {toValue: targetIsPlayer ? -6 : 6, duration: 70, useNativeDriver: true}),
          Animated.timing(target, {toValue: 0, duration: 70, useNativeDriver: true}),
        ]).start();
        return prev + 1;
      });
    }, 620);
    return () => clearInterval(timer);
  }, [phase, result]);

  useEffect(() => {
    if (phase !== 'fight' || !result) {
      return;
    }
    if (revealed < result.rounds.length || settled.current) {
      return;
    }
    const isFriend = battleMode === 'friend' && friendBattle;
    const finished = isFriend
      ? room?.status === 'done'
      : result.rounds.length > 0 &&
        (result.playerHp <= 0 ||
          result.rivalHp <= 0 ||
          result.rounds.length >= MAX_ROUNDS * 2);
    if (!finished) {
      return;
    }
    if (!isFriend && (!card || !rival)) {
      return;
    }
    settled.current = true;
    const rarity = card?.rarity ?? 'common';
    let final: BattleResult;
    if (isFriend) {
      final = {...result, xp: xpForBattle(result.winner, rarity)};
    } else {
      final = finishBattle(
        cardToCombatant(card!),
        rival!,
        result.playerHp,
        result.rivalHp,
        result.rounds,
      );
      final.xp = xpForBattle(final.winner, rarity);
    }
    recordBattle(final.winner, final.xp, rarity);
    setResult(final);
    setPhase('done');
    resultScale.setValue(0.8);
    Animated.parallel([
      Animated.spring(resultScale, {toValue: 1, friction: 6, tension: 80, useNativeDriver: true}),
      Animated.sequence([
        Animated.timing(shake, {toValue: 1, duration: 120, useNativeDriver: true}),
        Animated.timing(shake, {toValue: -1, duration: 120, useNativeDriver: true}),
        Animated.timing(shake, {toValue: 0, duration: 120, useNativeDriver: true}),
      ]),
    ]).start();
  }, [revealed, result, phase, recordBattle, card, rival, room, battleMode, friendBattle, shake, resultScale]);

  // Idle bob for both sprites.
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, {
          toValue: 1,
          duration: 1300,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE,
        }),
        Animated.timing(bob, {
          toValue: 0,
          duration: 1300,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: USE_NATIVE,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [bob]);

  const bobY = bob.interpolate({inputRange: [0, 1], outputRange: [0, -5]});
  const bobY2 = bob.interpolate({inputRange: [0, 1], outputRange: [-4, 1]});

  const start = () => {
    if (!card || !rival) {
      return;
    }
    settled.current = false;
    resultScale.setValue(0.8);
    setResult({
      winner: 'draw',
      rounds: [],
      playerHp: card.maxHp,
      rivalHp: rival.maxHp,
      xp: 0,
      headline: '',
    });
    setRevealed(0);
    setPhase('fight');
    hapticTick();
  };

  const reroll = () => {
    if (!card) {
      return;
    }
    settled.current = false;
    setRival(generateRival(card.power, Date.now()));
    setPhase('pick');
    setResult(null);
  };

  // Poll the friend room while it is open, so turns and rematches stay in sync.
  useEffect(() => {
    if (!room) {
      return undefined;
    }
    const roomId = room.id;
    const timer = setInterval(async () => {
      const fresh = await fetchRoom(roomId);
      if (fresh) {
        setRoom(prev => (prev && prev.id === fresh.id ? fresh : prev));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [room]);

  // The host sets up the live battle state once both cards are in the room.
  useEffect(() => {
    if (!room || !user || room.host_id !== user.id || room.status !== 'ready') {
      return undefined;
    }
    if (room.result || !room.guest_card || initRoom.current === room.id) {
      return undefined;
    }
    initRoom.current = room.id;
    const host = payloadAsCombatant(room.host_card);
    const guest = payloadAsCombatant(room.guest_card);
    const state: FriendBattleState = {
      live: true,
      game: 1,
      rounds: [],
      hostHp: host.maxHp,
      guestHp: guest.maxHp,
      hostMove: null,
      guestMove: null,
      turn: host.stats.spd >= guest.stats.spd ? 'host' : 'guest',
      seq: 1,
    };
    const roomId = room.id;
    (async () => {
      const saved = await saveRoomState(roomId, state);
      if (saved) {
        setRoom(prev => (prev && prev.id === roomId ? {...prev, result: state} : prev));
      } else {
        initRoom.current = null;
      }
    })();
    return undefined;
  }, [room, user]);

  // Show the friend battle on the stage and update it when the room changes.
  useEffect(() => {
    if (battleMode !== 'friend' || !room || !room.result || !user) {
      return;
    }
    const hostSide = room.host_id === user.id;
    const myPayload = hostSide ? room.host_card : room.guest_card;
    const foePayload = hostSide ? room.guest_card : room.host_card;
    if (!myPayload || !foePayload) {
      return;
    }
    const myCard = ranked.find(item => item.id === myPayload.id) ?? card;
    if (!myCard) {
      return;
    }
    const storedResult = room.result;
    const game = isLiveBattleState(storedResult) ? storedResult.game : storedResult.game ?? 1;
    if (startedRoom.current !== room.id || startedGame.current !== game) {
      startedRoom.current = room.id;
      startedGame.current = game;
      setCardId(myCard.id);
      setRival(payloadAsRival(foePayload));
      setRevealed(0);
      settled.current = false;
      resultScale.setValue(0.8);
      setFriendBattle(true);
      setPhase('fight');
      hapticTick();
    }
    if (!settled.current) {
      const shown = displayedFriendResult(
        room,
        hostSide,
        myPayload.name,
        foePayload.name,
      );
      if (shown) {
        setResult(shown);
      }
    }
  }, [room, user, ranked, card, resultScale, battleMode]);

  // Pick a move and play one round.
  const chooseMove = async (moveIndex: number) => {
    if (!result || pickBusy || revealed < result.rounds.length) {
      return;
    }
    if (battleMode === 'friend') {
      if (!room || !user || !friendLive || !room.guest_card) {
        return;
      }
      if (friendLive.turn !== myRole) {
        return;
      }
      setPickBusy(true);
      const host = payloadAsCombatant(room.host_card);
      const guest = payloadAsCombatant(room.guest_card);
      const foeRole: 'host' | 'guest' = isHost ? 'guest' : 'host';
      const hostMoveSet = isHost ? moveIndex : friendLive.hostMove;
      const guestMoveSet = isHost ? friendLive.guestMove : moveIndex;
      if (hostMoveSet === null || guestMoveSet === null) {
        // First chooser this round: send the move and wait for the other side.
        const next: FriendBattleState = isHost
          ? {...friendLive, hostMove: moveIndex, turn: foeRole, seq: friendLive.seq + 1}
          : {...friendLive, guestMove: moveIndex, turn: foeRole, seq: friendLive.seq + 1};
        const roomId = room.id;
        const saved = await saveRoomState(roomId, next);
        if (saved) {
          setRoom(prev => (prev && prev.id === roomId ? {...prev, result: next} : prev));
        }
        setPickBusy(false);
        hapticTick();
        return;
      }
      // Second chooser: both moves are known, so resolve the round here.
      const outcome = playRound(
        host,
        guest,
        hostMoveSet,
        guestMoveSet,
        {playerHp: friendLive.hostHp, rivalHp: friendLive.guestHp},
        friendLive.rounds.length,
        Math.random,
      );
      const rounds = [...friendLive.rounds, ...outcome.rounds];
      const first: 'host' | 'guest' = host.stats.spd >= guest.stats.spd ? 'host' : 'guest';
      const over =
        outcome.playerHp <= 0 ||
        outcome.rivalHp <= 0 ||
        rounds.length >= MAX_ROUNDS * 2;
      const roomId = room.id;
      if (over) {
        const finalResult: FriendBattleResult = {
          ...finishBattle(host, guest, outcome.playerHp, outcome.rivalHp, rounds),
          game: friendLive.game,
        };
        const saved = await saveRoomResult(roomId, finalResult);
        if (saved) {
          setRoom(prev =>
            prev && prev.id === roomId ? {...prev, result: finalResult, status: 'done'} : prev,
          );
        }
      } else {
        const next: FriendBattleState = {
          live: true,
          game: friendLive.game,
          rounds,
          hostHp: outcome.playerHp,
          guestHp: outcome.rivalHp,
          hostMove: null,
          guestMove: null,
          turn: first,
          seq: friendLive.seq + 1,
        };
        const saved = await saveRoomState(roomId, next);
        if (saved) {
          setRoom(prev => (prev && prev.id === roomId ? {...prev, result: next} : prev));
        }
      }
      setPickBusy(false);
      hapticTick();
      return;
    }
    if (!card || !rival) {
      return;
    }
    if (result.playerHp <= 0 || result.rivalHp <= 0 || result.rounds.length >= MAX_ROUNDS * 2) {
      return;
    }
    const rivalMoveIndex = Math.floor(Math.random() * Math.max(1, rival.moves.length));
    const outcome = playRound(
      cardToCombatant(card),
      rival,
      moveIndex,
      rivalMoveIndex,
      {playerHp: result.playerHp, rivalHp: result.rivalHp},
      result.rounds.length,
      Math.random,
    );
    setResult({
      ...result,
      rounds: [...result.rounds, ...outcome.rounds],
      playerHp: outcome.playerHp,
      rivalHp: outcome.rivalHp,
    });
    hapticTick();
  };

  // Play another battle with the same friend in the same room.
  const rematchFriend = async () => {
    if (!room || !user || !room.guest_card || pickBusy) {
      return;
    }
    setPickBusy(true);
    const host = payloadAsCombatant(room.host_card);
    const guest = payloadAsCombatant(room.guest_card);
    const cur = room.result;
    const curGame = !cur
      ? 0
      : isLiveBattleState(cur)
        ? cur.game
        : cur.game ?? 1;
    const next: FriendBattleState = {
      live: true,
      game: curGame + 1,
      rounds: [],
      hostHp: host.maxHp,
      guestHp: guest.maxHp,
      hostMove: null,
      guestMove: null,
      turn: host.stats.spd >= guest.stats.spd ? 'host' : 'guest',
      seq: (isLiveBattleState(cur) ? cur.seq : 0) + 1,
    };
    const roomId = room.id;
    const saved = await saveRoomState(roomId, next);
    if (saved) {
      setRoom(prev =>
        prev && prev.id === roomId ? {...prev, result: next, status: 'ready'} : prev,
      );
    }
    setPickBusy(false);
  };

  const startHost = async () => {
    if (!user || !card) {
      setFriendError('Sign in first to battle a friend.');
      return;
    }
    setFriendBusy(true);
    setFriendError(null);
    const res = await createRoom(user.id, user.email?.split('@')[0] ?? 'Player', card);
    setFriendBusy(false);
    if (res.error || !res.room) {
      setFriendError(res.error ?? 'Could not create the room.');
      return;
    }
    startedRoom.current = null;
    startedGame.current = null;
    initRoom.current = null;
    settled.current = false;
    setPickBusy(false);
    setFriendBattle(false);
    setRoom(res.room);
    setFriendPhase('hosting');
  };

  const joinByCode = async () => {
    if (!user || !card) {
      setFriendError('Sign in first to battle a friend.');
      return;
    }
    const code = joinCode.trim().toUpperCase();
    if (code.length < 4) {
      setFriendError('Enter the room code your friend sent you.');
      return;
    }
    setFriendBusy(true);
    setFriendError(null);
    const res = await joinRoom(code, user.id, user.email?.split('@')[0] ?? 'Player', card);
    setFriendBusy(false);
    if (res.error || !res.room) {
      setFriendError(res.error ?? 'Could not join the room.');
      return;
    }
    startedRoom.current = null;
    startedGame.current = null;
    initRoom.current = null;
    settled.current = false;
    setPickBusy(false);
    setFriendBattle(false);
    setRoom(res.room);
    setFriendPhase('joining');
  };

  const leaveFriend = async () => {
    if (room && room.status === 'waiting') {
      await cancelRoom(room.id);
    }
    setRoom(null);
    setFriendPhase('idle');
    setFriendError(null);
    setJoinCode('');
    startedRoom.current = null;
    startedGame.current = null;
    initRoom.current = null;
    settled.current = false;
    setPickBusy(false);
    setFriendBattle(false);
    setRival(card ? generateRival(card.power) : null);
    setPhase('pick');
    setResult(null);
    setRevealed(0);
  };

  const lastRound = result && revealed > 0 ? result.rounds[revealed - 1] : null;
  const playerHp = lastRound ? lastRound.playerHp : card?.maxHp ?? 0;
  const rivalHp = lastRound ? lastRound.rivalHp : rival?.maxHp ?? 0;
  const rivalTone = rival ? TYPE_COLORS[rival.type] : TYPE_COLORS.Night;
  const revealedDone = !!result && revealed >= result.rounds.length;
  const friendWaiting =
    battleMode === 'friend' && friendBattle && !!friendLive && friendLive.turn !== myRole;
  const canPick =
    phase === 'fight' &&
    revealedDone &&
    !pickBusy &&
    (battleMode === 'friend' && friendBattle
      ? !!friendLive && friendLive.turn === myRole
      : !!result &&
        result.playerHp > 0 &&
        result.rivalHp > 0 &&
        result.rounds.length < MAX_ROUNDS * 2);

  if (!card) {
    return (
      <ScreenFrame tone="battle">
        <View style={styles.empty}>
          <Text style={styles.kicker}>BATTLE HALL</Text>
          <Text style={styles.title}>NO CARDS.{'\n'}NO FIGHT.</Text>
          <Text style={styles.body}>
            Make a card first. Any photo works. Then bring it here and see how it
            holds up.
          </Text>
          <ArcadeButton label="Take a photo" onPress={onCapture} />
        </View>
      </ScreenFrame>
    );
  }

  return (
    <ScreenFrame tone="battle">
      <View style={styles.header}>
        <View style={{flex: 1}}>
          <Text style={styles.kicker}>
            BATTLE HALL · {battleMode === 'friend' ? 'ONLINE' : 'OFFLINE'}
          </Text>
          <Text style={styles.title}>PICK A FIGHTER</Text>
        </View>
        <View style={styles.record}>
          <Text style={styles.recordValue}>{save.wins}</Text>
          <Text style={styles.recordLabel}>WINS</Text>
        </View>
      </View>

      <View style={styles.modeSegment}>
        <Pressable
          onPress={() => setBattleMode('friend')}
          style={[styles.modeBtn, battleMode === 'friend' && styles.modeBtnActive]}>
          <Text style={[styles.modeText, battleMode === 'friend' && styles.modeTextActive]}>
            VS FRIEND · ONLINE
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setBattleMode('rival')}
          style={[styles.modeBtn, battleMode === 'rival' && styles.modeBtnActive]}>
          <Text style={[styles.modeText, battleMode === 'rival' && styles.modeTextActive]}>
            RANDOM RIVAL
          </Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}>
        <Text style={styles.sectionLabel}>YOUR CARDS</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.pickerRow}>
            {ranked.slice(0, 12).map(item => (
              <Pressable key={item.id} onPress={() => { setCardId(item.id); setPhase('pick'); settled.current = false; }}>
                <MiniCard card={item} width={78} selected={item.id === card.id} />
              </Pressable>
            ))}
          </View>
        </ScrollView>

        {battleMode === 'friend' && !friendBattle ? (
          <>
            {!user ? (
              <View style={styles.friendPanel}>
                <Text style={styles.friendTitle}>SIGN IN TO BATTLE FRIENDS</Text>
                <Text style={styles.friendBody}>
                  Use SIGN IN or SIGN UP at the top. Then share a room code with a
                  friend who has the app.
                </Text>
              </View>
            ) : room ? (
              <View style={styles.friendPanel}>
                <Text style={styles.friendTitle}>
                  {friendPhase === 'hosting' ? 'ROOM CREATED' : 'JOINED ROOM'}
                </Text>
                <Text style={styles.roomCode}>{room.code}</Text>
                <Text style={styles.friendBody}>
                  {room.status === 'ready' || room.status === 'done'
                    ? `${room.guest_name ?? 'Your friend'} joined. The battle is starting…`
                    : friendPhase === 'hosting'
                      ? 'Tell your friend to open Battle, pick VS FRIEND, and enter this code.'
                      : 'Waiting for the room host…'}
                </Text>
                <View style={styles.actionRow}>
                  <ArcadeButton label="Cancel" variant="ghost" onPress={leaveFriend} />
                </View>
              </View>
            ) : (
              <View style={styles.friendPanel}>
                <Text style={styles.friendTitle}>BATTLE A FRIEND</Text>
                <Text style={styles.friendBody}>
                  Pick your card above. Create a room, then send the code to your
                  friend. Both of you must be signed in.
                </Text>
                {friendError ? <Text style={styles.friendError}>{friendError}</Text> : null}
                <View style={styles.actionRow}>
                  <ArcadeButton
                    label={friendBusy ? 'Working…' : 'Create room'}
                    onPress={startHost}
                  />
                </View>
                <View style={styles.joinRow}>
                  <TextInput
                    style={styles.codeInput}
                    placeholder="ROOM CODE"
                    placeholderTextColor={colors.muted2}
                    value={joinCode}
                    onChangeText={text => setJoinCode(text.toUpperCase())}
                    autoCapitalize="characters"
                    autoCorrect={false}
                    maxLength={6}
                  />
                  <ArcadeButton label="Join room" onPress={joinByCode} />
                </View>
                <Text style={styles.friendHint}>
                  The battle result is saved for both players.
                </Text>
              </View>
            )}
          </>
        ) : (
          <>
        <Animated.View
          style={[
            styles.scene,
            {transform: [{translateY: shake.interpolate({inputRange: [-1, 1], outputRange: [-3, 3]})}]},
          ]}>
          <View style={styles.sceneTop}>
            <View style={styles.hpBox}>
              <View style={styles.hpHead}>
                <Text numberOfLines={1} style={styles.hpName}>
                  {rival?.name ?? 'RIVAL'}
                </Text>
                <Text style={styles.hpLevel}>
                  Lv{Math.max(1, Math.round((rival?.power ?? 0) / 12))}
                </Text>
              </View>
              <View style={styles.hpRow}>
                <View style={styles.hpPill}>
                  <Text style={styles.hpPillText}>HP</Text>
                </View>
                <View style={styles.hpBarWrap}>
                  <HpBar
                    hp={phase === 'pick' ? rival?.maxHp ?? 1 : rivalHp}
                    maxHp={rival?.maxHp ?? 1}
                    color={colors.good}
                    align="left"
                  />
                </View>
              </View>
            </View>
            <Animated.View
              style={[
                styles.spriteSlot,
                {
                  transform: [
                    {
                      translateX: Animated.add(
                        rivalShake,
                        rivalLunge.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0, -32],
                        }),
                      ),
                    },
                    {
                      translateY: Animated.add(
                        bobY,
                        rivalLunge.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0, -8],
                        }),
                      ),
                    },
                    {
                      scale: rivalLunge.interpolate({
                        inputRange: [0, 1],
                        outputRange: [1, 1.12],
                      }),
                    },
                  ],
                },
              ]}>
              <View style={styles.platform} />
              {rival?.art ? (
                <Image
                  source={artSourceOf(rival.art)}
                  style={[styles.rivalSprite, {borderColor: rivalTone.main}]}
                  resizeMode="cover"
                />
              ) : (
                <View
                  style={[
                    styles.rivalSprite,
                    {borderColor: rivalTone.main, backgroundColor: rivalTone.deep},
                  ]}>
                  <Text style={[styles.rivalGlyph, {color: rivalTone.main}]}>
                    {rivalTone.glyph}
                  </Text>
                </View>
              )}
              <Animated.View
                pointerEvents="none"
                style={[styles.spriteFlash, {opacity: rivalFlash}]}
              />
            </Animated.View>
          </View>

          <View style={styles.sceneBottom}>
            <Animated.View
              style={[
                styles.spriteSlot,
                {
                  transform: [
                    {
                      translateX: Animated.add(
                        playerShake,
                        playerLunge.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0, 32],
                        }),
                      ),
                    },
                    {
                      translateY: Animated.add(
                        bobY2,
                        playerLunge.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0, -8],
                        }),
                      ),
                    },
                    {
                      scale: playerLunge.interpolate({
                        inputRange: [0, 1],
                        outputRange: [1, 1.12],
                      }),
                    },
                  ],
                },
              ]}>
              <View style={styles.platform} />
              <Image source={artSource(card)} style={styles.playerSprite} resizeMode="cover" />
              <Animated.View
                pointerEvents="none"
                style={[styles.spriteFlash, {opacity: playerFlash}]}
              />
            </Animated.View>
            <View style={styles.hpBox}>
              <View style={styles.hpHead}>
                <Text numberOfLines={1} style={styles.hpName}>
                  {card.name}
                </Text>
                <Text style={styles.hpLevel}>
                  Lv{Math.max(1, Math.round(card.power / 12))}
                </Text>
              </View>
              <View style={styles.hpRow}>
                <View style={styles.hpPill}>
                  <Text style={styles.hpPillText}>HP</Text>
                </View>
                <View style={styles.hpBarWrap}>
                  <HpBar
                    hp={phase === 'pick' ? card.maxHp : playerHp}
                    maxHp={card.maxHp}
                    color={colors.good}
                    align="right"
                  />
                </View>
              </View>
              <Text style={styles.hpNumbers}>
                {phase === 'pick' ? card.maxHp : playerHp}/{card.maxHp}
              </Text>
            </View>
          </View>
        </Animated.View>

        <View style={styles.log}>
          {phase === 'pick' ? (
            <>
              <Text style={styles.logTitle}>A WILD RIVAL APPEARED!</Text>
              <Text style={styles.logBody}>
                {rival
                  ? `${rival.name} ${rival.title}. ${rarityLabel[rival.rarity]} ${rival.type} card. ATK ${rival.stats.atk} · DEF ${rival.stats.def} · SPD ${rival.stats.spd}.`
                  : 'Finding a rival…'}
              </Text>
              <Text style={styles.logHint}>
                Faster card strikes first. Damage comes from ATK, move power and
                a little luck. Best of one.
              </Text>
            </>
          ) : lastRound ? (
            <>
              <Text style={styles.logTitle}>
                ROUND {revealed} / {result?.rounds.length}
              </Text>
              <Text style={[styles.logBody, {color: lastRound.crit ? '#FFD95A' : colors.white}]}>
                {lastRound.attacker === 'player' ? card.name : rival?.name} used{' '}
                {lastRound.move} for {lastRound.damage}
                {lastRound.crit ? ' · CRIT!' : ''}
              </Text>
              <Text style={styles.logHint}>{lastRound.note}</Text>
            </>
          ) : (
            <Text style={styles.logTitle}>FIGHT!</Text>
          )}
          <Text style={styles.dialogArrow}>▼</Text>
        </View>

        {phase === 'pick' ? (
          <View style={styles.actionRow}>
            <ArcadeButton label="Fight" onPress={start} full />
            <ArcadeButton label="New rival" variant="ghost" onPress={reroll} />
          </View>
        ) : phase === 'fight' ? (
          <View style={styles.movePanel}>
            <Text style={styles.moveTitle}>
              {friendWaiting ? `WAITING FOR ${foeName.toUpperCase()}…` : 'CHOOSE YOUR MOVE'}
            </Text>
            {canPick ? (
              <>
                <View style={styles.moveGrid}>
                  {card.moves.slice(0, 4).map((move, i) => (
                    <Pressable
                      key={`${move.name}-${i}`}
                      onPress={() => chooseMove(i)}
                      disabled={pickBusy}
                      style={styles.moveBtn}>
                      <Text style={styles.moveName} numberOfLines={1}>
                        {move.name}
                      </Text>
                      <Text style={styles.movePower}>PWR {move.power}</Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.moveHint}>
                  Faster card strikes first. Pick a move each round.
                </Text>
              </>
            ) : (
              <Text style={styles.waitingText}>
                {friendWaiting
                  ? `${foeName} is choosing a move…`
                  : battleMode === 'friend' && friendBattle && !friendLive
                    ? 'Starting the battle…'
                    : '…'}
              </Text>
            )}
          </View>
        ) : result ? (
          <Animated.View
            style={[
              styles.resultBox,
              {
                opacity: resultScale.interpolate({
                  inputRange: [0.8, 1],
                  outputRange: [0, 1],
                  extrapolate: 'clamp',
                }),
                transform: [{scale: resultScale}],
              },
            ]}>
            <LinearGradient
              colors={
                result.winner === 'player'
                  ? ['rgba(216,255,62,0.2)', 'rgba(216,255,62,0.02)']
                  : ['rgba(255,46,136,0.2)', 'rgba(255,46,136,0.02)']
              }
              style={StyleSheet.absoluteFill}
            />
            <Text style={styles.resultKicker}>
              {result.winner === 'player' ? 'VICTORY' : result.winner === 'rival' ? 'DEFEAT' : 'DRAW'}
            </Text>
            <Text style={styles.resultTitle}>{result.headline}</Text>
            <Text style={styles.resultXp}>+{result.xp} XP · STREAK {save.streak}</Text>
            <View style={styles.actionRow}>
              {battleMode === 'friend' ? (
                <>
                  <ArcadeButton label="Rematch" onPress={rematchFriend} />
                  <ArcadeButton label="New battle" variant="ghost" onPress={leaveFriend} />
                </>
              ) : (
                <>
                  <ArcadeButton label="Rematch" onPress={start} />
                  <ArcadeButton label="New rival" variant="ghost" onPress={reroll} />
                </>
              )}
            </View>
          </Animated.View>
        ) : null}
          </>
        )}
        <View style={{height: 14}} />
      </ScrollView>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    paddingHorizontal: 18,
    paddingTop: 6,
    alignItems: 'flex-start',
  },
  kicker: {
    fontFamily: fonts.bold,
    fontSize: 8,
    letterSpacing: 1.6,
    color: colors.magenta,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 26,
    color: colors.white,
    marginTop: 2,
    lineHeight: 30,
  },
  record: {
    alignItems: 'flex-end',
  },
  recordValue: {
    fontFamily: fonts.display,
    fontSize: 20,
    color: colors.lime,
  },
  recordLabel: {
    fontFamily: fonts.bold,
    fontSize: 7,
    letterSpacing: 1.2,
    color: colors.muted,
  },
  scroll: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 20,
  },
  sectionLabel: {
    fontFamily: fonts.bold,
    fontSize: 8,
    letterSpacing: 1.5,
    color: colors.muted,
    marginBottom: 7,
  },
  pickerRow: {
    flexDirection: 'row',
    gap: 8,
    paddingBottom: 4,
    paddingTop: 2,
  },
  versusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    backgroundColor: 'rgba(21,16,39,0.9)',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  fighterCol: {
    flex: 1,
  },
  fighterColRight: {
    alignItems: 'flex-end',
  },
  fighterTag: {
    fontFamily: fonts.bold,
    fontSize: 7,
    letterSpacing: 1.4,
    color: colors.muted,
  },
  fighterName: {
    fontFamily: fonts.display,
    fontSize: 12,
    color: colors.white,
    marginTop: 2,
  },
  fighterMeta: {
    fontFamily: fonts.bold,
    fontSize: 8,
    color: colors.cyan,
    letterSpacing: 0.6,
    marginTop: 1,
    marginBottom: 6,
  },
  hpTrack: {
    height: 10,
    width: '100%',
    borderRadius: 3,
    backgroundColor: '#EDE7D3',
    borderWidth: 1,
    borderColor: '#3B3B3B',
    overflow: 'hidden',
  },
  hpFill: {
    height: 8,
    borderRadius: 2,
  },
  scene: {
    marginTop: 12,
    backgroundColor: '#D9E3DE',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#26262B',
    padding: 10,
    overflow: 'hidden',
  },
  sceneTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sceneBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 6,
  },
  hpBox: {
    flex: 1,
    backgroundColor: '#F7F3E3',
    borderWidth: 1.5,
    borderColor: '#2E2E2E',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 5,
  },
  hpHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  hpName: {
    flex: 1,
    fontFamily: fonts.display,
    fontSize: 10,
    color: '#232323',
    letterSpacing: 0.3,
  },
  hpLevel: {
    fontFamily: fonts.bold,
    fontSize: 8,
    color: '#232323',
    marginLeft: 6,
  },
  hpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  hpPill: {
    backgroundColor: '#F2C744',
    borderRadius: 3,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderWidth: 1,
    borderColor: '#2E2E2E',
  },
  hpPillText: {
    fontFamily: fonts.bold,
    fontSize: 6.5,
    color: '#232323',
    letterSpacing: 0.5,
  },
  hpBarWrap: {
    flex: 1,
  },
  hpNumbers: {
    fontFamily: fonts.bold,
    fontSize: 8,
    color: '#232323',
    textAlign: 'right',
    marginTop: 3,
  },
  spriteSlot: {
    width: 104,
    height: 96,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  platform: {
    position: 'absolute',
    bottom: 0,
    width: 100,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(110,138,108,0.35)',
    borderWidth: 1,
    borderColor: 'rgba(70,96,70,0.5)',
  },
  rivalSprite: {
    width: 62,
    height: 62,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
    overflow: 'hidden',
    backgroundColor: '#151027',
  },
  rivalGlyph: {
    fontFamily: fonts.display,
    fontSize: 20,
    letterSpacing: 1,
  },
  playerSprite: {
    width: 62,
    height: 62,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.lime,
    marginBottom: 10,
  },
  spriteFlash: {
    position: 'absolute',
    bottom: 10,
    left: 21,
    width: 62,
    height: 62,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
  dialogArrow: {
    position: 'absolute',
    right: 10,
    bottom: 5,
    fontSize: 8,
    color: '#F5F5F5',
  },
  vsBadge: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.ink,
    borderWidth: 2,
    borderColor: colors.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vsText: {
    fontFamily: fonts.display,
    fontSize: 13,
    color: colors.lime,
  },
  log: {
    marginTop: 10,
    minHeight: 96,
    backgroundColor: '#1B3A5B',
    borderRadius: 8,
    borderWidth: 2.5,
    borderColor: '#F5F5F5',
    padding: 12,
    paddingBottom: 16,
  },
  logTitle: {
    fontFamily: fonts.display,
    fontSize: 10,
    letterSpacing: 1,
    color: '#FFD95A',
  },
  logBody: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    lineHeight: 17,
    color: colors.white,
    marginTop: 5,
  },
  logHint: {
    fontFamily: fonts.regular,
    fontSize: 9.5,
    lineHeight: 14,
    color: '#CFE1F2',
    marginTop: 5,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  resultBox: {
    marginTop: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.lime,
    padding: 14,
    overflow: 'hidden',
  },
  resultKicker: {
    fontFamily: fonts.display,
    fontSize: 20,
    color: colors.lime,
  },
  resultTitle: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.white,
    marginTop: 3,
  },
  resultXp: {
    fontFamily: fonts.bold,
    fontSize: 10,
    letterSpacing: 1,
    color: colors.amber,
    marginTop: 6,
  },
  movePanel: {
    marginTop: 12,
    backgroundColor: 'rgba(21,16,39,0.92)',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    padding: 14,
  },
  moveTitle: {
    fontFamily: fonts.display,
    fontSize: 13,
    color: colors.lime,
    letterSpacing: 0.8,
  },
  moveGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  moveBtn: {
    flexGrow: 1,
    flexBasis: '45%',
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderWidth: 1.5,
    borderColor: colors.lime,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  moveName: {
    fontFamily: fonts.display,
    fontSize: 12,
    color: colors.white,
    letterSpacing: 0.6,
  },
  movePower: {
    fontFamily: fonts.bold,
    fontSize: 9,
    color: colors.amber,
    letterSpacing: 0.8,
    marginTop: 3,
  },
  moveHint: {
    fontFamily: fonts.regular,
    fontSize: 9.5,
    color: colors.muted,
    marginTop: 8,
  },
  waitingText: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    color: colors.muted2,
    marginTop: 8,
  },
  modeSegment: {
    flexDirection: 'row',
    marginHorizontal: 18,
    marginTop: 10,
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderRadius: 10,
    padding: 3,
    borderWidth: 1,
    borderColor: colors.line,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 8,
    alignItems: 'center',
  },
  modeBtnActive: {
    backgroundColor: colors.lime,
  },
  modeText: {
    fontFamily: fonts.bold,
    fontSize: 8.5,
    letterSpacing: 1,
    color: colors.muted,
  },
  modeTextActive: {
    color: '#131800',
  },
  friendPanel: {
    marginTop: 12,
    backgroundColor: 'rgba(21,16,39,0.92)',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    padding: 14,
  },
  friendTitle: {
    fontFamily: fonts.display,
    fontSize: 14,
    color: colors.lime,
    letterSpacing: 0.8,
  },
  friendBody: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    lineHeight: 17,
    color: colors.muted,
    marginTop: 6,
  },
  friendError: {
    fontFamily: fonts.semibold,
    fontSize: 10.5,
    color: colors.bad,
    marginTop: 8,
  },
  friendHint: {
    fontFamily: fonts.regular,
    fontSize: 9.5,
    color: colors.muted2,
    marginTop: 10,
  },
  roomCode: {
    fontFamily: fonts.display,
    fontSize: 30,
    color: colors.white,
    letterSpacing: 6,
    textAlign: 'center',
    marginTop: 10,
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderRadius: 10,
    paddingVertical: 8,
  },
  joinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
    flexWrap: 'wrap',
  },
  codeInput: {
    flex: 1,
    minWidth: 120,
    backgroundColor: 'rgba(21,16,39,0.9)',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.white,
    fontFamily: fonts.display,
    fontSize: 16,
    letterSpacing: 4,
  },
  empty: {
    flex: 1,
    padding: 24,
    justifyContent: 'center',
  },
  body: {
    fontFamily: fonts.regular,
    fontSize: 12,
    lineHeight: 18,
    color: colors.muted,
    marginTop: 10,
    marginBottom: 16,
  },
});
