export interface ParsedMidiNote {
  timeSec: number;
  durationSec: number;
  midi: number;
  velocity: number; // 0..1 (raw MIDI velocity)
  channel: number; // 0..15 (channel 9 = GM percussion)
  program: number; // 0..127 GM program change active on this channel
  channelGain: number; // 0..1 combined CC7 (volume) * CC11 (expression)
  pan: number; // -1..+1 from CC10
}

export type MidiChordSource = 'XF' | 'TEXT' | 'AUTO' | 'NONE';

export interface ParsedMidiChordEvent {
  timeSec: number;
  root: number; // 0..11 (C..B), or -1 for N.C.
  suffix: string; // '', 'm', '7', 'm7', 'Maj7', 'dim', 'aug', 'sus4', etc.
  bassRoot?: number; // optional slash chord bass note 0..11
  isNoChord?: boolean;
}

export interface ParsedMidiFile {
  id: string;
  name: string;
  bpm: number;
  durationSec: number;
  notes: ParsedMidiNote[];
  trackCount: number;
  chords: ParsedMidiChordEvent[];
  chordSource: MidiChordSource;
}

const MIDI_CHORD_NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

/**
 * Format a parsed MIDI chord event with live keyboard transposition applied.
 */
export function formatMidiChordEvent(ev: ParsedMidiChordEvent, transposeSemitones = 0): string {
  if (ev.isNoChord || ev.root < 0) return 'N.C.';
  const rootPc = (((ev.root + transposeSemitones) % 12) + 12) % 12;
  const base = `${MIDI_CHORD_NOTE_NAMES[rootPc]}${ev.suffix}`;
  if (ev.bassRoot !== undefined && ev.bassRoot >= 0) {
    const bassPc = (((ev.bassRoot + transposeSemitones) % 12) + 12) % 12;
    if (bassPc !== rootPc) {
      return `${base}/${MIDI_CHORD_NOTE_NAMES[bassPc]}`;
    }
  }
  return base;
}

const XF_CHORD_TYPE_SUFFIX: Record<number, string> = {
  0x00: '',
  0x01: '6',
  0x02: 'Maj7',
  0x03: 'Maj7#11',
  0x04: 'add9',
  0x05: 'Maj9',
  0x06: '6(9)',
  0x07: 'aug',
  0x08: 'm',
  0x09: 'm6',
  0x0a: 'm7',
  0x0b: 'm7b5',
  0x0c: 'm(9)',
  0x0d: 'm9',
  0x0e: 'm11',
  0x0f: 'mMaj7',
  0x10: 'mMaj9',
  0x11: 'dim',
  0x12: 'dim7',
  0x13: '7',
  0x14: '7sus4',
  0x15: '7b5',
  0x16: '9',
  0x17: '7#11',
  0x18: '13',
  0x19: '7b9',
  0x1a: '7b13',
  0x1b: '7#9',
  0x1c: 'Maj7aug',
  0x1d: '7aug',
  0x1e: '1+8',
  0x1f: '5',
  0x20: 'sus4',
  0x21: 'sus2',
};

function decodeXfRootByte(b: number): number | null {
  if (b === 0x7f) return -1;
  const letter = b & 0x0f; // 1=C, 2=D, 3=E, 4=F, 5=G, 6=A, 7=B
  if (letter < 1 || letter > 7) return null;
  const baseSemitones = [0, 0, 2, 4, 5, 7, 9, 11][letter];
  const acc = (b >> 4) & 0x0f; // 3 = natural, 4 = #, 2 = b, etc.
  const delta = acc - 3;
  if (delta < -3 || delta > 3) return null;
  return (((baseSemitones + delta) % 12) + 12) % 12;
}

function decodeYamahaXfChord(
  bytes: Uint8Array,
  start: number,
  len: number,
): Omit<ParsedMidiChordEvent, 'timeSec'> | null {
  // Yamaha XF Chord Meta-Event (0xFF 0x7F): 43 7B 01 cr ct [bn bt]
  if (len < 5 || start + 5 > bytes.length) return null;
  if (bytes[start] !== 0x43 || bytes[start + 1] !== 0x7b || bytes[start + 2] !== 0x01) {
    return null;
  }
  const cr = bytes[start + 3];
  const ct = bytes[start + 4];
  if (cr === 0x7f || ct === 0x22) {
    return { root: -1, suffix: '', isNoChord: true };
  }
  const root = decodeXfRootByte(cr);
  if (root === null || root < 0) return null;
  const suffix = XF_CHORD_TYPE_SUFFIX[ct] ?? '';
  let bassRoot: number | undefined;
  if (len >= 6 && start + 6 <= bytes.length) {
    const bn = bytes[start + 5];
    if (bn !== 0x7f) {
      const decodedBass = decodeXfRootByte(bn);
      if (decodedBass !== null && decodedBass >= 0 && decodedBass !== root) {
        bassRoot = decodedBass;
      }
    }
  }
  return { root, suffix, bassRoot };
}

const LETTER_TO_PC: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

function parseTextChordToken(raw: string): Omit<ParsedMidiChordEvent, 'timeSec'> | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 14) return null;
  if (/^\[?N\.?C\.?\]?$/i.test(trimmed)) {
    return { root: -1, suffix: '', isNoChord: true };
  }
  const match =
    /^\[?([A-G])([#b]?)(maj9|Maj9|maj7|Maj7|M7|mMaj7|m7b5|dim7|7sus4|sus4|sus2|add9|aug|dim|min7|min|maj|m7|m6|m9|m11|m|7|6|9|11|13|5)?(?:\/([A-G])([#b]?))?\]?$/.exec(
      trimmed,
    );
  if (!match) return null;

  const [, rootLetter, rootAcc, rawQuality, bassLetter, bassAcc] = match;
  let root = LETTER_TO_PC[rootLetter];
  if (rootAcc === '#') root = (root + 1) % 12;
  else if (rootAcc === 'b') root = (root + 11) % 12;

  let suffix = rawQuality ?? '';
  if (suffix === 'min') suffix = 'm';
  else if (suffix === 'min7') suffix = 'm7';
  else if (suffix === 'maj') suffix = '';
  else if (suffix === 'maj7' || suffix === 'M7') suffix = 'Maj7';
  else if (suffix === 'maj9') suffix = 'Maj9';

  let bassRoot: number | undefined;
  if (bassLetter) {
    let b = LETTER_TO_PC[bassLetter];
    if (bassAcc === '#') b = (b + 1) % 12;
    else if (bassAcc === 'b') b = (b + 11) % 12;
    if (b !== root) bassRoot = b;
  }

  return { root, suffix, bassRoot };
}

interface ChordTemplateDef {
  suffix: string;
  intervals: number[];
  bias: number;
  requireLast?: boolean;
}

const AUTO_CHORD_TEMPLATES: ChordTemplateDef[] = [
  { suffix: '', intervals: [0, 4, 7], bias: 0.06 },
  { suffix: 'm', intervals: [0, 3, 7], bias: 0.06 },
  { suffix: '7', intervals: [0, 4, 7, 10], bias: -0.015, requireLast: true },
  { suffix: 'm7', intervals: [0, 3, 7, 10], bias: -0.025, requireLast: true },
  { suffix: 'Maj7', intervals: [0, 4, 7, 11], bias: -0.035, requireLast: true },
  { suffix: 'sus4', intervals: [0, 5, 7], bias: -0.055 },
  { suffix: 'dim', intervals: [0, 3, 6], bias: -0.085 },
  { suffix: 'aug', intervals: [0, 4, 8], bias: -0.09 },
];

/**
 * Automatic harmonic chord timeline analyzer for standard GM MIDI files without XF chord tracks.
 * Weights bass & accompaniment tracks higher than passing lead melodies and smooths brief glitches.
 */
function analyzeChordsFromMidiNotes(
  notes: ParsedMidiNote[],
  bpm: number,
  durationSec: number,
): ParsedMidiChordEvent[] {
  const melodic = notes.filter((n) => n.channel !== 9 && n.program < 112);
  if (melodic.length < 4 || durationSec <= 0.4) return [];

  const beatSec = Math.max(0.28, Math.min(1.0, 60 / Math.max(55, Math.min(220, bpm))));
  const stepSec = beatSec < 0.42 ? beatSec * 2 : beatSec;
  const totalSteps = Math.min(1800, Math.ceil(durationSec / stepSec));

  interface WindowGuess {
    timeSec: number;
    root: number;
    suffix: string;
    score: number;
    secondScore: number;
  }

  const guesses: Array<WindowGuess | null> = [];
  let scanStart = 0;
  let prevRoot = -1;
  let prevSuffix = '';

  for (let s = 0; s < totalSteps; s++) {
    const winStart = s * stepSec;
    const winEnd = winStart + stepSec;
    const padStart = Math.max(0, winStart - 0.03);
    const padEnd = winEnd + 0.04;

    while (
      scanStart < melodic.length &&
      melodic[scanStart].timeSec + melodic[scanStart].durationSec < padStart
    ) {
      scanStart++;
    }

    const chroma = new Float32Array(12);
    const bassChroma = new Float32Array(12);
    let totalChroma = 0;
    let totalBass = 0;

    for (let i = scanStart; i < melodic.length; i++) {
      const n = melodic[i];
      if (n.timeSec > padEnd) break;
      const nEnd = n.timeSec + Math.max(0.08, n.durationSec);
      if (nEnd <= padStart) continue;

      const overlap = Math.max(0.04, Math.min(padEnd, nEnd) - Math.max(padStart, n.timeSec));
      const pc = ((n.midi % 12) + 12) % 12;
      const isBassProg = n.program >= 32 && n.program <= 39;
      const isLeadProg = n.program >= 72 && n.program <= 87;
      const roleWeight = isBassProg ? 1.35 : isLeadProg ? 0.42 : 1.0;
      const w = overlap * (0.4 + 0.6 * n.velocity) * Math.max(0.2, n.channelGain) * roleWeight;

      chroma[pc] += w;
      totalChroma += w;

      if (isBassProg || n.midi < 54) {
        const bw = w * (isBassProg ? 2.1 : 1.0);
        bassChroma[pc] += bw;
        totalBass += bw;
      }
    }

    if (totalChroma < 0.08) {
      guesses.push(null);
      continue;
    }

    let bestRoot = 0;
    let bestSuffix = '';
    let bestScore = -999;
    let secondScore = -999;

    for (let r = 0; r < 12; r++) {
      for (const tpl of AUTO_CHORD_TEMPLATES) {
        if (tpl.requireLast) {
          const extPc = (r + tpl.intervals[tpl.intervals.length - 1]) % 12;
          if (chroma[extPc] / totalChroma < 0.13) continue;
        }

        let inSum = 0;
        let inMask = 0;
        for (let k = 0; k < tpl.intervals.length; k++) {
          const pc = (r + tpl.intervals[k]) % 12;
          inMask |= 1 << pc;
          const mult = k === 0 ? 1.25 : k === 1 ? 1.15 : 1.0;
          inSum += chroma[pc] * mult;
        }

        let outSum = 0;
        for (let pc = 0; pc < 12; pc++) {
          if ((inMask & (1 << pc)) === 0) outSum += chroma[pc];
        }

        let score = inSum / totalChroma - (outSum / totalChroma) * 0.44 + tpl.bias;

        if (totalBass > 0.01) {
          score += (bassChroma[r] / totalBass) * 0.42;
          const fifthPc = (r + 7) % 12;
          const thirdPc = (r + (tpl.intervals[1] ?? 4)) % 12;
          score += ((bassChroma[fifthPc] + bassChroma[thirdPc]) / totalBass) * 0.08;
        }

        if (r === prevRoot && tpl.suffix === prevSuffix) {
          score += 0.1;
        }

        if (score > bestScore) {
          secondScore = bestScore;
          bestScore = score;
          bestRoot = r;
          bestSuffix = tpl.suffix;
        } else if (score > secondScore) {
          secondScore = score;
        }
      }
    }

    if (bestScore >= 0.42) {
      guesses.push({
        timeSec: winStart,
        root: bestRoot,
        suffix: bestSuffix,
        score: bestScore,
        secondScore,
      });
      prevRoot = bestRoot;
      prevSuffix = bestSuffix;
    } else {
      guesses.push(null);
    }
  }

  // Smooth isolated 1-step glitches (X - Y - X -> X - X - X when Y isn't overwhelmingly strong)
  for (let i = 1; i < guesses.length - 1; i++) {
    const prev = guesses[i - 1];
    const curr = guesses[i];
    const next = guesses[i + 1];
    if (
      prev &&
      curr &&
      next &&
      prev.root === next.root &&
      prev.suffix === next.suffix &&
      (curr.root !== prev.root || curr.suffix !== prev.suffix) &&
      curr.score - curr.secondScore < 0.25
    ) {
      guesses[i] = { ...curr, root: prev.root, suffix: prev.suffix };
    }
  }

  // Collapse consecutive identical chords into clean chord-change events
  const timeline: ParsedMidiChordEvent[] = [];
  for (const g of guesses) {
    if (!g) continue;
    const last = timeline[timeline.length - 1];
    if (last && last.root === g.root && last.suffix === g.suffix) {
      continue;
    }
    timeline.push({
      timeSec: g.timeSec,
      root: g.root,
      suffix: g.suffix,
    });
  }
  return timeline;
}

function finalizeChordTimeline(
  rawEvents: ParsedMidiChordEvent[],
  trimOffset: number,
): ParsedMidiChordEvent[] {
  if (rawEvents.length === 0) return [];
  const sorted = [...rawEvents].sort((a, b) => a.timeSec - b.timeSec);
  const shifted: ParsedMidiChordEvent[] = [];

  for (const ev of sorted) {
    const t = Math.max(0, ev.timeSec - trimOffset);
    const prev = shifted[shifted.length - 1];
    // If multiple chords occurred before trimOffset (all map to 0), keep the latest chord at t=0
    if (prev && Math.abs(t - prev.timeSec) < 0.04) {
      shifted[shifted.length - 1] = { ...ev, timeSec: t };
      continue;
    }
    if (
      prev &&
      prev.root === ev.root &&
      prev.suffix === ev.suffix &&
      prev.bassRoot === ev.bassRoot &&
      Boolean(prev.isNoChord) === Boolean(ev.isNoChord)
    ) {
      continue;
    }
    shifted.push({ ...ev, timeSec: t });
  }
  return shifted;
}

export type CustomStepDrum =
  | 'dang'
  | 'dut'
  | 'tak'
  | 'dung'
  | 'thung'
  | 'ket'
  | 'gong'
  | 'jaipong_dong'
  | 'jaipong_plak'
  | 'jaipong_ping'
  | 'kick'
  | 'snare'
  | 'hihat'
  | 'open_hihat'
  | 'cymbal';

export interface CustomStylePattern {
  drums: CustomStepDrum[][]; // length 16, each step has 0..2 balanced drum hits
  bassSteps: number[]; // length 16: 0 = rest, 1 = root, 2 = fifth, 3 = octave
  chordSteps: number[]; // length 16: 0 = rest, 1 = stab, 2 = arp/angklung, 3 = cak
  saronSteps?: number[]; // optional length 16: 0 = rest, 1..4 = chord degree
  useAngklung?: boolean;
}

export interface UploadedStyleDefinition {
  id: string;
  name: string;
  cat: string;
  tempo: number;
  pattern: CustomStylePattern; // Main A (default)
  variations?: CustomStylePattern[]; // Optional [Main A, Main B, Main C, Main D]
}

interface RawMidiEvent {
  tick: number;
  order: number;
  type:
    | 'noteOn'
    | 'noteOff'
    | 'tempo'
    | 'program'
    | 'cc'
    | 'marker'
    | 'xfChord'
    | 'textChord'
    | 'allNotesOff';
  channel?: number;
  note?: number;
  velocity?: number;
  program?: number;
  ccNum?: number;
  ccVal?: number;
  microsecondsPerBeat?: number;
  text?: string;
  chord?: Omit<ParsedMidiChordEvent, 'timeSec'>;
}

interface InternalParsedMidi {
  ticksPerBeat: number;
  bpm: number;
  trackCount: number;
  notes: ParsedMidiNote[];
  markers: Array<{ tick: number; timeSec: number; text: string }>;
  chords: ParsedMidiChordEvent[];
  chordSource: MidiChordSource;
  rawNotesWithTick: Array<{
    tick: number;
    timeSec: number;
    durationSec: number;
    midi: number;
    velocity: number;
    channel: number;
    program: number;
  }>;
}

function readUint16BE(view: DataView, offset: number): number {
  return view.getUint16(offset, false);
}

function readUint32BE(view: DataView, offset: number): number {
  return view.getUint32(offset, false);
}

function readVarLen(bytes: Uint8Array, offset: number, limit: number): { value: number; nextOffset: number } {
  let value = 0;
  let pos = offset;
  for (let i = 0; i < 4 && pos < limit; i++) {
    const b = bytes[pos++];
    value = (value << 7) | (b & 0x7f);
    if ((b & 0x80) === 0) break;
  }
  return { value, nextOffset: pos };
}

function findAsciiChunk(bytes: Uint8Array, tag: string, startFrom = 0): number {
  const t0 = tag.charCodeAt(0);
  const t1 = tag.charCodeAt(1);
  const t2 = tag.charCodeAt(2);
  const t3 = tag.charCodeAt(3);
  for (let i = startFrom; i <= bytes.length - 4; i++) {
    if (bytes[i] === t0 && bytes[i + 1] === t1 && bytes[i + 2] === t2 && bytes[i + 3] === t3) {
      return i;
    }
  }
  return -1;
}

function decodeAscii(bytes: Uint8Array, start: number, len: number): string {
  const safeEnd = Math.min(bytes.length, start + Math.max(0, len));
  let out = '';
  for (let i = start; i < safeEnd; i++) {
    const c = bytes[i];
    if (c >= 32 && c <= 126) out += String.fromCharCode(c);
  }
  return out.trim();
}

/**
 * Universal SMF (Format 0, 1, 2), RIFF-MIDI (.RMI), Karaoke (.KAR), and Yamaha SFF1/SFF2 (.STY) binary parser.
 * Accurately decodes Program Changes, CC7 Volume, CC11 Expression, CC10 Pan, CC64 Sustain Pedal,
 * multi-tempo maps, and Yamaha section markers (Main A/B/C/D).
 */
function parseMidiInternal(buffer: ArrayBuffer): InternalParsedMidi {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);

  // Locate MThd anywhere in buffer (supports .mid, .kar, .rmi RIFF-MIDI, Yamaha .sty/.prs, Casio .ac7/.ckf)
  const mthdIdx = findAsciiChunk(bytes, 'MThd', 0);
  if (mthdIdx === -1 || mthdIdx + 14 > bytes.length) {
    throw new Error('Header MIDI (MThd) tidak ditemukan pada file.');
  }

  const headerLen = Math.max(6, readUint32BE(view, mthdIdx + 4));
  const division = readUint16BE(view, mthdIdx + 12);

  // Handle both standard PPQN and SMPTE time divisions cleanly
  let ticksPerBeat = 480;
  let smpteTicksPerSec: number | null = null;
  if ((division & 0x8000) === 0) {
    ticksPerBeat = Math.max(24, division);
  } else {
    const fpsRaw = (division >> 8) & 0xff;
    const fpsSigned = fpsRaw >= 128 ? fpsRaw - 256 : fpsRaw;
    const fps = Math.abs(fpsSigned) === 29 ? 29.97 : Math.max(24, Math.abs(fpsSigned));
    const subFrames = Math.max(1, division & 0xff);
    smpteTicksPerSec = fps * subFrames;
    ticksPerBeat = Math.round(smpteTicksPerSec * 0.5);
  }

  let offset = mthdIdx + 8 + headerLen;
  const rawEvents: RawMidiEvent[] = [];
  let seqOrder = 0;
  let parsedTracks = 0;

  // Scan ALL MTrk chunks cleanly (do not trust malformed trackCount headers)
  while (offset + 8 <= bytes.length) {
    const tag = String.fromCharCode(
      bytes[offset],
      bytes[offset + 1],
      bytes[offset + 2],
      bytes[offset + 3],
    );
    const chunkLen = readUint32BE(view, offset + 4);
    const chunkStart = offset + 8;

    // Guard against corrupted/non-standard trailing chunks (like Yamaha CASM/OTSC)
    if (chunkLen > bytes.length - chunkStart + 16 && tag !== 'MTrk') {
      break;
    }
    const chunkEnd = Math.min(bytes.length, chunkStart + chunkLen);

    if (tag !== 'MTrk') {
      // Skip non-MTrk chunks cleanly (CASM, OTSC, MDB, RIFF padding, etc.)
      if (chunkLen === 0 || chunkEnd <= offset) {
        const nextTrk = findAsciiChunk(bytes, 'MTrk', offset + 4);
        if (nextTrk === -1) break;
        offset = nextTrk;
      } else {
        offset = chunkEnd;
      }
      continue;
    }

    parsedTracks++;
    let pos = chunkStart;
    let absTick = 0;
    let runningStatus = 0;

    while (pos < chunkEnd) {
      const vlq = readVarLen(bytes, pos, chunkEnd);
      absTick += vlq.value;
      pos = vlq.nextOffset;
      if (pos >= chunkEnd) break;

      let status = bytes[pos];
      if (status < 0x80) {
        if (runningStatus === 0) {
          // Skip stray data byte safely
          pos++;
          continue;
        }
        status = runningStatus;
      } else {
        pos++;
        if (status < 0xf0) runningStatus = status;
      }

      if (status === 0xff) {
        if (pos >= chunkEnd) break;
        const metaType = bytes[pos++];
        const lenInfo = readVarLen(bytes, pos, chunkEnd);
        pos = lenInfo.nextOffset;
        const metaEnd = Math.min(chunkEnd, pos + lenInfo.value);

        if (metaType === 0x51 && lenInfo.value >= 3 && pos + 3 <= chunkEnd) {
          const uspb = (bytes[pos] << 16) | (bytes[pos + 1] << 8) | bytes[pos + 2];
          if (uspb >= 120000 && uspb <= 3000000) {
            rawEvents.push({
              tick: absTick,
              order: seqOrder++,
              type: 'tempo',
              microsecondsPerBeat: uspb,
            });
          }
        } else if (metaType === 0x7f && lenInfo.value >= 5 && pos + 5 <= chunkEnd) {
          // Yamaha XF Chord Meta-Event (0x43 0x7B 0x01 cr ct [bn bt])
          const xfChord = decodeYamahaXfChord(bytes, pos, lenInfo.value);
          if (xfChord) {
            rawEvents.push({
              tick: absTick,
              order: seqOrder++,
              type: 'xfChord',
              chord: xfChord,
            });
          }
        } else if (metaType === 0x06 && lenInfo.value > 0) {
          // Section Marker (e.g. Yamaha .STY: SInt, Main A, Main B, Main C, Main D, Intro A, Fill In AA, Ending A)
          const text = decodeAscii(bytes, pos, lenInfo.value);
          if (text) {
            rawEvents.push({ tick: absTick, order: seqOrder++, type: 'marker', text });
            const maybeChord = parseTextChordToken(text);
            if (maybeChord) {
              rawEvents.push({
                tick: absTick,
                order: seqOrder++,
                type: 'textChord',
                chord: maybeChord,
              });
            }
          }
        } else if ((metaType === 0x01 || metaType === 0x05) && lenInfo.value > 0 && lenInfo.value <= 20) {
          // Text / Lyric chord symbols (e.g. "[Am7]", "G7/B", "C")
          const text = decodeAscii(bytes, pos, lenInfo.value);
          if (text) {
            const maybeChord = parseTextChordToken(text);
            if (maybeChord) {
              rawEvents.push({
                tick: absTick,
                order: seqOrder++,
                type: 'textChord',
                chord: maybeChord,
              });
            }
          }
        } else if (metaType === 0x2f) {
          // End of Track
          pos = metaEnd;
          break;
        }
        pos = metaEnd;
      } else if (status === 0xf0 || status === 0xf7) {
        const lenInfo = readVarLen(bytes, pos, chunkEnd);
        pos = Math.min(chunkEnd, lenInfo.nextOffset + lenInfo.value);
      } else if (status >= 0xf1 && status <= 0xfe) {
        // System Common / Realtime byte (rare in files)
        if (status === 0xf2) pos += 2;
        else if (status === 0xf1 || status === 0xf3) pos += 1;
      } else {
        const cmd = status & 0xf0;
        const ch = status & 0x0f;
        if (cmd === 0x90) {
          if (pos + 2 > chunkEnd) break;
          const note = bytes[pos++] & 0x7f;
          const vel = bytes[pos++] & 0x7f;
          if (vel > 0) {
            rawEvents.push({
              tick: absTick,
              order: seqOrder++,
              type: 'noteOn',
              channel: ch,
              note,
              velocity: vel,
            });
          } else {
            rawEvents.push({
              tick: absTick,
              order: seqOrder++,
              type: 'noteOff',
              channel: ch,
              note,
              velocity: 0,
            });
          }
        } else if (cmd === 0x80) {
          if (pos + 2 > chunkEnd) break;
          const note = bytes[pos++] & 0x7f;
          pos++; // release velocity
          rawEvents.push({
            tick: absTick,
            order: seqOrder++,
            type: 'noteOff',
            channel: ch,
            note,
            velocity: 0,
          });
        } else if (cmd === 0xb0) {
          if (pos + 2 > chunkEnd) break;
          const ccNum = bytes[pos++] & 0x7f;
          const ccVal = bytes[pos++] & 0x7f;
          if (ccNum === 7 || ccNum === 10 || ccNum === 11 || ccNum === 64) {
            rawEvents.push({
              tick: absTick,
              order: seqOrder++,
              type: 'cc',
              channel: ch,
              ccNum,
              ccVal,
            });
          } else if (ccNum === 120 || ccNum === 123) {
            rawEvents.push({
              tick: absTick,
              order: seqOrder++,
              type: 'allNotesOff',
              channel: ch,
            });
          }
        } else if (cmd === 0xc0) {
          if (pos + 1 > chunkEnd) break;
          const program = bytes[pos++] & 0x7f;
          rawEvents.push({
            tick: absTick,
            order: seqOrder++,
            type: 'program',
            channel: ch,
            program,
          });
        } else if (cmd === 0xa0 || cmd === 0xe0) {
          pos += 2;
        } else if (cmd === 0xd0) {
          pos += 1;
        } else {
          break;
        }
      }
    }

    offset = chunkEnd;
  }

  // Sort strictly by tick, then ensure setup events (tempo, program, cc) precede noteOn at the same tick
  const typePriority: Record<RawMidiEvent['type'], number> = {
    tempo: 0,
    marker: 1,
    xfChord: 1,
    textChord: 1,
    program: 2,
    cc: 3,
    noteOff: 4,
    allNotesOff: 5,
    noteOn: 6,
  };
  rawEvents.sort((a, b) => {
    if (a.tick !== b.tick) return a.tick - b.tick;
    if (typePriority[a.type] !== typePriority[b.type]) {
      return typePriority[a.type] - typePriority[b.type];
    }
    return a.order - b.order;
  });

  // Build accurate multi-tempo map
  const tempoChanges: Array<{ tick: number; uspb: number; timeSec: number }> = [
    { tick: 0, uspb: 500000, timeSec: 0 },
  ];
  let primaryUspb = 500000;
  let foundFirstTempo = false;

  for (const ev of rawEvents) {
    if (ev.type === 'tempo' && ev.microsecondsPerBeat) {
      if (!foundFirstTempo) {
        primaryUspb = ev.microsecondsPerBeat;
        foundFirstTempo = true;
      }
      const prev = tempoChanges[tempoChanges.length - 1];
      const dtTicks = Math.max(0, ev.tick - prev.tick);
      const dtSec = smpteTicksPerSec
        ? dtTicks / smpteTicksPerSec
        : (dtTicks / ticksPerBeat) * (prev.uspb / 1_000_000);
      if (ev.tick === prev.tick) {
        prev.uspb = ev.microsecondsPerBeat;
      } else {
        tempoChanges.push({
          tick: ev.tick,
          uspb: ev.microsecondsPerBeat,
          timeSec: prev.timeSec + dtSec,
        });
      }
    }
  }

  const tickToSec = (tick: number): number => {
    if (smpteTicksPerSec) return tick / smpteTicksPerSec;
    let seg = tempoChanges[0];
    for (let i = 1; i < tempoChanges.length; i++) {
      if (tempoChanges[i].tick <= tick) seg = tempoChanges[i];
      else break;
    }
    return seg.timeSec + ((tick - seg.tick) / ticksPerBeat) * (seg.uspb / 1_000_000);
  };

  // Channel state trackers (16 MIDI channels)
  const chProgram = new Uint8Array(16); // defaults to 0 (Acoustic Piano)
  const chVolume = new Float32Array(16).fill(100 / 127); // GM default CC7 = 100
  const chExpr = new Float32Array(16).fill(1.0); // GM default CC11 = 127
  const chPan = new Float32Array(16).fill(0); // center
  const chSustain = new Uint8Array(16); // 0 = off, 1 = on

  interface ActiveNoteEntry {
    tick: number;
    timeSec: number;
    velocity: number;
    program: number;
    channelGain: number;
    pan: number;
    releasedByKey: boolean;
  }

  const openNotes = new Map<string, ActiveNoteEntry[]>();
  const markers: Array<{ tick: number; timeSec: number; text: string }> = [];
  const xfChordsRaw: ParsedMidiChordEvent[] = [];
  const textChordsRaw: ParsedMidiChordEvent[] = [];
  const rawNotes: Array<{
    tick: number;
    timeSec: number;
    durationSec: number;
    midi: number;
    velocity: number;
    channel: number;
    program: number;
    channelGain: number;
    pan: number;
  }> = [];

  const finalizeNote = (ch: number, midi: number, entry: ActiveNoteEntry, endSec: number) => {
    // Filter out-of-range sub-audible/ultrasonic melodic pitches that cause aliasing & waste polyphony
    if (ch !== 9 && (midi < 24 || midi > 104)) return;
    if (entry.velocity < 0.06) return;
    const maxDur = ch === 9 ? 0.5 : 1.9;
    const dur = Math.max(0.055, Math.min(maxDur, endSec - entry.timeSec));
    rawNotes.push({
      tick: entry.tick,
      timeSec: entry.timeSec,
      durationSec: dur,
      midi,
      velocity: entry.velocity,
      channel: ch,
      program: entry.program,
      channelGain: entry.channelGain,
      pan: entry.pan,
    });
  };

  for (const ev of rawEvents) {
    if (ev.type === 'marker' && ev.text) {
      markers.push({ tick: ev.tick, timeSec: tickToSec(ev.tick), text: ev.text });
      continue;
    }
    if (ev.type === 'xfChord' && ev.chord) {
      xfChordsRaw.push({ timeSec: tickToSec(ev.tick), ...ev.chord });
      continue;
    }
    if (ev.type === 'textChord' && ev.chord) {
      textChordsRaw.push({ timeSec: tickToSec(ev.tick), ...ev.chord });
      continue;
    }
    if (ev.type === 'program' && ev.channel !== undefined && ev.program !== undefined) {
      chProgram[ev.channel] = ev.program;
      continue;
    }
    if (ev.type === 'cc' && ev.channel !== undefined && ev.ccNum !== undefined && ev.ccVal !== undefined) {
      const ch = ev.channel;
      if (ev.ccNum === 7) {
        chVolume[ch] = Math.max(0.08, Math.min(1.0, ev.ccVal / 127));
      } else if (ev.ccNum === 11) {
        chExpr[ch] = Math.max(0.15, Math.min(1.0, ev.ccVal / 127));
      } else if (ev.ccNum === 10) {
        chPan[ch] = Math.max(-0.75, Math.min(0.75, ((ev.ccVal - 64) / 64) * 0.75));
      } else if (ev.ccNum === 64) {
        const on = ev.ccVal >= 64 ? 1 : 0;
        const wasOn = chSustain[ch] === 1;
        chSustain[ch] = on;
        if (wasOn && !on) {
          // Release all notes that were held only by sustain pedal on this channel
          const releaseSec = tickToSec(ev.tick);
          openNotes.forEach((list, key) => {
            if (!key.startsWith(`${ch}:`)) return;
            const noteNum = parseInt(key.split(':')[1], 10);
            const stillHeld: ActiveNoteEntry[] = [];
            for (const entry of list) {
              if (entry.releasedByKey) {
                finalizeNote(ch, noteNum, entry, releaseSec);
              } else {
                stillHeld.push(entry);
              }
            }
            if (stillHeld.length > 0) openNotes.set(key, stillHeld);
            else openNotes.delete(key);
          });
        }
      }
      continue;
    }
    if (ev.type === 'allNotesOff' && ev.channel !== undefined) {
      const ch = ev.channel;
      const endSec = tickToSec(ev.tick);
      openNotes.forEach((list, key) => {
        if (!key.startsWith(`${ch}:`)) return;
        const noteNum = parseInt(key.split(':')[1], 10);
        list.forEach((entry) => finalizeNote(ch, noteNum, entry, endSec));
        openNotes.delete(key);
      });
      continue;
    }
    if (ev.type === 'noteOn' && ev.channel !== undefined && ev.note !== undefined) {
      const ch = ev.channel;
      const key = `${ch}:${ev.note}`;
      const startSec = tickToSec(ev.tick);
      const list = openNotes.get(key) || [];
      // If the same note was already sounding on this channel, close previous cleanly to avoid buildup
      if (list.length > 0) {
        const prev = list.shift()!;
        finalizeNote(ch, ev.note, prev, startSec);
      }
      // Subtle curve on channel volume so quiet tracks stay smoothly audible without blasting
      const combinedGain = Math.max(0.18, Math.min(1.0, Math.pow(chVolume[ch] * chExpr[ch], 0.72)));
      list.push({
        tick: ev.tick,
        timeSec: startSec,
        velocity: Math.max(0.14, Math.min(1.0, (ev.velocity || 90) / 127)),
        program: chProgram[ch],
        channelGain: combinedGain,
        pan: chPan[ch],
        releasedByKey: false,
      });
      openNotes.set(key, list);
    } else if (ev.type === 'noteOff' && ev.channel !== undefined && ev.note !== undefined) {
      const ch = ev.channel;
      const key = `${ch}:${ev.note}`;
      const list = openNotes.get(key);
      if (list && list.length > 0) {
        if (chSustain[ch] === 1 && ch !== 9) {
          // Hold until sustain pedal releases
          for (const entry of list) {
            if (!entry.releasedByKey) {
              entry.releasedByKey = true;
              break;
            }
          }
        } else {
          const started = list.shift()!;
          finalizeNote(ch, ev.note, started, tickToSec(ev.tick));
          if (list.length === 0) openNotes.delete(key);
        }
      }
    }
  }

  // Close any remaining unclosed notes gracefully
  openNotes.forEach((list, key) => {
    const [chStr, noteStr] = key.split(':');
    const channel = parseInt(chStr, 10);
    const midi = parseInt(noteStr, 10);
    list.forEach((started) => {
      finalizeNote(channel, midi, started, started.timeSec + 0.45);
    });
  });

  rawNotes.sort((a, b) => a.timeSec - b.timeSec || a.channel - b.channel);

  // Deduplicate exact stacked duplicate notes (common in merged SMF tracks that cause loudness spikes!)
  const deduped: typeof rawNotes = [];
  const lastHitMap = new Map<string, number>();
  for (const n of rawNotes) {
    const sig = `${n.channel}:${n.midi}`;
    const prevTime = lastHitMap.get(sig);
    if (prevTime !== undefined && Math.abs(n.timeSec - prevTime) < 0.012) {
      continue;
    }
    lastHitMap.set(sig, n.timeSec);
    deduped.push(n);
  }

  // Trim leading silence > 1.2s so uploaded MIDIs start promptly
  const firstNoteSec = deduped.length > 0 ? deduped[0].timeSec : 0;
  const trimOffset = firstNoteSec > 1.2 ? firstNoteSec - 0.15 : 0;

  const notes: ParsedMidiNote[] = deduped.map((n) => ({
    timeSec: Math.max(0, n.timeSec - trimOffset),
    durationSec: n.durationSec,
    midi: n.midi,
    velocity: n.velocity,
    channel: n.channel,
    program: n.program,
    channelGain: n.channelGain,
    pan: n.pan,
  }));

  const bpm = Math.max(55, Math.min(220, Math.round(60_000_000 / primaryUspb)));
  const totalDurationSec = notes.reduce((max, n) => Math.max(max, n.timeSec + n.durationSec), 0);

  let chords: ParsedMidiChordEvent[] = [];
  let chordSource: MidiChordSource = 'NONE';
  if (xfChordsRaw.length >= 1) {
    chords = finalizeChordTimeline(xfChordsRaw, trimOffset);
    chordSource = chords.length > 0 ? 'XF' : 'NONE';
  }
  if (chords.length < 2 && textChordsRaw.length >= 3) {
    const textTimeline = finalizeChordTimeline(textChordsRaw, trimOffset);
    if (textTimeline.length >= 2) {
      chords = textTimeline;
      chordSource = 'TEXT';
    }
  }
  if (chords.length === 0 && notes.length >= 4) {
    chords = analyzeChordsFromMidiNotes(notes, bpm, totalDurationSec);
    chordSource = chords.length > 0 ? 'AUTO' : 'NONE';
  }

  return {
    ticksPerBeat,
    bpm,
    trackCount: Math.max(1, parsedTracks),
    notes,
    markers,
    chords,
    chordSource,
    rawNotesWithTick: deduped.map((n) => ({
      tick: n.tick,
      timeSec: n.timeSec,
      durationSec: n.durationSec,
      midi: n.midi,
      velocity: n.velocity,
      channel: n.channel,
      program: n.program,
    })),
  };
}

/**
 * Full client-side Standard MIDI File parser (supports .MID, .MIDI, .KAR, .RMI, and .STY playback).
 */
export function parseStandardMidiBuffer(buffer: ArrayBuffer, fileName: string): ParsedMidiFile {
  const internal = parseMidiInternal(buffer);
  const durationSec = internal.notes.reduce(
    (max, n) => Math.max(max, n.timeSec + n.durationSec),
    0,
  );

  return {
    id: `midi-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: fileName.replace(/\.(mid|midi|kar|rmi|smf)$/i, ''),
    bpm: internal.bpm,
    durationSec: Math.max(1, durationSec),
    notes: internal.notes,
    trackCount: internal.trackCount,
    chords: internal.chords,
    chordSource: internal.chordSource,
  };
}

/**
 * Map a General MIDI drum note (Channel 10) to balanced percussion / Indonesian Kendang.
 * Separates hi-hats and cymbals cleanly from Kendang so fast hi-hat patterns NEVER blast as TAK or GONG!
 */
export function mapGmDrumToKendang(midiNote: number, preferKendang = false): CustomStepDrum {
  // Bass Drum / Kick
  if (midiNote === 35 || midiNote === 36) return preferKendang ? 'dut' : 'kick';
  // Side Stick / Rim / Hand Clap
  if (midiNote === 37 || midiNote === 39) return 'tak';
  // Acoustic / Electric Snare
  if (midiNote === 38 || midiNote === 40) return preferKendang ? 'tak' : 'snare';
  // Closed & Pedal Hi-Hat, Shaker, Cabasa, Maracas -> soft crisp hi-hat!
  if (
    midiNote === 42 ||
    midiNote === 44 ||
    midiNote === 54 ||
    midiNote === 69 ||
    midiNote === 70 ||
    midiNote === 82
  ) {
    return 'hihat';
  }
  // Open Hi-Hat
  if (midiNote === 46) return 'open_hihat';
  // Ride / Crash / Splash Cymbals -> balanced cymbal (NOT loud gong spam!)
  if (
    midiNote === 49 ||
    midiNote === 51 ||
    midiNote === 52 ||
    midiNote === 53 ||
    midiNote === 55 ||
    midiNote === 57 ||
    midiNote === 59
  ) {
    return 'cymbal';
  }
  // Low Toms / Low Conga -> Kendang DANG / DUT
  if (midiNote === 41 || midiNote === 43 || midiNote === 45 || midiNote === 64) {
    return 'dang';
  }
  // Mid/High Toms & Mid Conga -> Kendang Ciblon THUNG
  if (
    midiNote === 47 ||
    midiNote === 48 ||
    midiNote === 50 ||
    midiNote === 62 ||
    midiNote === 63 ||
    midiNote === 66
  ) {
    return 'thung';
  }
  // High Bongo / Timbale / Woodblock / Agogo -> crisp KET / Jaipong Ping
  if (midiNote === 60 || midiNote === 61 || midiNote === 65 || midiNote === 75 || midiNote === 76 || midiNote === 77) {
    return preferKendang ? 'ket' : 'jaipong_ping';
  }
  // Cowbell / Clave / Triangle -> soft hihat/ket
  return 'hihat';
}

interface GenreHints {
  isAngklung: boolean;
  isJavanese: boolean;
  isDangdut: boolean;
  isKeroncong: boolean;
  isPop: boolean;
}

function detectGenreHints(name: string): GenreHints {
  const lower = name.toLowerCase();
  const isAngklung =
    lower.includes('angklung') ||
    lower.includes('sunda') ||
    lower.includes('jaipong') ||
    lower.includes('degung') ||
    lower.includes('pongdut');
  const isJavanese =
    lower.includes('jawa') ||
    lower.includes('campur') ||
    lower.includes('saron') ||
    lower.includes('langgam') ||
    lower.includes('sragen') ||
    lower.includes('gamelan') ||
    lower.includes('wayang') ||
    lower.includes('tayub') ||
    lower.includes('jaranan') ||
    lower.includes('ambyar');
  const isDangdut =
    lower.includes('dangdut') ||
    lower.includes('koplo') ||
    lower.includes('soneta') ||
    lower.includes('kendang') ||
    lower.includes('palapa') ||
    lower.includes('monata') ||
    lower.includes('adella') ||
    lower.includes('remix') ||
    lower.includes('house') ||
    lower.includes('tarling') ||
    lower.includes('qasidah') ||
    lower.includes('gambus');
  const isKeroncong = lower.includes('keroncong') || lower.includes('kroncong') || lower.includes('stambul');
  const isPop = !isAngklung && !isJavanese && !isDangdut && !isKeroncong;
  return { isAngklung, isJavanese, isDangdut, isKeroncong, isPop };
}

/**
 * Quantize a slice of MIDI notes (one section like Main A..D) into a clean, musical,
 * groove-locked 16-step CustomStylePattern with anti-clutter density control.
 */
function buildClean16StepPattern(
  sliceNotes: InternalParsedMidi['rawNotesWithTick'],
  startTick: number,
  ticksPer16th: number,
  hints: GenreHints,
  varLevel: number,
): CustomStylePattern {
  const drums: CustomStepDrum[][] = Array.from({ length: 16 }, () => []);
  const bassSteps: number[] = Array(16).fill(0);
  const chordSteps: number[] = Array(16).fill(0);
  const saronSteps: number[] = Array(16).fill(0);

  const drumScore = Array.from({ length: 16 }, () => new Map<CustomStepDrum, number>());
  const bassScore = Array(16).fill(0);
  const bassPitchAcc = Array(16).fill(0);
  const bassPitchCnt = Array(16).fill(0);
  const chordScore = Array(16).fill(0);

  const preferKendang = hints.isDangdut || hints.isJavanese || hints.isAngklung;

  // Limit analysis to max 4 bars (64 sixteenth-steps) per section so patterns stay crisp & uncluttered
  const maxTickSpan = ticksPer16th * 64;

  for (const n of sliceNotes) {
    const relTick = n.tick - startTick;
    if (relTick < -ticksPer16th * 0.4 || relTick >= maxTickSpan) continue;
    const stepIdx = ((Math.round(relTick / ticksPer16th) % 16) + 16) % 16;

    // Yamaha .STY puts Rhythm1 on ch 8 and Rhythm2 (Main Drum) on ch 9; standard MIDI uses ch 9
    const isDrumChannel = n.channel === 9 || (n.channel === 8 && n.program === 0 && n.midi >= 27 && n.midi <= 84);
    const isBassChannel =
      !isDrumChannel && (n.channel === 10 || (n.program >= 32 && n.program <= 39) || n.midi < 48);

    if (isDrumChannel) {
      const hit = mapGmDrumToKendang(n.midi, preferKendang);
      // Avoid cymbal/gong spam on non-downbeats
      if ((hit === 'cymbal' || hit === 'gong') && stepIdx !== 0) continue;
      drumScore[stepIdx].set(hit, (drumScore[stepIdx].get(hit) || 0) + n.velocity);
    } else if (isBassChannel) {
      bassScore[stepIdx] += n.velocity;
      bassPitchAcc[stepIdx] += n.midi;
      bassPitchCnt[stepIdx] += 1;
    } else if (n.midi >= 48 && n.midi <= 88) {
      chordScore[stepIdx] += n.velocity;
    }
  }

  // 1) Pick cleanest top drum hits per step (max 2 hits/step, prioritizing primary kick/snare/kendang over hihat)
  const drumPriority = (d: CustomStepDrum): number => {
    if (d === 'dut' || d === 'kick' || d === 'jaipong_dong') return 5;
    if (d === 'tak' || d === 'snare' || d === 'jaipong_plak') return 4;
    if (d === 'dang' || d === 'thung' || d === 'dung') return 3;
    if (d === 'ket' || d === 'jaipong_ping' || d === 'open_hihat') return 2;
    return 1;
  };

  for (let i = 0; i < 16; i++) {
    const entries = Array.from(drumScore[i].entries());
    if (entries.length === 0) continue;
    entries.sort((a, b) => b[1] * drumPriority(b[0]) - a[1] * drumPriority(a[0]));

    const picked: CustomStepDrum[] = [];
    for (const [hit] of entries) {
      // Never double-stack two heavy bass drums on the same step
      const isLow = hit === 'kick' || hit === 'dut' || hit === 'dang' || hit === 'dung';
      if (isLow && picked.some((p) => p === 'kick' || p === 'dut' || p === 'dang' || p === 'dung')) {
        continue;
      }
      picked.push(hit);
      if (picked.length >= 2) break;
    }
    drums[i] = picked;
  }

  // 2) Clean rhythmic Bass thinning: keep only the strongest musical bass steps (max 6/bar, min 2-step separation)
  const maxBassScore = Math.max(...bassScore, 0);
  if (maxBassScore > 0) {
    const bassCandidates = bassScore
      .map((score, idx) => ({ idx, score, avgPitch: bassPitchCnt[idx] ? bassPitchAcc[idx] / bassPitchCnt[idx] : 40 }))
      .filter((c) => c.score >= maxBassScore * 0.32)
      .sort((a, b) => b.score - a.score);

    const chosenBass = new Set<number>();
    const avgAllBass =
      bassCandidates.reduce((acc, c) => acc + c.avgPitch, 0) / Math.max(1, bassCandidates.length);

    for (const cand of bassCandidates) {
      if (chosenBass.size >= (varLevel >= 2 ? 6 : 4)) break;
      // Avoid muddy adjacent 16th-note bass collisions
      if (chosenBass.has((cand.idx + 15) % 16) || chosenBass.has((cand.idx + 1) % 16)) continue;
      chosenBass.add(cand.idx);
      const pitchDelta = cand.avgPitch - avgAllBass;
      if (pitchDelta > 8) bassSteps[cand.idx] = 3; // octave
      else if (pitchDelta > 2.5 || (cand.idx >= 8 && cand.idx % 4 === 0)) bassSteps[cand.idx] = 2; // fifth
      else bassSteps[cand.idx] = 1; // root
    }
  }

  // 3) Clean rhythmic Chord comping thinning: max 4..8 musical chord triggers per bar (no 16th-note machine-gun!)
  const maxChordScore = Math.max(...chordScore, 0);
  if (maxChordScore > 0) {
    const chordCandidates = chordScore
      .map((score, idx) => ({ idx, score }))
      .filter((c) => c.score >= maxChordScore * 0.34)
      .sort((a, b) => b.score - a.score);

    const chosenChords = new Set<number>();
    const maxChords = varLevel === 0 ? 4 : varLevel === 1 ? 6 : 8;
    const chordMode = hints.isAngklung ? 2 : hints.isKeroncong ? 3 : 1;

    for (const cand of chordCandidates) {
      if (chosenChords.size >= maxChords) break;
      // Keep minimum 2-step separation so chords breathe smoothly
      if (chosenChords.has((cand.idx + 15) % 16) || chosenChords.has((cand.idx + 1) % 16)) continue;
      chosenChords.add(cand.idx);
      chordSteps[cand.idx] = chordMode;
    }
  }

  // Optional Javanese Saron accent for Campursari/Jawa styles
  if (hints.isJavanese) {
    const div = varLevel >= 2 ? 2 : 4;
    for (let i = 0; i < 16; i += div) {
      saronSteps[i] = ((i / div) % 3) + 1;
    }
  }

  return ensureMusicalBackbone(
    {
      drums,
      bassSteps,
      chordSteps,
      saronSteps: hints.isJavanese ? saronSteps : undefined,
      useAngklung: hints.isAngklung,
    },
    hints,
    varLevel,
  );
}

/**
 * Guarantees every extracted or fallback style has a clean, groove-locked, balanced rhythmic backbone.
 */
function ensureMusicalBackbone(
  pat: CustomStylePattern,
  hints: GenreHints,
  varLevel: number,
): CustomStylePattern {
  const drums = pat.drums.map((step) => [...step]);
  const bassSteps = [...pat.bassSteps];
  const chordSteps = [...pat.chordSteps];

  const totalDrums = drums.reduce((acc, d) => acc + d.length, 0);
  if (totalDrums < 4) {
    if (hints.isAngklung) {
      drums[0] = ['jaipong_dong'];
      drums[4] = ['jaipong_plak'];
      drums[6] = ['jaipong_dong'];
      drums[8] = ['jaipong_dong'];
      drums[10] = ['jaipong_ping'];
      drums[12] = ['jaipong_plak'];
      drums[14] = ['jaipong_ping'];
      if (varLevel >= 2) {
        drums[2] = ['jaipong_ping'];
        drums[15] = ['jaipong_plak'];
      }
    } else if (hints.isDangdut || hints.isJavanese) {
      drums[0] = ['dut', 'dang'];
      drums[2] = varLevel >= 1 ? ['thung'] : ['hihat'];
      drums[4] = ['tak'];
      drums[6] = ['dut'];
      drums[8] = ['dang'];
      drums[10] = ['thung'];
      drums[12] = ['tak'];
      drums[14] = ['dut'];
      if (varLevel >= 2) {
        drums[7] = ['tak'];
        drums[15] = ['ket'];
      }
    } else if (hints.isKeroncong) {
      drums[0] = ['dung'];
      drums[4] = ['hihat'];
      drums[8] = ['dung'];
      drums[12] = ['tak'];
      if (varLevel >= 1) drums[14] = ['hihat'];
    } else {
      // Clean Pop / Ballad / Rock kit
      drums[0] = ['kick', 'hihat'];
      drums[2] = ['hihat'];
      drums[4] = ['snare', 'hihat'];
      drums[6] = varLevel >= 1 ? ['kick', 'hihat'] : ['hihat'];
      drums[8] = ['kick', 'hihat'];
      drums[10] = varLevel >= 2 ? ['kick', 'hihat'] : ['hihat'];
      drums[12] = ['snare', 'hihat'];
      drums[14] = varLevel >= 1 ? ['open_hihat'] : ['hihat'];
    }
  }

  if (!bassSteps.some((v) => v !== 0)) {
    bassSteps[0] = 1;
    if (varLevel >= 1) bassSteps[6] = 1;
    bassSteps[8] = 2;
    if (varLevel >= 2) bassSteps[12] = 2;
    if (varLevel >= 3) bassSteps[14] = 3;
  }

  if (!chordSteps.some((v) => v !== 0)) {
    const mode = hints.isAngklung ? 2 : hints.isKeroncong ? 3 : 1;
    if (hints.isPop) {
      chordSteps[0] = 1;
      chordSteps[8] = 1;
      if (varLevel >= 1) chordSteps[6] = 1;
      if (varLevel >= 2) chordSteps[12] = 1;
    } else {
      if (hints.isAngklung) chordSteps[0] = 2;
      chordSteps[4] = mode;
      chordSteps[12] = mode;
      if (varLevel >= 1) {
        chordSteps[2] = mode;
        chordSteps[10] = mode;
      }
      if (varLevel >= 2) {
        chordSteps[6] = mode;
        chordSteps[14] = mode;
      }
    }
  }

  return {
    drums,
    bassSteps,
    chordSteps,
    saronSteps: pat.saronSteps,
    useAngklung: pat.useAngklung,
  };
}

/**
 * Universal Style Parser:
 * Supports Yamaha SFF1/SFF2 (.STY/.PRS/.BCS/.SST/.PCS/.FPS/.TUS), Korg (.SET/.STY),
 * Roland (.STL), Casio (.CKF/.AC7), Ketron (.PAT), Standard MIDI-as-Style (.MID), and .JSON styles!
 */
export async function parseUploadedStyleFile(file: File): Promise<UploadedStyleDefinition> {
  const extMatch = file.name.match(/\.([^.]+)$/);
  const extLabel = extMatch ? `.${extMatch[1].toUpperCase()}` : '.STY';
  const cleanName = file.name.replace(/\.[^.]+$/, '');
  const hints = detectGenreHints(cleanName);

  // 1) JSON custom style format
  if (/\.json$/i.test(file.name)) {
    const text = await file.text();
    const data = JSON.parse(text) as Partial<{
      name: string;
      cat: string;
      tempo: number;
      pattern: Partial<CustomStylePattern>;
      variations: Partial<CustomStylePattern>[];
    }>;

    const normalizeJsonPattern = (rawPat?: Partial<CustomStylePattern>, varLevel = 0): CustomStylePattern => {
      const drums: CustomStepDrum[][] = Array.from({ length: 16 }, (_, i) => {
        const provided = rawPat?.drums?.[i];
        return Array.isArray(provided) ? provided.slice(0, 2) : [];
      });
      const bassSteps =
        Array.isArray(rawPat?.bassSteps) && rawPat.bassSteps.length === 16
          ? rawPat.bassSteps
          : Array(16).fill(0);
      const chordSteps =
        Array.isArray(rawPat?.chordSteps) && rawPat.chordSteps.length === 16
          ? rawPat.chordSteps
          : Array(16).fill(0);
      return ensureMusicalBackbone(
        {
          drums,
          bassSteps,
          chordSteps,
          saronSteps: rawPat?.saronSteps,
          useAngklung: Boolean(rawPat?.useAngklung ?? hints.isAngklung),
        },
        hints,
        varLevel,
      );
    };

    const mainA = normalizeJsonPattern(data.pattern, 0);
    const variations =
      Array.isArray(data.variations) && data.variations.length > 0
        ? [0, 1, 2, 3].map((v) => normalizeJsonPattern(data.variations?.[v] || data.pattern, v))
        : undefined;

    return {
      id: `user-style-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: data.name?.trim() || cleanName,
      cat: (data.cat?.trim() || 'USER STYLE').toUpperCase(),
      tempo: Math.max(55, Math.min(220, Number(data.tempo) || 124)),
      pattern: mainA,
      variations,
    };
  }

  // 2) Binary Style files (Yamaha .STY/.PRS/.SST, Korg, Roland, Casio, MIDI-based styles)
  const buffer = await file.arrayBuffer();
  let tempo = hints.isAngklung ? 118 : hints.isJavanese ? 124 : hints.isDangdut ? 136 : hints.isKeroncong ? 92 : 112;
  let variations: CustomStylePattern[] | null = null;

  try {
    const parsed = parseMidiInternal(buffer);
    tempo = parsed.bpm;
    const ticksPer16th = Math.max(6, parsed.ticksPerBeat / 4);
    const notes = parsed.rawNotesWithTick;

    // A) Try extracting REAL Yamaha SFF1/SFF2 Main A, Main B, Main C, Main D sections via Meta Markers!
    const mainMarkers: Array<{ varIdx: number; startTick: number; endTick: number }> = [];
    const sortedMarkers = [...parsed.markers].sort((a, b) => a.tick - b.tick);

    for (let i = 0; i < sortedMarkers.length; i++) {
      const m = sortedMarkers[i];
      const match = m.text.match(/main\s*([a-d1-4])/i);
      if (match) {
        const key = match[1].toUpperCase();
        const varIdx =
          key === 'A' || key === '1'
            ? 0
            : key === 'B' || key === '2'
              ? 1
              : key === 'C' || key === '3'
                ? 2
                : 3;
        const nextTick =
          i + 1 < sortedMarkers.length
            ? sortedMarkers[i + 1].tick
            : m.tick + Math.round(ticksPer16th * 64);
        if (!mainMarkers.some((mm) => mm.varIdx === varIdx)) {
          mainMarkers.push({ varIdx, startTick: m.tick, endTick: nextTick });
        }
      }
    }

    if (mainMarkers.length > 0) {
      const extractedByVar = new Map<number, CustomStylePattern>();
      for (const sec of mainMarkers) {
        const slice = notes.filter((n) => n.tick >= sec.startTick && n.tick < sec.endTick);
        extractedByVar.set(
          sec.varIdx,
          buildClean16StepPattern(slice, sec.startTick, ticksPer16th, hints, sec.varIdx),
        );
      }
      const fallbackBase = extractedByVar.get(0) || Array.from(extractedByVar.values())[0];
      variations = [0, 1, 2, 3].map((v) => extractedByVar.get(v) || fallbackBase);
    } else if (notes.length > 0) {
      // B) Non-Yamaha SMF/MIDI/Casio/Korg embedded MIDI: locate the richest active 2-bar rhythmic section (skipping silent/sparse intros)
      const barTicks = ticksPer16th * 16;
      const firstTick = notes[0].tick;
      const lastTick = notes[notes.length - 1].tick;
      const totalBars = Math.max(1, Math.min(32, Math.ceil((lastTick - firstTick) / barTicks)));

      let bestBar = 0;
      let bestScore = -1;
      for (let b = 0; b < totalBars; b++) {
        const bStart = firstTick + b * barTicks;
        const bEnd = bStart + barTicks * 2;
        let score = 0;
        for (const n of notes) {
          if (n.tick >= bStart && n.tick < bEnd) {
            score += n.channel === 9 ? 3 : 1;
          }
        }
        if (score > bestScore) {
          bestScore = score;
          bestBar = b;
        }
      }

      const anchorTick = firstTick + bestBar * barTicks;
      const baseSlice = notes.filter((n) => n.tick >= anchorTick && n.tick < anchorTick + barTicks * 4);
      variations = [0, 1, 2, 3].map((v) =>
        buildClean16StepPattern(baseSlice, anchorTick, ticksPer16th, hints, v),
      );
    }
  } catch {
    // C) Proprietary / encrypted non-SMF style format (e.g. Korg PA .STY/.SET, Roland .STL):
    // Build a musical 4-variation groove cleanly matched to the style name & genre!
    variations = null;
  }

  if (!variations) {
    const emptyBase: CustomStylePattern = {
      drums: Array.from({ length: 16 }, () => []),
      bassSteps: Array(16).fill(0),
      chordSteps: Array(16).fill(0),
      saronSteps: hints.isJavanese ? Array.from({ length: 16 }, (_, i) => (i % 4 === 0 ? ((i / 4) % 3) + 1 : 0)) : undefined,
      useAngklung: hints.isAngklung,
    };
    variations = [0, 1, 2, 3].map((v) => ensureMusicalBackbone(emptyBase, hints, v));
  }

  return {
    id: `user-style-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    cat: `USER STYLE (${extLabel})`,
    tempo,
    pattern: variations[0],
    variations,
  };
}
