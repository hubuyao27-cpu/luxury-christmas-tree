import { describe, expect, it } from 'vitest';
import { HOLIDAY_SONGS, midiToFreq } from '../src/audio/melodies';
import {
  DEFAULT_GREETING,
  parseGreetingFromHash,
  serializeGreetingToHash,
} from '../src/core/greetingHash';
import { isThemeId, THEME_LIST } from '../src/core/themes';

describe('melodies, themes, and greetingHash', () => {
  it('converts standard MIDI notes to accurate Hz frequencies', () => {
    expect(midiToFreq(69)).toBeCloseTo(440, 5); // A4
    expect(midiToFreq(60)).toBeCloseTo(261.6256, 3); // C4
  });

  it('provides 3 valid holiday melodies with positive beats and BPM', () => {
    expect(HOLIDAY_SONGS).toHaveLength(3);
    for (const song of HOLIDAY_SONGS) {
      expect(song.bpm).toBeGreaterThan(60);
      expect(song.notes.length).toBeGreaterThan(15);
      for (const note of song.notes) {
        expect(note.beats).toBeGreaterThan(0);
        if (note.midi !== null) {
          expect(midiToFreq(note.midi)).toBeGreaterThan(100);
        }
      }
    }
  });

  it('validates all 3 theme presets and greeting URL hash round-trip', () => {
    expect(THEME_LIST).toHaveLength(3);
    for (const t of THEME_LIST) {
      expect(isThemeId(t.id)).toBe(true);
      expect(t.foliagePalette.length).toBeGreaterThanOrEqual(4);
      expect(t.baubleColors.length).toBeGreaterThanOrEqual(4);
    }

    const custom = {
      title: 'Joyeux Noël',
      to: 'Alice',
      from: 'Bob',
      message: '愿冬夜星光常伴左右！',
      theme: 'aurora-ice' as const,
    };
    const hash = serializeGreetingToHash(custom);
    const parsed = parseGreetingFromHash(hash);
    expect(parsed).toEqual(custom);

    // Invalid theme falls back safely to default
    const fallback = parseGreetingFromHash('#theme=unknown-theme');
    expect(fallback.theme).toBe(DEFAULT_GREETING.theme);
  });
});
