export type ThemeId = 'emerald-gold' | 'aurora-ice' | 'classic-warm';

export interface ThemePreset {
  id: ThemeId;
  name: string;
  subtitle: string;
  swatch: string;
  backgroundHex: string;
  fogHex: string;
  cssAccent: string;
  cssAccentSoft: string;
  cssSurface: string;
  foliagePalette: string[];
  ribbonPalette: string[];
  sparklePalette: string[];
  baubleColors: string[];
  giftColors: string[];
  starColor: string;
  starEmissive: string;
  snowColor: string;
  ambientLight: string;
  keyLight: string;
  rimLight: string;
  auroraColors: [string, string, string];
  ribbonColor: string;
  emberColor: string;
  fireworkPalette: string[];
  bloom: {
    strength: number;
    radius: number;
    threshold: number;
  };
}

export const THEMES: Record<ThemeId, ThemePreset> = {
  'emerald-gold': {
    id: 'emerald-gold',
    name: '鎏金祖母绿',
    subtitle: 'Emerald & Champagne Gold',
    swatch: 'linear-gradient(135deg, #0d6e4b 0%, #e7c26f 100%)',
    backgroundHex: '#030a08',
    fogHex: '#040f0c',
    cssAccent: '#e7c26f',
    cssAccentSoft: 'rgba(231, 194, 111, 0.24)',
    cssSurface: 'rgba(5, 19, 15, 0.72)',
    foliagePalette: ['#042b1d', '#07452e', '#0c6342', '#138257', '#1e9e6a'],
    ribbonPalette: ['#f7d983', '#ffca47', '#ffe8a6', '#e0a434'],
    sparklePalette: ['#fff5d1', '#ffd76b', '#f2b84b', '#ffffff'],
    baubleColors: ['#f0c665', '#c81d3a', '#16875a', '#f5edd6'],
    giftColors: ['#a61b30', '#0c4f38', '#cf9c36', '#efe3c8'],
    starColor: '#ffe79e',
    starEmissive: '#ffbf3b',
    snowColor: '#edf8f4',
    ambientLight: '#36584d',
    keyLight: '#ffe6b8',
    rimLight: '#35c293',
    auroraColors: ['#099e6e', '#17d9a8', '#e7c26f'],
    ribbonColor: '#f7d87c',
    emberColor: '#ffe08a',
    fireworkPalette: ['#ffe07d', '#ff9e5e', '#34d399', '#fff4cc'],
    bloom: {
      strength: 0.56,
      radius: 0.44,
      threshold: 0.58,
    },
  },
  'aurora-ice': {
    id: 'aurora-ice',
    name: '冰雪极光星河',
    subtitle: 'Aurora Ice & Silver',
    swatch: 'linear-gradient(135deg, #1d6fa5 0%, #99f6ff 55%, #a78bfa 100%)',
    backgroundHex: '#020612',
    fogHex: '#040c21',
    cssAccent: '#82ecff',
    cssAccentSoft: 'rgba(130, 236, 255, 0.22)',
    cssSurface: 'rgba(6, 15, 36, 0.72)',
    foliagePalette: ['#082c4d', '#0e4c7a', '#1a73a8', '#3ba3d4', '#72d2f0'],
    ribbonPalette: ['#8df2ff', '#a98bff', '#dbf7ff', '#60a5fa'],
    sparklePalette: ['#ffffff', '#aef2ff', '#d8b4fe', '#93c5fd'],
    baubleColors: ['#e2e8f0', '#5eead4', '#a78bfa', '#ffffff'],
    giftColors: ['#1d4ed8', '#5b21b6', '#0284c7', '#cbd5e1'],
    starColor: '#e4f9ff',
    starEmissive: '#67e8f9',
    snowColor: '#e0f4ff',
    ambientLight: '#385278',
    keyLight: '#d8f3ff',
    rimLight: '#818cf8',
    auroraColors: ['#0ea5e9', '#67e8f9', '#a78bfa'],
    ribbonColor: '#8df4ff',
    emberColor: '#bdf4ff',
    fireworkPalette: ['#7dd3fc', '#c4b5fd', '#5eead4', '#ffffff'],
    bloom: {
      strength: 0.62,
      radius: 0.48,
      threshold: 0.56,
    },
  },
  'classic-warm': {
    id: 'classic-warm',
    name: '经典暖冬红金',
    subtitle: 'Classic Crimson & Warm Gold',
    swatch: 'linear-gradient(135deg, #c1121f 0%, #f4b942 55%, #1e7a3a 100%)',
    backgroundHex: '#0d0505',
    fogHex: '#160908',
    cssAccent: '#f5b04c',
    cssAccentSoft: 'rgba(245, 176, 76, 0.24)',
    cssSurface: 'rgba(26, 10, 10, 0.74)',
    foliagePalette: ['#083017', '#0f4c24', '#186b33', '#238742', '#349e52'],
    ribbonPalette: ['#ffc254', '#ff9836', '#ffe4a6', '#ff5e4d'],
    sparklePalette: ['#ffd466', '#ff5c54', '#fff2cc', '#ffa745'],
    baubleColors: ['#d62828', '#f4b942', '#faf5eb', '#267842'],
    giftColors: ['#c1121f', '#1c6e40', '#e09f3e', '#f5ebe0'],
    starColor: '#ffdc82',
    starEmissive: '#ffa21f',
    snowColor: '#fff7ed',
    ambientLight: '#5c4138',
    keyLight: '#ffd9a8',
    rimLight: '#e85d4a',
    auroraColors: ['#9f1239', '#f59e0b', '#fb7185'],
    ribbonColor: '#ffbe55',
    emberColor: '#ffd470',
    fireworkPalette: ['#ffd166', '#ff595e', '#ff9f1c', '#fff3d1'],
    bloom: {
      strength: 0.54,
      radius: 0.42,
      threshold: 0.58,
    },
  },
};

export const THEME_LIST: ThemePreset[] = [
  THEMES['emerald-gold'],
  THEMES['aurora-ice'],
  THEMES['classic-warm'],
];

export function isThemeId(value: string): value is ThemeId {
  return value in THEMES;
}
