export type GrooveType =
  | 'koplo'
  | 'dangdut'
  | 'campursari'
  | 'langgam'
  | 'keroncong'
  | 'angklung'
  | 'ambyar'
  | 'pop'
  | 'campursari_cong'
  | 'campursari_tayub'
  | 'keroncong_stambul'
  | 'keroncong_modern'
  | 'koplo_pantura'
  | 'koplo_kempul'
  | 'dangdut_remix'
  | 'dangdut_melayu'
  | 'pop_upbeat'
  | 'pop_akustik'
  | 'pop_slowrock'
  | 'custom';

export interface StyleItem {
  id: string;
  name: string;
  cat: string;
  tempo: number;
  groove: GrooveType;
}

export type VoiceSynthType =
  | 'flute'
  | 'saxophone'
  | 'saron'
  | 'bonang'
  | 'siter'
  | 'rebab'
  | 'angklung'
  | 'pluck_high'
  | 'pluck_mid'
  | 'piano'
  | 'epiano'
  | 'strings'
  | 'brass'
  | 'lead'
  | 'perc';

export interface VoiceItem {
  id: string;
  name: string;
  short: string;
  cat: string;
  type: VoiceSynthType;
}

export interface SongbookItem {
  title: string;
  styleIdx: number;
  voiceIdx: number;
  tempo: number;
  chord: string;
}

export interface RegistrationSlot {
  styleIdx: number;
  voiceIdx: number;
  tempo: number;
  transpose: number;
  reverbOn: boolean;
  melodyOctave: number;
  dualVoiceOn?: boolean;
  voice2Idx?: number;
  leftVoiceOn?: boolean;
}

export type ChordType =
  | 'Major'
  | 'Minor'
  | '7th'
  | 'Min7'
  | 'Maj7'
  | 'Sus4'
  | 'Dim'
  | 'Aug';
export type SectionType = 'MAIN' | 'INTRO' | 'FILL' | 'BREAK' | 'ENDING';
export type LcdTab = 'HOME' | 'STYLE' | 'VOICE' | 'SONG' | 'CHORD';
export type KeyboardMode = 'DUAL' | 'SPLIT';
export type FingeringMode = 'SINGLE' | 'MULTI';
export type KeyZone = 'CHORD' | 'MELODY';

export interface PendingSection {
  type: SectionType;
  mainVar?: number;
  subVar?: number;
  fillType?: number;
}

export const STYLES: StyleItem[] = [
  { id: 'koplo', name: 'Koplo Jaranan Pro', cat: 'DANGDUT KOPLO', tempo: 142, groove: 'koplo' },
  { id: 'dangdut', name: 'Dangdut Klasik Soneta', cat: 'DANGDUT', tempo: 126, groove: 'dangdut' },
  { id: 'campursari', name: 'Campursari Sragenan', cat: 'CAMPURSARI', tempo: 112, groove: 'campursari' },
  { id: 'langgam', name: 'Langgam Jawa Pelog', cat: 'CAMPURSARI', tempo: 86, groove: 'langgam' },
  { id: 'keroncong', name: 'Keroncong Asli Cak-Cuk', cat: 'KERONCONG', tempo: 82, groove: 'keroncong' },
  { id: 'angklung', name: 'Angklung & Jaipong Sunda', cat: 'SUNDA TRADISI', tempo: 118, groove: 'angklung' },
  { id: 'ambyar', name: 'Campursari Koplo Ambyar', cat: 'CAMPURSARI', tempo: 134, groove: 'ambyar' },
  { id: 'popindo', name: 'Pop Indonesia Ballad', cat: 'POP INDONESIA', tempo: 96, groove: 'pop' },
  { id: 'campursari_cong', name: 'Campursari Congdut', cat: 'CAMPURSARI', tempo: 102, groove: 'campursari_cong' },
  { id: 'campursari_tayub', name: 'Campursari Tayub Gending', cat: 'CAMPURSARI', tempo: 116, groove: 'campursari_tayub' },
  { id: 'keroncong_stambul', name: 'Keroncong Stambul Klasik', cat: 'KERONCONG', tempo: 74, groove: 'keroncong_stambul' },
  { id: 'keroncong_modern', name: 'Keroncong Modern Bossa', cat: 'KERONCONG', tempo: 98, groove: 'keroncong_modern' },
  { id: 'koplo_pantura', name: 'Dangdut Koplo Pantura', cat: 'DANGDUT KOPLO', tempo: 148, groove: 'koplo_pantura' },
  { id: 'koplo_kempul', name: 'Koplo Kendang Kempul', cat: 'DANGDUT KOPLO', tempo: 138, groove: 'koplo_kempul' },
  { id: 'dangdut_remix', name: 'Dangdut Remix Organ', cat: 'DANGDUT', tempo: 132, groove: 'dangdut_remix' },
  { id: 'dangdut_melayu', name: 'Dangdut Melayu Slow', cat: 'DANGDUT', tempo: 106, groove: 'dangdut_melayu' },
  { id: 'pop_upbeat', name: 'Pop Indonesia Upbeat', cat: 'POP INDONESIA', tempo: 122, groove: 'pop_upbeat' },
  { id: 'pop_akustik', name: 'Pop Indonesia Akustik', cat: 'POP INDONESIA', tempo: 104, groove: 'pop_akustik' },
  { id: 'pop_slowrock', name: 'Pop Slow Rock 90an', cat: 'POP INDONESIA', tempo: 78, groove: 'pop_slowrock' },
];

export const VOICES: VoiceItem[] = [
  { id: 'suling', name: 'Suling Bambu Nusantara', short: 'Suling', cat: 'ETNIK', type: 'flute' },
  { id: 'saxophone', name: 'Tenor Saxophone Expressive', short: 'Saxophone', cat: 'BRASS/REED', type: 'saxophone' },
  { id: 'saron', name: 'Saron Barung Jawa', short: 'Saron', cat: 'GAMELAN', type: 'saron' },
  { id: 'bonang', name: 'Bonang Penerus Jawa', short: 'Bonang', cat: 'GAMELAN', type: 'bonang' },
  { id: 'siter', name: 'Siter Kecapi Jawa', short: 'Siter', cat: 'GAMELAN', type: 'siter' },
  { id: 'rebab', name: 'Rebab Gesek Jawa', short: 'Rebab', cat: 'GAMELAN', type: 'rebab' },
  { id: 'angklung', name: 'Angklung Sunda Tremolo', short: 'Angklung', cat: 'ETNIK', type: 'angklung' },
  { id: 'cak', name: 'Gitar Cak Keroncong', short: 'Cak', cat: 'KERONCONG', type: 'pluck_high' },
  { id: 'cuk', name: 'Gitar Cuk Keroncong', short: 'Cuk', cat: 'KERONCONG', type: 'pluck_mid' },
  { id: 'piano', name: 'Concert Grand Piano', short: 'Piano', cat: 'PIANO', type: 'piano' },
  { id: 'epiano', name: 'DX7 Sweet E.Piano', short: 'E.Piano', cat: 'E.PIANO', type: 'epiano' },
  { id: 'strings', name: 'Live! Symphony Strings', short: 'Strings', cat: 'STRINGS', type: 'strings' },
  { id: 'brass', name: 'Dynamic Brass Section', short: 'Brass', cat: 'BRASS', type: 'brass' },
  { id: 'lead', name: 'Saw Synth Lead Koplo', short: 'Lead', cat: 'SYNTH', type: 'lead' },
  { id: 'kendang', name: 'Kendang & Ketipung Solo', short: 'Kendang', cat: 'PERKUSI', type: 'perc' },
];

export const SONGBOOK: SongbookItem[] = [
  { title: 'Ojo Dibandingke — Koplo', styleIdx: 0, voiceIdx: 3, tempo: 140, chord: 'F' },
  { title: 'Begadang — Dangdut Soneta', styleIdx: 1, voiceIdx: 0, tempo: 126, chord: 'D' },
  { title: 'Sewu Kutho — Didi Kempot', styleIdx: 2, voiceIdx: 2, tempo: 110, chord: 'C' },
  { title: 'Caping Gunung — Langgam', styleIdx: 3, voiceIdx: 5, tempo: 84, chord: 'G' },
  { title: 'Bengawan Solo — Keroncong', styleIdx: 4, voiceIdx: 7, tempo: 80, chord: 'C' },
  { title: 'Es Lilin — Angklung Sunda', styleIdx: 5, voiceIdx: 6, tempo: 118, chord: 'C' },
  { title: 'Pamer Bojo — Koplo Ambyar', styleIdx: 6, voiceIdx: 2, tempo: 134, chord: 'C' },
  { title: 'Kangen — Dewa 19 (Pop)', styleIdx: 7, voiceIdx: 1, tempo: 94, chord: 'G' },
  { title: 'Stasiun Balapan — Congdut', styleIdx: 8, voiceIdx: 0, tempo: 104, chord: 'G' },
  { title: 'Sepasang Mata Bola — Stambul', styleIdx: 10, voiceIdx: 0, tempo: 74, chord: 'C' },
  { title: 'Rungkad — Koplo Pantura', styleIdx: 12, voiceIdx: 13, tempo: 148, chord: 'Am' },
  { title: 'Mawar Ditangan — Melayu Slow', styleIdx: 15, voiceIdx: 0, tempo: 106, chord: 'Dm' },
  { title: 'Separuh Aku — Pop Upbeat', styleIdx: 16, voiceIdx: 9, tempo: 122, chord: 'G' },
  { title: 'Bintang Kehidupan — Slow Rock', styleIdx: 18, voiceIdx: 11, tempo: 78, chord: 'Am' },
];

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

export const CHORD_KEY_MAP: Record<string, number> = {
  KeyQ: 36,
  KeyW: 38,
  KeyE: 40,
  KeyR: 41,
  KeyT: 43,
  KeyY: 45,
  KeyU: 47,
  KeyI: 48,
  KeyO: 50,
  KeyP: 52,
  BracketLeft: 53,
  BracketRight: 55,
  Backslash: 57,
  Digit2: 37,
  Digit3: 39,
  Digit5: 42,
  Digit6: 44,
  Digit7: 46,
  Digit9: 49,
  Digit0: 51,
  Equal: 54,
  Backspace: 56,
};

export const MELODY_KEY_MAP: Record<string, number> = {
  KeyZ: 60,
  KeyX: 62,
  KeyC: 64,
  KeyV: 65,
  KeyB: 67,
  KeyN: 69,
  KeyM: 71,
  Comma: 72,
  Period: 74,
  Slash: 76,
  ShiftRight: 77,
  KeyS: 61,
  KeyD: 63,
  KeyG: 66,
  KeyH: 68,
  KeyJ: 70,
  KeyL: 73,
  Semicolon: 75,
  Quote: 78,
};

export const CODE_TO_LABEL: Record<string, string> = {
  KeyQ: 'Q',
  KeyW: 'W',
  KeyE: 'E',
  KeyR: 'R',
  KeyT: 'T',
  KeyY: 'Y',
  KeyU: 'U',
  KeyI: 'I',
  KeyO: 'O',
  KeyP: 'P',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Digit2: '2',
  Digit3: '3',
  Digit5: '5',
  Digit6: '6',
  Digit7: '7',
  Digit9: '9',
  Digit0: '0',
  Equal: '=',
  Backspace: 'BK',
  KeyZ: 'Z',
  KeyX: 'X',
  KeyC: 'C',
  KeyV: 'V',
  KeyB: 'B',
  KeyN: 'N',
  KeyM: 'M',
  Comma: ',',
  Period: '.',
  Slash: '/',
  ShiftRight: 'SH',
  KeyS: 'S',
  KeyD: 'D',
  KeyG: 'G',
  KeyH: 'H',
  KeyJ: 'J',
  KeyL: 'L',
  Semicolon: ';',
  Quote: "'",
};

export function getShortcutLabelForMidi(midi: number, zone: KeyZone): string {
  const map = zone === 'CHORD' ? CHORD_KEY_MAP : MELODY_KEY_MAP;
  for (const [code, m] of Object.entries(map)) {
    if (m === midi) return CODE_TO_LABEL[code] || '';
  }
  return '';
}

export function isBlackMidi(midi: number): boolean {
  return [1, 3, 6, 8, 10].includes(midi % 12);
}

export function formatMidiName(midi: number): string {
  return `${NOTE_NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;
}
