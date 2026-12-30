import React from 'react';
import {createRoot} from 'react-dom/client';
import {Text, View} from 'react-native';
import {ArenaProvider} from '../src/state/ArenaProvider';
import {AuthProvider} from '../src/state/AuthProvider';
import {AppShell, type Tab} from '../src/AppShell';
import {buildShowcaseCards} from '../src/lib/samples';
import type {ArenaCard} from '../src/types';

const cards = buildShowcaseCards(1);
const params = new URLSearchParams(window.location.search);
const screen = params.get('screen') ?? 'arena';

const find = (name: string): ArenaCard =>
  cards.find(card => card.name.toLowerCase().includes(name)) ?? cards[0];

const seed = {
  cards,
  xp: 640,
  wins: 7,
  losses: 3,
  streak: 3,
  bestStreak: 4,
  battles: 12,
  lastPackDate: null,
  seenIntro: true,
};

const config: {
  tab: Tab;
  result?: ArenaCard;
  pack?: boolean;
} =
  screen === 'card'
    ? {tab: 'arena', result: find('neon')}
    : screen === 'binder'
      ? {tab: 'binder'}
      : screen === 'battle'
        ? {tab: 'battle'}
        : screen === 'pack'
          ? {tab: 'arena', pack: true}
          : {tab: 'arena'};

function App(): React.JSX.Element {
  if (screen === 'result') {
    return (
      <View style={{flex: 1, backgroundColor: '#08060F'}}>
        <Text style={{color: '#fff'}}>Use ?screen=card</Text>
      </View>
    );
  }
  return (
    <AuthProvider>
      <ArenaProvider seed={seed}>
        <AppShell
          initialTab={config.tab}
          initialResult={config.result ?? null}
          initialPack={config.pack ?? false}
        />
      </ArenaProvider>
    </AuthProvider>
  );
}

createRoot(document.getElementById('root')!).render(
  <div className="phone">
    <App />
  </div>,
);
