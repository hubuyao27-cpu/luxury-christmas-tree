export interface MelodyNote {
  /** MIDI note number for lead voice (null = rest) */
  midi: number | null;
  /** Optional MIDI bass/harmony companion note */
  harmony?: number;
  /** Duration in quarter-note beats */
  beats: number;
}

export interface HolidaySong {
  id: string;
  title: string;
  bpm: number;
  notes: MelodyNote[];
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export const HOLIDAY_SONGS: HolidaySong[] = [
  {
    id: 'we-wish-you',
    title: 'We Wish You a Merry Christmas',
    bpm: 136,
    notes: [
      { midi: 62, beats: 1 },
      { midi: 67, harmony: 55, beats: 1 },
      { midi: 67, beats: 0.5 },
      { midi: 69, beats: 0.5 },
      { midi: 67, beats: 0.5 },
      { midi: 66, beats: 0.5 },
      { midi: 64, harmony: 52, beats: 1 },
      { midi: 64, beats: 1 },
      { midi: 64, beats: 1 },
      { midi: 69, harmony: 57, beats: 1 },
      { midi: 69, beats: 0.5 },
      { midi: 71, beats: 0.5 },
      { midi: 69, beats: 0.5 },
      { midi: 67, beats: 0.5 },
      { midi: 66, harmony: 54, beats: 1 },
      { midi: 62, beats: 1 },
      { midi: 62, beats: 1 },
      { midi: 71, harmony: 55, beats: 1 },
      { midi: 71, beats: 0.5 },
      { midi: 72, beats: 0.5 },
      { midi: 71, beats: 0.5 },
      { midi: 69, beats: 0.5 },
      { midi: 67, harmony: 52, beats: 1 },
      { midi: 64, beats: 1 },
      { midi: 62, beats: 0.5 },
      { midi: 62, beats: 0.5 },
      { midi: 64, harmony: 57, beats: 1 },
      { midi: 69, harmony: 54, beats: 1 },
      { midi: 66, beats: 1 },
      { midi: 67, harmony: 55, beats: 2 },
      { midi: null, beats: 1 },
    ],
  },
  {
    id: 'jingle-bells',
    title: 'Jingle Bells',
    bpm: 148,
    notes: [
      { midi: 64, harmony: 48, beats: 1 },
      { midi: 64, beats: 1 },
      { midi: 64, harmony: 52, beats: 2 },
      { midi: 64, harmony: 48, beats: 1 },
      { midi: 64, beats: 1 },
      { midi: 64, harmony: 52, beats: 2 },
      { midi: 64, harmony: 48, beats: 1 },
      { midi: 67, beats: 1 },
      { midi: 60, harmony: 48, beats: 1.5 },
      { midi: 62, beats: 0.5 },
      { midi: 64, harmony: 52, beats: 3 },
      { midi: null, beats: 1 },
      { midi: 65, harmony: 53, beats: 1 },
      { midi: 65, beats: 1 },
      { midi: 65, beats: 1.5 },
      { midi: 65, beats: 0.5 },
      { midi: 65, harmony: 48, beats: 1 },
      { midi: 64, beats: 1 },
      { midi: 64, beats: 1 },
      { midi: 64, beats: 0.5 },
      { midi: 64, beats: 0.5 },
      { midi: 64, harmony: 55, beats: 1 },
      { midi: 62, beats: 1 },
      { midi: 62, beats: 1 },
      { midi: 64, beats: 1 },
      { midi: 62, harmony: 55, beats: 2 },
      { midi: 67, harmony: 55, beats: 2 },
    ],
  },
  {
    id: 'silent-night',
    title: 'Silent Night',
    bpm: 92,
    notes: [
      { midi: 67, harmony: 48, beats: 1.5 },
      { midi: 69, beats: 0.5 },
      { midi: 67, beats: 1 },
      { midi: 64, harmony: 52, beats: 3 },
      { midi: 67, harmony: 48, beats: 1.5 },
      { midi: 69, beats: 0.5 },
      { midi: 67, beats: 1 },
      { midi: 64, harmony: 52, beats: 3 },
      { midi: 74, harmony: 55, beats: 2 },
      { midi: 74, beats: 1 },
      { midi: 71, harmony: 55, beats: 3 },
      { midi: 72, harmony: 48, beats: 2 },
      { midi: 72, beats: 1 },
      { midi: 67, harmony: 52, beats: 3 },
      { midi: 69, harmony: 53, beats: 2 },
      { midi: 69, beats: 1 },
      { midi: 72, harmony: 53, beats: 1.5 },
      { midi: 71, beats: 0.5 },
      { midi: 69, beats: 1 },
      { midi: 67, harmony: 48, beats: 1.5 },
      { midi: 69, beats: 0.5 },
      { midi: 67, beats: 1 },
      { midi: 64, harmony: 52, beats: 3 },
    ],
  },
];
