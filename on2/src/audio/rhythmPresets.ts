import { CustomStepDrum, CustomStylePattern, UploadedStyleDefinition } from './midiParser';

export type DrumKitGroup = 'kendang' | 'jaipong' | 'drums';

export interface DrumTrackSpec {
  id: CustomStepDrum;
  label: string;
  short: string;
  group: DrumKitGroup;
  color: 'amber' | 'emerald' | 'cyan';
}

export const DRUM_TRACK_SPECS: readonly DrumTrackSpec[] = [
  // Kendang Dangdut / Koplo / Jawa
  { id: 'dut', label: 'Ketipung Dut', short: 'DUT', group: 'kendang', color: 'amber' },
  { id: 'dang', label: 'Kendang Dang', short: 'DANG', group: 'kendang', color: 'amber' },
  { id: 'tak', label: 'Kendang Tak', short: 'TAK', group: 'kendang', color: 'amber' },
  { id: 'dung', label: 'Kendang Dung', short: 'DUNG', group: 'kendang', color: 'amber' },
  { id: 'thung', label: 'Ciblon Thung', short: 'THUNG', group: 'kendang', color: 'amber' },
  { id: 'ket', label: 'Ciblon Ket', short: 'KET', group: 'kendang', color: 'amber' },
  { id: 'gong', label: 'Gong Ageng', short: 'GONG', group: 'kendang', color: 'amber' },
  // Jaipong / Sunda
  { id: 'jaipong_dong', label: 'Jaipong Dong', short: 'DONG', group: 'jaipong', color: 'emerald' },
  { id: 'jaipong_plak', label: 'Jaipong Plak', short: 'PLAK', group: 'jaipong', color: 'emerald' },
  { id: 'jaipong_ping', label: 'Jaipong Ping', short: 'PING', group: 'jaipong', color: 'emerald' },
  // Studio Drum Kit
  { id: 'kick', label: 'Kick Drum', short: 'KICK', group: 'drums', color: 'cyan' },
  { id: 'snare', label: 'Snare Drum', short: 'SNARE', group: 'drums', color: 'cyan' },
  { id: 'hihat', label: 'Closed Hi-Hat', short: 'CHH', group: 'drums', color: 'cyan' },
  { id: 'open_hihat', label: 'Open Hi-Hat', short: 'OHH', group: 'drums', color: 'cyan' },
  { id: 'cymbal', label: 'Crash Cymbal', short: 'CRASH', group: 'drums', color: 'cyan' },
] as const;

export interface RhythmPreset {
  id: string;
  name: string;
  cat: string;
  tempo: number;
  defaultFilter: 'core' | DrumKitGroup | 'all';
  variations: [CustomStylePattern, CustomStylePattern, CustomStylePattern, CustomStylePattern];
}

function buildPattern(
  drumMap: Partial<Record<CustomStepDrum, number[]>>,
  bassSteps: number[],
  chordSteps: number[],
  opts?: { saronSteps?: number[]; useAngklung?: boolean },
): CustomStylePattern {
  const drums: CustomStepDrum[][] = Array.from({ length: 16 }, () => []);
  (Object.keys(drumMap) as CustomStepDrum[]).forEach((hit) => {
    const steps = drumMap[hit];
    if (!steps) return;
    steps.forEach((s) => {
      if (s >= 0 && s < 16 && !drums[s].includes(hit)) {
        drums[s].push(hit);
      }
    });
  });
  return {
    drums,
    bassSteps: Array.from({ length: 16 }, (_, i) => bassSteps[i] ?? 0),
    chordSteps: Array.from({ length: 16 }, (_, i) => chordSteps[i] ?? 0),
    saronSteps: opts?.saronSteps ? Array.from({ length: 16 }, (_, i) => opts.saronSteps![i] ?? 0) : undefined,
    useAngklung: opts?.useAngklung,
  };
}

export const RHYTHM_PRESETS: readonly RhythmPreset[] = [
  {
    id: 'koplo-jaranan',
    name: 'Koplo Jaranan',
    cat: 'Koplo',
    tempo: 142,
    defaultFilter: 'kendang',
    variations: [
      buildPattern(
        {
          dut: [0, 6],
          tak: [4, 12],
          dang: [8],
          hihat: [2, 6, 10, 14],
        },
        [1, 0, 0, 0, 0, 0, 2, 0, 1, 0, 0, 0, 2, 0, 0, 0],
        [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
      ),
      buildPattern(
        {
          dut: [0, 6, 14],
          tak: [4, 12],
          dang: [8],
          thung: [2, 10],
          hihat: [0, 2, 4, 6, 8, 10, 12, 14],
        },
        [1, 0, 0, 0, 2, 0, 1, 0, 1, 0, 0, 0, 2, 0, 3, 0],
        [0, 0, 1, 0, 0, 0, 3, 0, 0, 0, 1, 0, 0, 0, 3, 0],
      ),
      buildPattern(
        {
          dut: [0, 6, 14],
          tak: [4, 7, 12, 15],
          dang: [8],
          thung: [2, 10],
          ket: [11],
          kick: [0, 8],
          hihat: [2, 6, 10, 14],
        },
        [1, 0, 3, 0, 2, 0, 1, 0, 1, 0, 3, 0, 2, 0, 1, 0],
        [0, 0, 1, 0, 0, 0, 3, 0, 0, 0, 1, 0, 0, 0, 3, 1],
      ),
      buildPattern(
        {
          dut: [0, 6, 13, 14],
          tak: [4, 7, 12, 15],
          dang: [8, 10],
          thung: [2, 9],
          ket: [5, 11],
          gong: [0],
          kick: [0, 6, 8],
          open_hihat: [14],
        },
        [1, 0, 3, 0, 2, 0, 1, 0, 1, 0, 3, 0, 2, 0, 3, 0],
        [1, 0, 3, 0, 0, 0, 3, 0, 1, 0, 3, 0, 0, 0, 3, 1],
      ),
    ],
  },
  {
    id: 'dangdut-klasik',
    name: 'Dangdut Klasik',
    cat: 'Dangdut',
    tempo: 124,
    defaultFilter: 'kendang',
    variations: [
      buildPattern(
        {
          dut: [0, 10],
          tak: [4, 12],
          dang: [6, 14],
          kick: [0, 8],
          hihat: [2, 6, 10, 14],
        },
        [1, 0, 0, 0, 0, 0, 2, 0, 1, 0, 0, 0, 0, 0, 2, 0],
        [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
      ),
      buildPattern(
        {
          dut: [0, 10],
          tak: [4, 12, 15],
          dang: [6, 14],
          dung: [8],
          kick: [0, 8],
          hihat: [0, 2, 4, 6, 8, 10, 12, 14],
        },
        [1, 0, 0, 0, 2, 0, 2, 0, 1, 0, 3, 0, 2, 0, 0, 0],
        [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 3, 0, 0, 0, 1, 0],
      ),
      buildPattern(
        {
          dut: [0, 3, 10],
          tak: [4, 12, 15],
          dang: [6, 14],
          dung: [8],
          kick: [0, 8],
          snare: [4, 12],
          open_hihat: [14],
        },
        [1, 0, 0, 1, 2, 0, 0, 0, 1, 0, 3, 0, 2, 0, 2, 0],
        [0, 0, 3, 0, 0, 0, 1, 0, 0, 0, 3, 0, 0, 0, 1, 0],
      ),
      buildPattern(
        {
          dut: [0, 3, 10, 13],
          tak: [4, 7, 12, 15],
          dang: [6, 14],
          dung: [8],
          kick: [0, 6, 8],
          snare: [4, 12],
          cymbal: [0],
          hihat: [2, 6, 10, 14],
        },
        [1, 0, 3, 1, 2, 0, 2, 0, 1, 0, 3, 0, 2, 0, 3, 0],
        [1, 0, 3, 0, 0, 0, 1, 0, 1, 0, 3, 0, 0, 0, 1, 3],
      ),
    ],
  },
  {
    id: 'campursari-ciblon',
    name: 'Campursari Ciblon',
    cat: 'Campursari',
    tempo: 108,
    defaultFilter: 'kendang',
    variations: [
      buildPattern(
        {
          dut: [0, 8],
          thung: [4, 12],
          ket: [2, 6, 10, 14],
          gong: [0],
        },
        [1, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0],
        [1, 0, 0, 0, 2, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0],
        { saronSteps: [1, 0, 2, 0, 3, 0, 2, 0, 1, 0, 3, 0, 2, 0, 4, 0] },
      ),
      buildPattern(
        {
          dut: [0, 8],
          thung: [4, 10, 12],
          ket: [2, 6, 14],
          tak: [7, 15],
          gong: [0],
        },
        [1, 0, 0, 0, 2, 0, 0, 0, 1, 0, 0, 0, 2, 0, 3, 0],
        [1, 0, 0, 0, 2, 0, 3, 0, 1, 0, 0, 0, 2, 0, 3, 0],
        { saronSteps: [1, 0, 2, 3, 1, 0, 2, 0, 3, 0, 2, 1, 4, 0, 3, 0] },
      ),
      buildPattern(
        {
          dut: [0, 6, 8],
          dang: [12],
          thung: [4, 10, 14],
          ket: [2, 5, 9, 13],
          tak: [7, 15],
          gong: [0],
        },
        [1, 0, 0, 0, 2, 0, 1, 0, 1, 0, 3, 0, 2, 0, 3, 0],
        [1, 0, 3, 0, 2, 0, 3, 0, 1, 0, 3, 0, 2, 0, 3, 0],
        { saronSteps: [1, 2, 3, 2, 1, 0, 4, 3, 2, 1, 3, 2, 4, 0, 3, 2] },
      ),
      buildPattern(
        {
          dut: [0, 6, 8, 14],
          dang: [4, 12],
          thung: [2, 10],
          ket: [3, 7, 11, 15],
          gong: [0],
          hihat: [2, 6, 10, 14],
        },
        [1, 0, 3, 0, 2, 0, 1, 0, 1, 0, 3, 0, 2, 0, 3, 0],
        [1, 0, 3, 0, 2, 0, 3, 0, 1, 0, 3, 0, 2, 0, 3, 1],
        { saronSteps: [1, 2, 3, 4, 3, 2, 1, 2, 3, 4, 2, 1, 3, 2, 4, 1] },
      ),
    ],
  },
  {
    id: 'jaipong-angklung',
    name: 'Jaipong Angklung',
    cat: 'Sunda',
    tempo: 118,
    defaultFilter: 'jaipong',
    variations: [
      buildPattern(
        {
          jaipong_dong: [0, 8],
          jaipong_plak: [4, 12],
          jaipong_ping: [2, 6, 10, 14],
          gong: [0],
        },
        [1, 0, 0, 0, 0, 0, 2, 0, 1, 0, 0, 0, 2, 0, 0, 0],
        [1, 0, 0, 0, 2, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0],
        { useAngklung: true },
      ),
      buildPattern(
        {
          jaipong_dong: [0, 6, 8],
          jaipong_plak: [4, 12, 14],
          jaipong_ping: [2, 7, 10, 15],
          gong: [0],
        },
        [1, 0, 0, 0, 2, 0, 1, 0, 1, 0, 0, 0, 2, 0, 3, 0],
        [1, 0, 2, 0, 2, 0, 0, 0, 1, 0, 2, 0, 2, 0, 0, 0],
        { useAngklung: true },
      ),
      buildPattern(
        {
          jaipong_dong: [0, 6, 8, 13],
          jaipong_plak: [4, 10, 12, 15],
          jaipong_ping: [2, 5, 9, 14],
          gong: [0],
        },
        [1, 0, 3, 0, 2, 0, 1, 0, 1, 0, 3, 0, 2, 0, 1, 0],
        [2, 0, 1, 0, 2, 0, 1, 0, 2, 0, 1, 0, 2, 0, 1, 0],
        { useAngklung: true },
      ),
      buildPattern(
        {
          jaipong_dong: [0, 3, 8, 11],
          jaipong_plak: [4, 6, 12, 14],
          jaipong_ping: [2, 5, 7, 10, 13, 15],
          gong: [0],
        },
        [1, 0, 3, 0, 2, 0, 1, 0, 1, 0, 3, 0, 2, 0, 3, 0],
        [2, 0, 2, 0, 1, 0, 2, 0, 2, 0, 2, 0, 1, 0, 2, 0],
        { useAngklung: true },
      ),
    ],
  },
  {
    id: 'pop-studio',
    name: 'Pop Studio Groove',
    cat: 'Pop',
    tempo: 96,
    defaultFilter: 'drums',
    variations: [
      buildPattern(
        {
          kick: [0, 8],
          snare: [4, 12],
          hihat: [0, 2, 4, 6, 8, 10, 12, 14],
        },
        [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 2, 0, 0, 0, 0, 0],
        [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0],
      ),
      buildPattern(
        {
          kick: [0, 6, 8, 10],
          snare: [4, 12],
          hihat: [0, 2, 4, 6, 8, 10, 12],
          open_hihat: [14],
        },
        [1, 0, 0, 0, 0, 0, 2, 0, 1, 0, 3, 0, 0, 0, 2, 0],
        [1, 0, 0, 2, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 1, 0],
      ),
      buildPattern(
        {
          kick: [0, 6, 8, 14],
          snare: [4, 12, 15],
          hihat: [0, 2, 4, 6, 8, 10, 12],
          open_hihat: [14],
          cymbal: [0],
        },
        [1, 0, 0, 0, 2, 0, 1, 0, 1, 0, 3, 0, 2, 0, 1, 0],
        [1, 0, 2, 0, 0, 0, 1, 0, 1, 0, 2, 0, 0, 0, 1, 0],
      ),
      buildPattern(
        {
          kick: [0, 3, 6, 8, 10, 14],
          snare: [4, 12, 15],
          hihat: [0, 2, 4, 6, 8, 10, 12],
          open_hihat: [14],
          cymbal: [0, 8],
        },
        [1, 0, 3, 0, 2, 0, 1, 0, 1, 0, 3, 0, 2, 0, 3, 0],
        [1, 0, 2, 0, 1, 0, 2, 0, 1, 0, 2, 0, 1, 0, 2, 0],
      ),
    ],
  },
  {
    id: 'slow-rock',
    name: 'Slow Rock 8-Beat',
    cat: 'Ballad',
    tempo: 76,
    defaultFilter: 'drums',
    variations: [
      buildPattern(
        {
          kick: [0, 6, 8],
          snare: [4, 12],
          hihat: [0, 2, 4, 6, 8, 10, 12, 14],
        },
        [1, 0, 0, 0, 0, 0, 1, 0, 2, 0, 0, 0, 0, 0, 0, 0],
        [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
      ),
      buildPattern(
        {
          kick: [0, 6, 8, 10],
          snare: [4, 12],
          hihat: [0, 2, 4, 6, 8, 10, 12, 14],
          open_hihat: [14],
        },
        [1, 0, 0, 0, 0, 0, 2, 0, 1, 0, 3, 0, 2, 0, 0, 0],
        [1, 0, 0, 0, 2, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0],
      ),
      buildPattern(
        {
          kick: [0, 6, 8, 10, 14],
          snare: [4, 12, 15],
          hihat: [0, 2, 4, 6, 8, 10, 12],
          cymbal: [0],
          open_hihat: [14],
        },
        [1, 0, 2, 0, 0, 0, 1, 0, 1, 0, 3, 0, 2, 0, 1, 0],
        [1, 0, 2, 0, 0, 0, 2, 0, 1, 0, 2, 0, 0, 0, 2, 0],
      ),
      buildPattern(
        {
          kick: [0, 3, 6, 8, 10, 14],
          snare: [4, 12, 14, 15],
          hihat: [2, 6, 10],
          cymbal: [0, 8],
          open_hihat: [12],
        },
        [1, 0, 3, 0, 2, 0, 1, 0, 1, 0, 3, 0, 2, 0, 3, 0],
        [1, 0, 2, 0, 1, 0, 2, 0, 1, 0, 2, 0, 1, 0, 2, 0],
      ),
    ],
  },
  {
    id: 'reggae-ska',
    name: 'Reggae / Ska Groove',
    cat: 'Reggae',
    tempo: 92,
    defaultFilter: 'drums',
    variations: [
      buildPattern(
        {
          kick: [8],
          snare: [8],
          hihat: [0, 2, 4, 6, 8, 10, 12, 14],
        },
        [1, 0, 0, 0, 0, 0, 2, 0, 1, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0],
      ),
      buildPattern(
        {
          kick: [0, 8],
          snare: [8],
          hihat: [0, 2, 4, 6, 8, 10, 12],
          open_hihat: [14],
        },
        [1, 0, 0, 0, 2, 0, 0, 0, 1, 0, 3, 0, 0, 0, 2, 0],
        [0, 0, 3, 0, 0, 0, 3, 0, 0, 0, 3, 0, 0, 0, 3, 0],
      ),
      buildPattern(
        {
          kick: [0, 8, 10],
          snare: [4, 12],
          hihat: [0, 2, 4, 6, 8, 10, 12],
          open_hihat: [6, 14],
        },
        [1, 0, 0, 0, 2, 0, 1, 0, 1, 0, 3, 0, 2, 0, 1, 0],
        [0, 0, 3, 0, 0, 0, 3, 0, 0, 0, 3, 0, 0, 0, 3, 0],
      ),
      buildPattern(
        {
          kick: [0, 6, 8, 10],
          snare: [4, 12, 15],
          tak: [2, 10],
          hihat: [0, 2, 4, 8, 10, 12],
          open_hihat: [6, 14],
          cymbal: [0],
        },
        [1, 0, 3, 0, 2, 0, 1, 0, 1, 0, 3, 0, 2, 0, 3, 0],
        [0, 0, 3, 0, 0, 0, 3, 1, 0, 0, 3, 0, 0, 0, 3, 1],
      ),
    ],
  },
  {
    id: 'house-koplo',
    name: 'House / Remix Koplo',
    cat: 'Remix',
    tempo: 130,
    defaultFilter: 'all',
    variations: [
      buildPattern(
        {
          kick: [0, 4, 8, 12],
          open_hihat: [2, 6, 10, 14],
          dut: [0, 6],
          tak: [4, 12],
        },
        [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 3, 0],
        [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
      ),
      buildPattern(
        {
          kick: [0, 4, 8, 12],
          snare: [4, 12],
          open_hihat: [2, 6, 10, 14],
          dut: [0, 6, 14],
          dang: [8],
          tak: [4, 12],
        },
        [1, 0, 3, 0, 1, 0, 2, 0, 1, 0, 3, 0, 2, 0, 3, 0],
        [0, 0, 1, 0, 0, 0, 3, 0, 0, 0, 1, 0, 0, 0, 3, 0],
      ),
      buildPattern(
        {
          kick: [0, 4, 8, 12, 14],
          snare: [4, 12],
          hihat: [0, 4, 8, 12],
          open_hihat: [2, 6, 10, 14],
          dut: [0, 6, 14],
          dang: [8],
          tak: [4, 7, 12, 15],
        },
        [1, 0, 3, 1, 2, 0, 1, 0, 1, 0, 3, 1, 2, 0, 3, 0],
        [1, 0, 3, 0, 0, 0, 3, 0, 1, 0, 3, 0, 0, 0, 3, 1],
      ),
      buildPattern(
        {
          kick: [0, 4, 8, 12, 14],
          snare: [4, 12, 15],
          open_hihat: [2, 6, 10, 14],
          cymbal: [0],
          dut: [0, 6, 13, 14],
          dang: [8, 10],
          tak: [4, 7, 12, 15],
        },
        [1, 0, 3, 1, 2, 0, 3, 0, 1, 0, 3, 1, 2, 0, 3, 2],
        [1, 0, 3, 0, 1, 0, 3, 0, 1, 0, 3, 0, 1, 0, 3, 1],
      ),
    ],
  },
];

export function cloneCustomPattern(pat: CustomStylePattern): CustomStylePattern {
  return {
    drums: Array.from({ length: 16 }, (_, i) => [...(pat.drums[i] || [])]),
    bassSteps: Array.from({ length: 16 }, (_, i) => pat.bassSteps[i] ?? 0),
    chordSteps: Array.from({ length: 16 }, (_, i) => pat.chordSteps[i] ?? 0),
    saronSteps: pat.saronSteps ? Array.from({ length: 16 }, (_, i) => pat.saronSteps![i] ?? 0) : undefined,
    useAngklung: Boolean(pat.useAngklung),
  };
}

export function ensureFourVariations(def: UploadedStyleDefinition): UploadedStyleDefinition {
  const base = cloneCustomPattern(def.pattern);
  const existing = def.variations && def.variations.length >= 4 ? def.variations : null;
  const vars: CustomStylePattern[] = existing
    ? [0, 1, 2, 3].map((i) => cloneCustomPattern(existing[i]))
    : [0, 1, 2, 3].map(() => cloneCustomPattern(base));
  return {
    ...def,
    pattern: vars[0],
    variations: vars,
  };
}

export function createCustomStyleFromPreset(
  preset: RhythmPreset,
  customName?: string,
): UploadedStyleDefinition {
  const vars = preset.variations.map((v) => cloneCustomPattern(v));
  return {
    id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: customName || `Custom ${preset.name}`,
    cat: preset.cat,
    tempo: preset.tempo,
    pattern: vars[0],
    variations: vars,
  };
}
