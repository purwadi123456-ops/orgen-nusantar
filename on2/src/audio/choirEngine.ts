import { ChordType } from '../data/workstationData';
import { getChordIntervals } from './parsers';

export type ChoirVowelId = 'aah' | 'ooh' | 'eeh' | 'mmm' | 'morph';
export type ChoirVoicingId = 'satb' | 'close' | 'gospel' | 'male' | 'female';
export type ChoirSyncMode = 'sustain' | 'swell' | 'pulse' | 'chord_hit';

export interface ChoirState {
  enabled: boolean;
  vowel: ChoirVowelId;
  voicing: ChoirVoicingId;
  syncMode: ChoirSyncMode;
  volume: number; // 0..100
  attackMs: number; // 60..900
  vibrato: number; // 0..100
  breath: number; // 0..100
  stereoWidth: number; // 0..100
  followMidiChords: boolean;
}

export interface ChoirPreset {
  id: string;
  label: string;
  desc: string;
  state: Partial<ChoirState>;
}

export interface ChoirVoiceAssignment {
  part: 'S' | 'A' | 'T' | 'B';
  label: string;
  midi: number;
  pan: number; // -1..+1
  gainWeight: number;
}

export interface VowelFormantSpec {
  id: ChoirVowelId;
  label: string;
  short: string;
  // [freqHz, Q, gain]
  formants: [
    [number, number, number],
    [number, number, number],
    [number, number, number],
  ];
  chestGain: number;
}

export const DEFAULT_CHOIR_STATE: ChoirState = {
  enabled: false,
  vowel: 'ooh',
  voicing: 'satb',
  syncMode: 'swell',
  volume: 64,
  attackMs: 280,
  vibrato: 42,
  breath: 24,
  stereoWidth: 75,
  followMidiChords: true,
};

export const CHOIR_VOWELS: VowelFormantSpec[] = [
  {
    id: 'aah',
    label: 'Aah (Open Choir)',
    short: 'AAH',
    formants: [
      [710, 5.2, 1.05],
      [1120, 6.4, 0.72],
      [2520, 8.0, 0.34],
    ],
    chestGain: 0.24,
  },
  {
    id: 'ooh',
    label: 'Ooh (Warm Ballad)',
    short: 'OOH',
    formants: [
      [350, 5.5, 1.15],
      [780, 6.2, 0.62],
      [2260, 8.5, 0.2],
    ],
    chestGain: 0.32,
  },
  {
    id: 'eeh',
    label: 'Eeh (Bright Chorus)',
    short: 'EEH',
    formants: [
      [430, 5.4, 0.96],
      [1940, 7.2, 0.58],
      [2680, 8.5, 0.3],
    ],
    chestGain: 0.22,
  },
  {
    id: 'mmm',
    label: 'Mmm (Soft Hum)',
    short: 'MMM',
    formants: [
      [290, 5.0, 1.2],
      [940, 6.0, 0.4],
      [2100, 7.5, 0.12],
    ],
    chestGain: 0.38,
  },
  {
    id: 'morph',
    label: 'Ooh ↔ Aah (Morph)',
    short: 'MORPH',
    formants: [
      [520, 5.4, 1.08],
      [960, 6.3, 0.66],
      [2390, 8.2, 0.26],
    ],
    chestGain: 0.28,
  },
];

export const CHOIR_VOICINGS: Array<{ id: ChoirVoicingId; label: string; desc: string }> = [
  { id: 'satb', label: 'SATB', desc: 'Paduan suara 4-suara lengkap (S·A·T·B)' },
  { id: 'close', label: 'POP TRIO', desc: 'Harmoni backing pop rapat & jernih' },
  { id: 'gospel', label: 'GOSPEL', desc: 'Rentang lebar megah untuk reff & klimaks' },
  { id: 'male', label: 'MALE', desc: 'Vokal pria hangat (Tenor · Bariton · Bass)' },
  { id: 'female', label: 'FEMALE', desc: 'Vokal wanita cerah (Soprano · Alto)' },
];

export const CHOIR_SYNC_MODES: Array<{ id: ChoirSyncMode; label: string; desc: string }> = [
  { id: 'sustain', label: 'LEGATO', desc: 'Mengalir halus & berpindah lembut ikut chord' },
  { id: 'swell', label: 'BAR SWELL', desc: 'Mengembang musikal di setiap birama' },
  { id: 'pulse', label: 'BEAT PULSE', desc: 'Berdenyut sinkron tempo untuk lagu upbeat' },
  { id: 'chord_hit', label: 'CHORD BLOOM', desc: 'Mekar setiap pergantian chord lalu mereda' },
];

export const CHOIR_PRESETS: ChoirPreset[] = [
  {
    id: 'pop_ooh',
    label: 'Pop Ballad Ooh',
    desc: 'Warm backing ooh untuk Pop Indonesia',
    state: {
      vowel: 'ooh',
      voicing: 'satb',
      syncMode: 'swell',
      volume: 65,
      attackMs: 320,
      vibrato: 42,
      breath: 25,
      stereoWidth: 78,
    },
  },
  {
    id: 'cathedral_aah',
    label: 'Cathedral SATB',
    desc: 'Paduan suara megah legato penuh',
    state: {
      vowel: 'aah',
      voicing: 'satb',
      syncMode: 'sustain',
      volume: 68,
      attackMs: 420,
      vibrato: 50,
      breath: 28,
      stereoWidth: 92,
    },
  },
  {
    id: 'gospel_reff',
    label: 'Gospel Reff',
    desc: 'Harmoni lebar untuk bagian chorus',
    state: {
      vowel: 'morph',
      voicing: 'gospel',
      syncMode: 'swell',
      volume: 70,
      attackMs: 240,
      vibrato: 56,
      breath: 22,
      stereoWidth: 95,
    },
  },
  {
    id: 'dangdut_trio',
    label: 'Dangdut Backing',
    desc: 'Backing trio ritmis sinkron beat',
    state: {
      vowel: 'aah',
      voicing: 'close',
      syncMode: 'pulse',
      volume: 62,
      attackMs: 110,
      vibrato: 38,
      breath: 18,
      stereoWidth: 70,
    },
  },
  {
    id: 'keroncong_hum',
    label: 'Keroncong Hum',
    desc: 'Senandung lembut vokal pria hangat',
    state: {
      vowel: 'mmm',
      voicing: 'male',
      syncMode: 'sustain',
      volume: 60,
      attackMs: 380,
      vibrato: 34,
      breath: 16,
      stereoWidth: 64,
    },
  },
  {
    id: 'angelic_female',
    label: 'Angelic Female',
    desc: 'Soprano-Alto cerah untuk Campursari & Slow Rock',
    state: {
      vowel: 'eeh',
      voicing: 'female',
      syncMode: 'chord_hit',
      volume: 64,
      attackMs: 300,
      vibrato: 48,
      breath: 34,
      stereoWidth: 88,
    },
  },
];

export function sanitizeChoirState(raw?: Partial<ChoirState> | null): ChoirState {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_CHOIR_STATE };
  const validVowels: ChoirVowelId[] = ['aah', 'ooh', 'eeh', 'mmm', 'morph'];
  const validVoicings: ChoirVoicingId[] = ['satb', 'close', 'gospel', 'male', 'female'];
  const validSyncs: ChoirSyncMode[] = ['sustain', 'swell', 'pulse', 'chord_hit'];
  const clamp = (v: unknown, min: number, max: number, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : fallback;

  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : DEFAULT_CHOIR_STATE.enabled,
    vowel: validVowels.includes(raw.vowel as ChoirVowelId) ? (raw.vowel as ChoirVowelId) : DEFAULT_CHOIR_STATE.vowel,
    voicing: validVoicings.includes(raw.voicing as ChoirVoicingId)
      ? (raw.voicing as ChoirVoicingId)
      : DEFAULT_CHOIR_STATE.voicing,
    syncMode: validSyncs.includes(raw.syncMode as ChoirSyncMode)
      ? (raw.syncMode as ChoirSyncMode)
      : DEFAULT_CHOIR_STATE.syncMode,
    volume: clamp(raw.volume, 0, 100, DEFAULT_CHOIR_STATE.volume),
    attackMs: clamp(raw.attackMs, 60, 900, DEFAULT_CHOIR_STATE.attackMs),
    vibrato: clamp(raw.vibrato, 0, 100, DEFAULT_CHOIR_STATE.vibrato),
    breath: clamp(raw.breath, 0, 100, DEFAULT_CHOIR_STATE.breath),
    stereoWidth: clamp(raw.stereoWidth, 0, 100, DEFAULT_CHOIR_STATE.stereoWidth),
    followMidiChords:
      typeof raw.followMidiChords === 'boolean'
        ? raw.followMidiChords
        : DEFAULT_CHOIR_STATE.followMidiChords,
  };
}

export function getVowelSpec(id: ChoirVowelId): VowelFormantSpec {
  return CHOIR_VOWELS.find((v) => v.id === id) || CHOIR_VOWELS[1];
}

/**
 * Nearest-register pitch class matcher for smooth SATB choral voice-leading.
 */
function nearestMidiForPitchClass(
  pitchClass: number,
  targetMidi: number,
  minMidi: number,
  maxMidi: number,
): number {
  const pc = ((pitchClass % 12) + 12) % 12;
  let best = minMidi;
  let bestDist = 999;
  for (let m = minMidi; m <= maxMidi; m++) {
    if (m % 12 === pc) {
      const dist = Math.abs(m - targetMidi);
      if (dist < bestDist) {
        bestDist = dist;
        best = m;
      }
    }
  }
  return best;
}

/**
 * Map a MIDI chord suffix string (from XF/TEXT/AUTO parser) to a ChordType for choir voicing.
 */
export function mapMidiSuffixToChordType(suffix: string): ChordType {
  const s = (suffix || '').trim();
  if (!s) return 'Major';
  if (/^dim/i.test(s) || /^m7b5/i.test(s)) return 'Dim';
  if (/aug/i.test(s)) return 'Aug';
  if (/sus/i.test(s)) return 'Sus4';
  if (/^m(?!aj)/i.test(s)) {
    return /7|9|11/.test(s) ? 'Min7' : 'Minor';
  }
  if (/Maj7|Maj9|M7/i.test(s)) return 'Maj7';
  if (/7|9|13/.test(s)) return '7th';
  return 'Major';
}

/**
 * Compute smooth voice-led SATB/Trio harmony notes from the active chord.
 * Uses previous voice pitches when provided to minimize melodic leaps between chord changes.
 */
export function buildChoirVoicing(
  chordRoot: number,
  chordType: ChordType,
  voicing: ChoirVoicingId,
  prevMidis?: number[] | null,
): ChoirVoiceAssignment[] {
  const rootPc = ((chordRoot % 12) + 12) % 12;
  const intervals = getChordIntervals(chordType);
  const thirdPc = (rootPc + (intervals[1] ?? 4)) % 12;
  const fifthPc = (rootPc + (intervals[2] ?? 7)) % 12;
  const extPc = intervals.length >= 4 ? (rootPc + intervals[3]) % 12 : rootPc;

  const prev = prevMidis && prevMidis.length > 0 ? prevMidis : null;

  if (voicing === 'close') {
    // 3-part tight pop backing vocal trio (C4–E5)
    const tTarget = prev?.[0] ?? 60;
    const aTarget = prev?.[1] ?? 64;
    const sTarget = prev?.[2] ?? 67;
    const n1 = nearestMidiForPitchClass(rootPc, tTarget, 55, 67);
    const n2 = nearestMidiForPitchClass(thirdPc, aTarget, Math.max(n1 + 2, 58), 72);
    const n3 = nearestMidiForPitchClass(intervals.length >= 4 ? extPc : fifthPc, sTarget, Math.max(n2 + 2, 62), 76);
    return [
      { part: 'T', label: 'Alto 2', midi: n1, pan: -0.55, gainWeight: 0.92 },
      { part: 'A', label: 'Alto 1', midi: n2, pan: 0.08, gainWeight: 1.0 },
      { part: 'S', label: 'Soprano', midi: n3, pan: 0.62, gainWeight: 0.95 },
    ];
  }

  if (voicing === 'male') {
    // Warm low Bass / Baritone / Tenor male choir (E2–G4)
    const bMidi = nearestMidiForPitchClass(rootPc, prev?.[0] ?? 45, 40, 52);
    const tMidi = nearestMidiForPitchClass(fifthPc, prev?.[1] ?? 55, Math.max(bMidi + 4, 50), 62);
    const aMidi = nearestMidiForPitchClass(thirdPc, prev?.[2] ?? 60, Math.max(tMidi + 2, 55), 67);
    return [
      { part: 'B', label: 'Bass', midi: bMidi, pan: -0.35, gainWeight: 1.02 },
      { part: 'T', label: 'Bariton', midi: tMidi, pan: 0.35, gainWeight: 0.94 },
      { part: 'A', label: 'Tenor', midi: aMidi, pan: -0.1, gainWeight: 0.92 },
    ];
  }

  if (voicing === 'female') {
    // Airy high Alto / Mezzo / Soprano female choir (G3–G5)
    const aMidi = nearestMidiForPitchClass(rootPc, prev?.[0] ?? 62, 57, 69);
    const mMidi = nearestMidiForPitchClass(thirdPc, prev?.[1] ?? 67, Math.max(aMidi + 2, 61), 74);
    const sMidi = nearestMidiForPitchClass(intervals.length >= 4 ? extPc : fifthPc, prev?.[2] ?? 72, Math.max(mMidi + 2, 66), 79);
    return [
      { part: 'A', label: 'Alto', midi: aMidi, pan: -0.68, gainWeight: 0.92 },
      { part: 'T', label: 'Mezzo', midi: mMidi, pan: 0.12, gainWeight: 0.96 },
      { part: 'S', label: 'Soprano', midi: sMidi, pan: 0.72, gainWeight: 0.94 },
    ];
  }

  if (voicing === 'gospel') {
    // Wide 4-part Gospel spread with soaring Soprano
    const bMidi = nearestMidiForPitchClass(rootPc, prev?.[0] ?? 46, 40, 52);
    const tMidi = nearestMidiForPitchClass(fifthPc, prev?.[1] ?? 58, Math.max(bMidi + 5, 53), 65);
    const aMidi = nearestMidiForPitchClass(thirdPc, prev?.[2] ?? 65, Math.max(tMidi + 3, 60), 72);
    const sMidi = nearestMidiForPitchClass(extPc, prev?.[3] ?? 74, Math.max(aMidi + 3, 68), 80);
    return [
      { part: 'B', label: 'Bass', midi: bMidi, pan: -0.32, gainWeight: 0.94 },
      { part: 'T', label: 'Tenor', midi: tMidi, pan: 0.42, gainWeight: 0.9 },
      { part: 'A', label: 'Alto', midi: aMidi, pan: -0.72, gainWeight: 0.94 },
      { part: 'S', label: 'Soprano', midi: sMidi, pan: 0.76, gainWeight: 0.96 },
    ];
  }

  // Default: Classic balanced 4-part SATB mixed choir
  const bMidi = nearestMidiForPitchClass(rootPc, prev?.[0] ?? 48, 42, 54);
  const tMidi = nearestMidiForPitchClass(fifthPc, prev?.[1] ?? 57, Math.max(bMidi + 4, 52), 64);
  const aMidi = nearestMidiForPitchClass(thirdPc, prev?.[2] ?? 64, Math.max(tMidi + 2, 59), 71);
  const sMidi = nearestMidiForPitchClass(extPc, prev?.[3] ?? 71, Math.max(aMidi + 2, 65), 77);
  return [
    { part: 'B', label: 'Bass', midi: bMidi, pan: -0.28, gainWeight: 0.94 },
    { part: 'T', label: 'Tenor', midi: tMidi, pan: 0.38, gainWeight: 0.88 },
    { part: 'A', label: 'Alto', midi: aMidi, pan: -0.68, gainWeight: 0.95 },
    { part: 'S', label: 'Soprano', midi: sMidi, pan: 0.7, gainWeight: 0.94 },
  ];
}
