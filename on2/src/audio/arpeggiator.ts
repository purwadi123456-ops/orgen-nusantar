export type ArpPatternId =
  | 'up'
  | 'down'
  | 'upDown'
  | 'downUp'
  | 'converge'
  | 'alberti'
  | 'harp'
  | 'random';

export type ArpRateId = '1/4' | '1/8' | '1/8T' | '1/16' | '1/16T' | '1/32';

export type ArpSourceMode = 'CHORD' | 'MELODY' | 'BOTH';

export interface ArpeggiatorState {
  enabled: boolean;
  pattern: ArpPatternId;
  rate: ArpRateId;
  octaveRange: 1 | 2 | 3;
  source: ArpSourceMode;
  latch: boolean;
  swing: number; // 0..50 (%)
  accent: number; // 40..100 (% velocity)
  volume: number; // 0..100 (%)
  arpVoiceIdx: number | null; // null = follow active Right-1 voice
}

export interface ArpPatternSpec {
  id: ArpPatternId;
  name: string;
  short: string;
  desc: string;
}

export interface ArpRateSpec {
  id: ArpRateId;
  label: string;
  stepsPerBeat: number;
  desc: string;
}

export interface ArpQuickPreset {
  id: string;
  name: string;
  detail: string;
  state: Partial<ArpeggiatorState>;
}

export const ARP_PATTERNS: ArpPatternSpec[] = [
  { id: 'up', name: 'Up', short: 'UP', desc: 'Naik bertahap dari nada rendah ke tinggi' },
  { id: 'down', name: 'Down', short: 'DN', desc: 'Turun bertahap dari nada tinggi ke rendah' },
  { id: 'upDown', name: 'Up / Down', short: 'U/D', desc: 'Naik lalu kembali turun mulus' },
  { id: 'downUp', name: 'Down / Up', short: 'D/U', desc: 'Turun lalu naik kembali' },
  { id: 'converge', name: 'Converge', short: 'CNV', desc: 'Nada luar bertemu ke tengah akor' },
  { id: 'alberti', name: 'Alberti', short: 'ALB', desc: 'Pola iringan piano klasik (1-5-3-5)' },
  { id: 'harp', name: 'Harp Sweep', short: 'HRP', desc: 'Sapuan harpa naik cepat & berkilau' },
  { id: 'random', name: 'Random', short: 'RND', desc: 'Variasi melodi acak mengikuti akor' },
];

export const ARP_RATES: ArpRateSpec[] = [
  { id: '1/4', label: '1/4', stepsPerBeat: 1, desc: 'Seperempat (lambat)' },
  { id: '1/8', label: '1/8', stepsPerBeat: 2, desc: 'Seperdelapan (pop/ballad)' },
  { id: '1/8T', label: '1/8T', stepsPerBeat: 3, desc: 'Triplet 1/8 (waltz/swing)' },
  { id: '1/16', label: '1/16', stepsPerBeat: 4, desc: 'Seperenam belas (standar)' },
  { id: '1/16T', label: '1/16T', stepsPerBeat: 6, desc: 'Triplet 1/16 (cepat)' },
  { id: '1/32', label: '1/32', stepsPerBeat: 8, desc: 'Sepertiga puluh dua (shimmer)' },
];

export const DEFAULT_ARP_STATE: ArpeggiatorState = {
  enabled: false,
  pattern: 'upDown',
  rate: '1/16',
  octaveRange: 2,
  source: 'CHORD',
  latch: true,
  swing: 0,
  accent: 78,
  volume: 72,
  arpVoiceIdx: null,
};

export const ARP_QUICK_PRESETS: ArpQuickPreset[] = [
  {
    id: 'piano-alberti',
    name: 'Piano Alberti',
    detail: 'Alberti · 1/8 · 1 Oct',
    state: { pattern: 'alberti', rate: '1/8', octaveRange: 1, swing: 0, accent: 76, volume: 74, arpVoiceIdx: 9 },
  },
  {
    id: 'harp-cascade',
    name: 'Harp Cascade',
    detail: 'Harp · 1/16 · 3 Oct',
    state: { pattern: 'harp', rate: '1/16', octaveRange: 3, swing: 0, accent: 72, volume: 70, arpVoiceIdx: 4 },
  },
  {
    id: 'siter-nusantara',
    name: 'Siter Nusantara',
    detail: 'Up/Down · 1/16 · 2 Oct',
    state: { pattern: 'upDown', rate: '1/16', octaveRange: 2, swing: 8, accent: 80, volume: 76, arpVoiceIdx: 4 },
  },
  {
    id: 'synth-pulse',
    name: 'Synth Pulse',
    detail: 'Up · 1/16 · 2 Oct',
    state: { pattern: 'up', rate: '1/16', octaveRange: 2, swing: 0, accent: 84, volume: 72, arpVoiceIdx: 13 },
  },
  {
    id: 'ballad-triplet',
    name: 'Ballad Triplet',
    detail: 'Up/Down · 1/8T · 2 Oct',
    state: { pattern: 'upDown', rate: '1/8T', octaveRange: 2, swing: 0, accent: 70, volume: 72, arpVoiceIdx: 10 },
  },
  {
    id: 'acoustic-pick',
    name: 'Guitar Pick',
    detail: 'Converge · 1/8 · 2 Oct',
    state: { pattern: 'converge', rate: '1/8', octaveRange: 2, swing: 12, accent: 78, volume: 74, arpVoiceIdx: 8 },
  },
];

const VALID_PATTERNS = new Set<ArpPatternId>(ARP_PATTERNS.map((p) => p.id));
const VALID_RATES = new Set<ArpRateId>(ARP_RATES.map((r) => r.id));

export function sanitizeArpState(raw: Partial<ArpeggiatorState> | null | undefined): ArpeggiatorState {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_ARP_STATE };
  const pattern: ArpPatternId =
    typeof raw.pattern === 'string' && VALID_PATTERNS.has(raw.pattern as ArpPatternId)
      ? (raw.pattern as ArpPatternId)
      : DEFAULT_ARP_STATE.pattern;
  const rate: ArpRateId =
    typeof raw.rate === 'string' && VALID_RATES.has(raw.rate as ArpRateId)
      ? (raw.rate as ArpRateId)
      : DEFAULT_ARP_STATE.rate;
  const octaveRange: 1 | 2 | 3 =
    raw.octaveRange === 1 || raw.octaveRange === 2 || raw.octaveRange === 3
      ? raw.octaveRange
      : DEFAULT_ARP_STATE.octaveRange;
  const source: ArpSourceMode =
    raw.source === 'CHORD' || raw.source === 'MELODY' || raw.source === 'BOTH'
      ? raw.source
      : DEFAULT_ARP_STATE.source;
  const clamp = (v: unknown, min: number, max: number, fb: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : fb;

  return {
    enabled: Boolean(raw.enabled),
    pattern,
    rate,
    octaveRange,
    source,
    latch: typeof raw.latch === 'boolean' ? raw.latch : DEFAULT_ARP_STATE.latch,
    swing: clamp(raw.swing, 0, 50, DEFAULT_ARP_STATE.swing),
    accent: clamp(raw.accent, 40, 100, DEFAULT_ARP_STATE.accent),
    volume: clamp(raw.volume, 0, 100, DEFAULT_ARP_STATE.volume),
    arpVoiceIdx:
      typeof raw.arpVoiceIdx === 'number' && Number.isFinite(raw.arpVoiceIdx) && raw.arpVoiceIdx >= 0
        ? Math.min(14, Math.round(raw.arpVoiceIdx))
        : null,
  };
}

export function getRateStepsPerBeat(rate: ArpRateId): number {
  const found = ARP_RATES.find((r) => r.id === rate);
  return found ? found.stepsPerBeat : 4;
}

export function getArpStepDurationSec(bpm: number, rate: ArpRateId, stepIdx: number, swingPct: number): number {
  const safeBpm = Math.max(50, Math.min(240, bpm));
  const stepsPerBeat = getRateStepsPerBeat(rate);
  const baseSec = 60 / safeBpm / stepsPerBeat;
  if (swingPct <= 0 || stepsPerBeat === 3 || stepsPerBeat === 6) {
    return baseSec;
  }
  // Apply musical swing on alternating even/odd step pairs (0..50% shifts up to 66/34 ratio)
  const shift = (Math.max(0, Math.min(50, swingPct)) / 100) * 0.66;
  return stepIdx % 2 === 0 ? baseSec * (1 + shift) : baseSec * (1 - shift);
}

/**
 * Expands base MIDI notes across the configured octave span and orders them
 * according to the selected arpeggiator melodic pattern.
 */
export function buildArpSequence(
  baseNotes: readonly number[],
  pattern: ArpPatternId,
  octaveRange: 1 | 2 | 3,
): number[] {
  const uniqueSorted = Array.from(new Set(baseNotes))
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b);

  if (uniqueSorted.length === 0) return [];

  const expanded: number[] = [];
  for (let oct = 0; oct < octaveRange; oct++) {
    for (const n of uniqueSorted) {
      const shifted = n + oct * 12;
      if (shifted <= 108) expanded.push(shifted);
    }
  }
  if (expanded.length === 0) return [];
  if (expanded.length === 1) return [expanded[0]];

  switch (pattern) {
    case 'up':
      return expanded;

    case 'down':
      return [...expanded].reverse();

    case 'upDown': {
      if (expanded.length <= 2) return [...expanded, expanded[0]];
      const desc = expanded.slice(1, -1).reverse();
      return [...expanded, ...desc];
    }

    case 'downUp': {
      const rev = [...expanded].reverse();
      if (rev.length <= 2) return [...rev, rev[0]];
      const asc = rev.slice(1, -1).reverse();
      return [...rev, ...asc];
    }

    case 'converge': {
      const out: number[] = [];
      let lo = 0;
      let hi = expanded.length - 1;
      while (lo <= hi) {
        out.push(expanded[lo]);
        if (lo !== hi) out.push(expanded[hi]);
        lo++;
        hi--;
      }
      return out;
    }

    case 'alberti': {
      // Classic broken-chord accompaniment per octave: Low -> High -> Mid -> High
      const out: number[] = [];
      for (let oct = 0; oct < octaveRange; oct++) {
        const octNotes = uniqueSorted.map((n) => Math.min(108, n + oct * 12));
        if (octNotes.length >= 3) {
          const low = octNotes[0];
          const mid = octNotes[1];
          const high = octNotes[octNotes.length - 1];
          out.push(low, high, mid, high);
        } else if (octNotes.length === 2) {
          out.push(octNotes[0], octNotes[1], octNotes[0], octNotes[1]);
        } else {
          out.push(octNotes[0]);
        }
      }
      return out;
    }

    case 'harp': {
      // Sweeping ascending arpeggio topped with a sparkling octave-high echo
      const top = Math.min(108, expanded[expanded.length - 1] + 12);
      const tail = expanded.slice(Math.max(0, expanded.length - 2)).reverse();
      return [...expanded, top, ...tail];
    }

    case 'random':
      // Base pool for random selection in scheduler
      return expanded;
  }
}
