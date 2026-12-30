import type {CardType, Rarity, Tier} from '../types';

export const colors = {
  ink: '#08060F',
  ink2: '#0E0B1A',
  panel: '#151027',
  panel2: '#1E1736',
  panel3: '#2A2148',
  line: '#3A2F5E',
  lime: '#D8FF3E',
  limeDark: '#8FAE1F',
  magenta: '#FF2E88',
  cyan: '#35E9FF',
  amber: '#FFB13D',
  white: '#F6F2FF',
  muted: '#A79EC7',
  muted2: '#6E6490',
  good: '#57E39B',
  bad: '#FF5C6C',
  black: '#000000',
};

export const fonts = {
  display: 'bungee_regular',
  regular: 'chakra_regular',
  semibold: 'chakra_semibold',
  bold: 'chakra_bold',
} as const;

export const TYPE_COLORS: Record<CardType, {main: string; deep: string; glyph: string}> = {
  Food: {main: '#FF9A3D', deep: '#5B2410', glyph: 'FO'},
  Person: {main: '#FF3D8A', deep: '#4A0F2B', glyph: 'PE'},
  Pet: {main: '#B6FF3D', deep: '#2C3D0A', glyph: 'PT'},
  Sky: {main: '#35E9FF', deep: '#0B3A44', glyph: 'SK'},
  Plant: {main: '#3DFFA5', deep: '#0B3A28', glyph: 'PL'},
  Building: {main: '#9AA7FF', deep: '#1B2350', glyph: 'BD'},
  Document: {main: '#FFD23D', deep: '#4A3A05', glyph: 'DC'},
  Night: {main: '#A66BFF', deep: '#2A1150', glyph: 'NT'},
  Street: {main: '#FF5C4D', deep: '#4A140F', glyph: 'ST'},
  Artifact: {main: '#F0E6FF', deep: '#2E2640', glyph: 'AR'},
};

export const RARITY_COLORS: Record<Rarity, {main: string; deep: string; label: string}> = {
  common: {main: '#9A93B8', deep: '#28233B', label: 'COMMON'},
  uncommon: {main: '#57E39B', deep: '#123A28', label: 'UNCOMMON'},
  rare: {main: '#3FB6FF', deep: '#0C2C45', label: 'RARE'},
  epic: {main: '#C05CFF', deep: '#301048', label: 'EPIC'},
  legendary: {main: '#FFC53D', deep: '#4A3204', label: 'LEGENDARY'},
};

export const TIER_COLORS: Record<Tier, string> = {
  S: '#FFC53D',
  A: '#FF2E88',
  B: '#35E9FF',
  C: '#8F87AE',
};

export const shadow = {
  card: {
    shadowColor: '#000000',
    shadowOpacity: 0.5,
    shadowRadius: 0,
    shadowOffset: {width: 0, height: 5},
    elevation: 8,
  },
} as const;

export const space = (n: number): number => n * 4;
