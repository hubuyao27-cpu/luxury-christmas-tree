import { isThemeId, type ThemeId } from './themes';

export interface GreetingState {
  title: string;
  to: string;
  from: string;
  message: string;
  theme: ThemeId;
}

export const DEFAULT_GREETING: GreetingState = {
  title: 'Merry Christmas',
  to: '挚友与所爱之人',
  from: '冬日星河来信',
  message: '愿星河万顷落入你的眼眸，愿新岁平安喜乐、万事顺遂。',
  theme: 'emerald-gold',
};

export function parseGreetingFromHash(hash: string): GreetingState {
  const clean = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!clean) return { ...DEFAULT_GREETING };

  const params = new URLSearchParams(clean);
  const rawTheme = params.get('theme') ?? '';
  return {
    title: sanitizeText(params.get('title'), DEFAULT_GREETING.title, 48),
    to: sanitizeText(params.get('to'), DEFAULT_GREETING.to, 32),
    from: sanitizeText(params.get('from'), DEFAULT_GREETING.from, 32),
    message: sanitizeText(params.get('msg'), DEFAULT_GREETING.message, 200),
    theme: isThemeId(rawTheme) ? rawTheme : DEFAULT_GREETING.theme,
  };
}

export function serializeGreetingToHash(state: GreetingState): string {
  const params = new URLSearchParams();
  params.set('title', state.title.trim() || DEFAULT_GREETING.title);
  params.set('to', state.to.trim() || DEFAULT_GREETING.to);
  params.set('from', state.from.trim() || DEFAULT_GREETING.from);
  params.set('msg', state.message.trim() || DEFAULT_GREETING.message);
  params.set('theme', state.theme);
  return `#${params.toString()}`;
}

function sanitizeText(value: string | null, fallback: string, maxLength: number): string {
  if (!value) return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLength);
}
