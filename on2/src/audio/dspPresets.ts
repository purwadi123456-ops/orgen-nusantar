export type ReverbRoomMode = 'room' | 'stage' | 'hall' | 'cathedral';
export type DspTargetBus = 'melody' | 'master';

export interface EqBandSpec {
  id: string;
  freq: number;
  label: string;
  type: BiquadFilterType;
  q: number;
}

export const EQ_BAND_SPECS: readonly EqBandSpec[] = [
  { id: 'b60', freq: 60, label: '60', type: 'lowshelf', q: 0.7 },
  { id: 'b150', freq: 150, label: '150', type: 'peaking', q: 1.1 },
  { id: 'b400', freq: 400, label: '400', type: 'peaking', q: 1.1 },
  { id: 'b1k', freq: 1000, label: '1K', type: 'peaking', q: 1.1 },
  { id: 'b2k5', freq: 2500, label: '2.5K', type: 'peaking', q: 1.1 },
  { id: 'b6k', freq: 6000, label: '6K', type: 'peaking', q: 1.1 },
  { id: 'b12k', freq: 12000, label: '12K', type: 'highshelf', q: 0.7 },
] as const;

export interface EqPreset {
  id: string;
  name: string;
  gains: [number, number, number, number, number, number, number];
}

export const EQ_PRESETS: readonly EqPreset[] = [
  { id: 'flat', name: 'Flat (Netral)', gains: [0, 0, 0, 0, 0, 0, 0] },
  { id: 'dangdut', name: 'Dangdut / Koplo', gains: [5, 3.5, -1, 2.5, 3, 3.5, 2.5] },
  { id: 'orgen', name: 'Orgen Panggung', gains: [3, 1.5, 0, 2, 3.5, 4, 3] },
  { id: 'campursari', name: 'Campursari / Gamelan', gains: [2, 1, 2, 1.5, 2, 1, 2.5] },
  { id: 'ballad', name: 'Pop Ballad', gains: [2.5, 1, -0.5, 1, 2, 3, 3.5] },
  { id: 'bass', name: 'Bass Boost', gains: [7, 5, 1.5, 0, 0, 1, 1] },
  { id: 'vocal', name: 'Vocal / Karaoke', gains: [-2, -1, 1.5, 4, 3, 1.5, 1] },
  { id: 'bright', name: 'Bright / Air', gains: [0, 0, -1, 1, 3, 5, 6] },
];

export interface DspProcessorState {
  eqEnabled: boolean;
  eqPresetId: string;
  eqBands: [number, number, number, number, number, number, number];
  dspEnabled: boolean;
  dspTarget: DspTargetBus;
  reverb: {
    enabled: boolean;
    mode: ReverbRoomMode;
    mix: number; // 0..100
    decay: number; // 0.4..3.2 seconds
  };
  delay: {
    enabled: boolean;
    timeMs: number; // 80..650 ms
    feedback: number; // 0..70 %
    mix: number; // 0..100 %
  };
  chorus: {
    enabled: boolean;
    rateHz: number; // 0.3..5.0 Hz
    depth: number; // 0..100 %
    mix: number; // 0..100 %
  };
  drive: {
    enabled: boolean;
    amount: number; // 0..100 %
  };
  compressor: {
    threshold: number; // -24..-4 dB
    ratio: number; // 2..10
  };
}

export const DEFAULT_DSP_STATE: DspProcessorState = {
  eqEnabled: true,
  eqPresetId: 'flat',
  eqBands: [0, 0, 0, 0, 0, 0, 0],
  dspEnabled: true,
  dspTarget: 'melody',
  reverb: {
    enabled: true,
    mode: 'hall',
    mix: 42,
    decay: 1.5,
  },
  delay: {
    enabled: false,
    timeMs: 320,
    feedback: 32,
    mix: 28,
  },
  chorus: {
    enabled: false,
    rateHz: 1.4,
    depth: 45,
    mix: 35,
  },
  drive: {
    enabled: false,
    amount: 24,
  },
  compressor: {
    threshold: -10,
    ratio: 4,
  },
};

export interface DspScenePreset {
  id: string;
  name: string;
  patch: Partial<
    Pick<DspProcessorState, 'dspEnabled' | 'dspTarget' | 'reverb' | 'delay' | 'chorus' | 'drive' | 'compressor'>
  >;
}

export const DSP_SCENE_PRESETS: readonly DspScenePreset[] = [
  {
    id: 'clean',
    name: 'Studio Clean',
    patch: {
      dspEnabled: true,
      dspTarget: 'melody',
      reverb: { enabled: true, mode: 'room', mix: 25, decay: 0.8 },
      delay: { enabled: false, timeMs: 280, feedback: 24, mix: 20 },
      chorus: { enabled: false, rateHz: 1.2, depth: 35, mix: 25 },
      drive: { enabled: false, amount: 15 },
      compressor: { threshold: -10, ratio: 4 },
    },
  },
  {
    id: 'stage-dangdut',
    name: 'Panggung Dangdut',
    patch: {
      dspEnabled: true,
      dspTarget: 'melody',
      reverb: { enabled: true, mode: 'stage', mix: 45, decay: 1.25 },
      delay: { enabled: true, timeMs: 340, feedback: 34, mix: 30 },
      chorus: { enabled: true, rateHz: 1.1, depth: 38, mix: 24 },
      drive: { enabled: false, amount: 20 },
      compressor: { threshold: -12, ratio: 5 },
    },
  },
  {
    id: 'concert-hall',
    name: 'Concert Hall',
    patch: {
      dspEnabled: true,
      dspTarget: 'melody',
      reverb: { enabled: true, mode: 'hall', mix: 58, decay: 1.9 },
      delay: { enabled: false, timeMs: 380, feedback: 28, mix: 22 },
      chorus: { enabled: true, rateHz: 0.8, depth: 50, mix: 32 },
      drive: { enabled: false, amount: 12 },
      compressor: { threshold: -10, ratio: 3.5 },
    },
  },
  {
    id: 'ambient-pad',
    name: 'Ambient Cathedral',
    patch: {
      dspEnabled: true,
      dspTarget: 'melody',
      reverb: { enabled: true, mode: 'cathedral', mix: 74, decay: 2.8 },
      delay: { enabled: true, timeMs: 440, feedback: 46, mix: 38 },
      chorus: { enabled: true, rateHz: 0.65, depth: 68, mix: 48 },
      drive: { enabled: false, amount: 10 },
      compressor: { threshold: -11, ratio: 3 },
    },
  },
  {
    id: 'vintage-organ',
    name: 'Vintage Warmth',
    patch: {
      dspEnabled: true,
      dspTarget: 'melody',
      reverb: { enabled: true, mode: 'stage', mix: 36, decay: 1.1 },
      delay: { enabled: false, timeMs: 240, feedback: 22, mix: 18 },
      chorus: { enabled: true, rateHz: 3.2, depth: 62, mix: 46 },
      drive: { enabled: true, amount: 42 },
      compressor: { threshold: -14, ratio: 5.5 },
    },
  },
];

export function sanitizeDspState(raw: unknown): DspProcessorState {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_DSP_STATE,
      eqBands: [...DEFAULT_DSP_STATE.eqBands] as [number, number, number, number, number, number, number],
      reverb: { ...DEFAULT_DSP_STATE.reverb },
      delay: { ...DEFAULT_DSP_STATE.delay },
      chorus: { ...DEFAULT_DSP_STATE.chorus },
      drive: { ...DEFAULT_DSP_STATE.drive },
      compressor: { ...DEFAULT_DSP_STATE.compressor },
    };
  }
  const obj = raw as Partial<DspProcessorState>;
  const clampNum = (v: unknown, min: number, max: number, fb: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fb;

  const rawBands = Array.isArray(obj.eqBands) ? obj.eqBands : [];
  const eqBands = EQ_BAND_SPECS.map((_, idx) =>
    Math.round(clampNum(rawBands[idx], -12, 12, 0) * 2) / 2,
  ) as [number, number, number, number, number, number, number];

  const modeRaw = obj.reverb?.mode;
  const mode: ReverbRoomMode =
    modeRaw === 'room' || modeRaw === 'stage' || modeRaw === 'hall' || modeRaw === 'cathedral'
      ? modeRaw
      : DEFAULT_DSP_STATE.reverb.mode;

  return {
    eqEnabled: typeof obj.eqEnabled === 'boolean' ? obj.eqEnabled : DEFAULT_DSP_STATE.eqEnabled,
    eqPresetId: typeof obj.eqPresetId === 'string' ? obj.eqPresetId : DEFAULT_DSP_STATE.eqPresetId,
    eqBands,
    dspEnabled: typeof obj.dspEnabled === 'boolean' ? obj.dspEnabled : DEFAULT_DSP_STATE.dspEnabled,
    dspTarget: obj.dspTarget === 'master' ? 'master' : 'melody',
    reverb: {
      enabled:
        typeof obj.reverb?.enabled === 'boolean' ? obj.reverb.enabled : DEFAULT_DSP_STATE.reverb.enabled,
      mode,
      mix: Math.round(clampNum(obj.reverb?.mix, 0, 100, DEFAULT_DSP_STATE.reverb.mix)),
      decay: Math.round(clampNum(obj.reverb?.decay, 0.4, 3.2, DEFAULT_DSP_STATE.reverb.decay) * 10) / 10,
    },
    delay: {
      enabled:
        typeof obj.delay?.enabled === 'boolean' ? obj.delay.enabled : DEFAULT_DSP_STATE.delay.enabled,
      timeMs: Math.round(clampNum(obj.delay?.timeMs, 80, 650, DEFAULT_DSP_STATE.delay.timeMs)),
      feedback: Math.round(clampNum(obj.delay?.feedback, 0, 70, DEFAULT_DSP_STATE.delay.feedback)),
      mix: Math.round(clampNum(obj.delay?.mix, 0, 100, DEFAULT_DSP_STATE.delay.mix)),
    },
    chorus: {
      enabled:
        typeof obj.chorus?.enabled === 'boolean' ? obj.chorus.enabled : DEFAULT_DSP_STATE.chorus.enabled,
      rateHz: Math.round(clampNum(obj.chorus?.rateHz, 0.3, 5.0, DEFAULT_DSP_STATE.chorus.rateHz) * 10) / 10,
      depth: Math.round(clampNum(obj.chorus?.depth, 0, 100, DEFAULT_DSP_STATE.chorus.depth)),
      mix: Math.round(clampNum(obj.chorus?.mix, 0, 100, DEFAULT_DSP_STATE.chorus.mix)),
    },
    drive: {
      enabled:
        typeof obj.drive?.enabled === 'boolean' ? obj.drive.enabled : DEFAULT_DSP_STATE.drive.enabled,
      amount: Math.round(clampNum(obj.drive?.amount, 0, 100, DEFAULT_DSP_STATE.drive.amount)),
    },
    compressor: {
      threshold: Math.round(
        clampNum(obj.compressor?.threshold, -24, -4, DEFAULT_DSP_STATE.compressor.threshold),
      ),
      ratio: Math.round(clampNum(obj.compressor?.ratio, 2, 10, DEFAULT_DSP_STATE.compressor.ratio) * 2) / 2,
    },
  };
}
