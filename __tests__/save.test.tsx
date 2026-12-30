import React from 'react';
import renderer, {act} from 'react-test-renderer';
import {Text} from 'react-native';
import {ArenaProvider, useArena} from '../src/state/ArenaProvider';
import type {ArenaCard} from '../src/types';
import {buildShowcaseCards} from '../src/lib/samples';

jest.mock('../src/native/arena', () => ({
  readStore: jest.fn(async () => null),
  writeStore: jest.fn(async () => true),
  deleteFile: jest.fn(async () => true),
}));

const card = buildShowcaseCards(1)[0];

function Probe({onState}: {onState: (value: ReturnType<typeof useArena>) => void}): React.JSX.Element {
  const arena = useArena();
  onState(arena);
  return <Text>{arena.save.cards.length}</Text>;
}

describe('arena state', () => {
  it('adds cards, ranks them, and never double-adds an id', () => {
    let api: ReturnType<typeof useArena> | null = null;
    let tree: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <ArenaProvider seed={{cards: [], xp: 0}}>
          <Probe onState={value => { api = value; }} />
        </ArenaProvider>,
      );
    });
    act(() => {
      api!.addCards([card, card]);
    });
    expect(api!.save.cards).toHaveLength(1);
    expect(api!.ranked[0].id).toBe(card.id);
    expect(api!.tiers[card.tier]).toHaveLength(1);

    const second: ArenaCard = {...buildShowcaseCards(2)[1], id: 'second'};
    act(() => {
      api!.addCards([second]);
    });
    expect(api!.save.cards).toHaveLength(2);
    expect(api!.ranked[0].power).toBeGreaterThanOrEqual(api!.ranked[1].power);
    act(() => tree!.unmount());
  });

  it('updates XP, W/L and streak on battle results', () => {
    let api: ReturnType<typeof useArena> | null = null;
    let tree: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <ArenaProvider seed={{cards: [card]}}>
          <Probe onState={value => { api = value; }} />
        </ArenaProvider>,
      );
    });
    act(() => {
      api!.recordBattle('player', 50, 'rare');
      api!.recordBattle('player', 50, 'rare');
    });
    expect(api!.save.wins).toBe(2);
    expect(api!.save.streak).toBe(2);
    expect(api!.save.bestStreak).toBe(2);
    expect(api!.save.xp).toBe(100);
    act(() => {
      api!.recordBattle('rival', 10, 'rare');
    });
    expect(api!.save.streak).toBe(0);
    expect(api!.save.bestStreak).toBe(2);
    expect(api!.save.losses).toBe(1);
    act(() => tree!.unmount());
  });

  it('gives the next card number after the highest card', () => {
    let api: ReturnType<typeof useArena> | null = null;
    let tree: renderer.ReactTestRenderer;
    act(() => {
      tree = renderer.create(
        <ArenaProvider seed={{cards: buildShowcaseCards(41)}}>
          <Probe onState={value => { api = value; }} />
        </ArenaProvider>,
      );
    });
    expect(api!.nextNumber()).toBe(49);
    act(() => tree!.unmount());
  });
});
