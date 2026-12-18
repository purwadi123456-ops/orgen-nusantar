import { ChordType, NOTE_NAMES } from '../data/workstationData';
import { getChordIntervals } from './parsers';

export type ChordGameMode = 'PLAY' | 'GUESS';
export type ChordDifficulty = 'EASY' | 'MED' | 'PRO';

export interface ChordQuestion {
  id: number;
  root: number; // 0..11 (C..B)
  type: ChordType;
  label: string;
  shortLabel: string;
  noteNames: string[];
  pitchClasses: number[]; // sorted unique 0..11
  options: Array<{ root: number; type: ChordType; label: string; shortLabel: string }>;
}

export interface ChordGameStats {
  bestPlayScore: number;
  bestGuessScore: number;
  bestStreak: number;
}

const CHORD_GAME_STORAGE_KEY = 'orgen_pwd_sx600_chord_game_v1';

const EASY_ROOTS = [0, 2, 4, 5, 7, 9]; // C, D, E, F, G, A
const ALL_ROOTS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

const DIFFICULTY_TYPES: Record<ChordDifficulty, ChordType[]> = {
  EASY: ['Major', 'Minor'],
  MED: ['Major', 'Minor', '7th', 'Sus4'],
  PRO: ['Major', 'Minor', '7th', 'Min7', 'Maj7', 'Sus4', 'Dim', 'Aug'],
};

export function formatShortChordLabel(root: number, type: ChordType): string {
  const name = NOTE_NAMES[((root % 12) + 12) % 12];
  switch (type) {
    case 'Major':
      return name;
    case 'Minor':
      return `${name}m`;
    case '7th':
      return `${name}7`;
    case 'Min7':
      return `${name}m7`;
    case 'Maj7':
      return `${name}Maj7`;
    case 'Sus4':
      return `${name}sus4`;
    case 'Dim':
      return `${name}dim`;
    case 'Aug':
      return `${name}aug`;
  }
}

export function formatFullChordLabel(root: number, type: ChordType): string {
  const name = NOTE_NAMES[((root % 12) + 12) % 12];
  return `${name} ${type}`;
}

export function getChordTargetMidis(root: number, type: ChordType, baseOctaveMidi = 36): number[] {
  const intervals = getChordIntervals(type);
  return intervals.map((iv) => baseOctaveMidi + root + iv);
}

let questionSeq = 1;

export function generateChordQuestion(
  difficulty: ChordDifficulty,
  prev?: { root: number; type: ChordType } | null,
): ChordQuestion {
  const roots = difficulty === 'EASY' ? EASY_ROOTS : ALL_ROOTS;
  const types = DIFFICULTY_TYPES[difficulty];

  let root = roots[Math.floor(Math.random() * roots.length)];
  let type = types[Math.floor(Math.random() * types.length)];

  // Avoid repeating the exact same chord twice in a row
  for (let guard = 0; guard < 8; guard++) {
    if (!prev || root !== prev.root || type !== prev.type) break;
    root = roots[Math.floor(Math.random() * roots.length)];
    type = types[Math.floor(Math.random() * types.length)];
  }

  const intervals = getChordIntervals(type);
  const noteNames = intervals.map((iv) => NOTE_NAMES[(root + iv) % 12]);
  const pitchClasses = Array.from(new Set(intervals.map((iv) => (root + iv) % 12))).sort((a, b) => a - b);

  // Build 4 distinct plausible options (1 correct + 3 musical distractors)
  const optionMap = new Map<string, { root: number; type: ChordType; label: string; shortLabel: string }>();
  const addOption = (r: number, t: ChordType) => {
    const nr = ((r % 12) + 12) % 12;
    const key = `${nr}:${t}`;
    if (!optionMap.has(key)) {
      optionMap.set(key, {
        root: nr,
        type: t,
        label: formatFullChordLabel(nr, t),
        shortLabel: formatShortChordLabel(nr, t),
      });
    }
  };

  addOption(root, type);

  // Distractor 1: Same root, different chord quality (trains ear for quality!)
  const otherTypes = types.filter((t) => t !== type);
  if (otherTypes.length > 0) {
    addOption(root, otherTypes[Math.floor(Math.random() * otherTypes.length)]);
  }

  // Distractor 2: Nearby root (5th / 4th / relative) with same quality
  const neighborOffsets = [5, 7, 2, 9, 3, 4];
  const offset = neighborOffsets[Math.floor(Math.random() * neighborOffsets.length)];
  const candidateRoot =
    difficulty === 'EASY'
      ? EASY_ROOTS[Math.floor(Math.random() * EASY_ROOTS.length)]
      : (root + offset) % 12;
  addOption(candidateRoot, type);

  // Fill remaining slots up to 4 unique choices
  let tries = 0;
  while (optionMap.size < 4 && tries < 30) {
    const r = roots[Math.floor(Math.random() * roots.length)];
    const t = types[Math.floor(Math.random() * types.length)];
    addOption(r, t);
    tries++;
  }

  // Fisher-Yates shuffle options
  const options = Array.from(optionMap.values());
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }

  return {
    id: questionSeq++,
    root,
    type,
    label: formatFullChordLabel(root, type),
    shortLabel: formatShortChordLabel(root, type),
    noteNames,
    pitchClasses,
    options,
  };
}

/**
 * Checks whether a set of currently held MIDI notes matches a target chord
 * in ANY inversion (pitch-class exact match), so users playing true multi-finger
 * voicings or inversions get immediate credit.
 */
export function doesHeldNotesMatchChord(
  heldMidis: Iterable<number>,
  targetRoot: number,
  targetType: ChordType,
): boolean {
  const heldPcs = new Set<number>();
  for (const m of heldMidis) {
    heldPcs.add(((m % 12) + 12) % 12);
  }
  const requiredPcs = getChordIntervals(targetType).map((iv) => (targetRoot + iv) % 12);
  if (heldPcs.size !== requiredPcs.length) return false;
  return requiredPcs.every((pc) => heldPcs.has(pc));
}

export function loadChordGameStats(): ChordGameStats {
  const fallback: ChordGameStats = { bestPlayScore: 0, bestGuessScore: 0, bestStreak: 0 };
  try {
    const raw = window.localStorage.getItem(CHORD_GAME_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ChordGameStats>;
    const clean = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : 0);
    return {
      bestPlayScore: clean(parsed.bestPlayScore),
      bestGuessScore: clean(parsed.bestGuessScore),
      bestStreak: clean(parsed.bestStreak),
    };
  } catch {
    return fallback;
  }
}

export function saveChordGameStats(stats: ChordGameStats): void {
  try {
    window.localStorage.setItem(CHORD_GAME_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota errors
  }
}
