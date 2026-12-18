import { ChordType, NOTE_NAMES } from './workstationData';

export type ChordBookCategory = 'POP' | 'JAWA';

export type ChordSectionKind =
  | 'INTRO'
  | 'BAIT'
  | 'PRE_REFF'
  | 'REFF'
  | 'INTERLUDE'
  | 'BRIDGE'
  | 'ENDING';

export interface ChordBookSection {
  kind: ChordSectionKind;
  title: string;
  /**
   * Each line uses bracketed chord tokens directly before the syllable where the chord changes,
   * e.g. "[C]Gambang suling nguman[G]dhang swarane".
   * Instrumental lines (Intro / Interlude / Ending) contain chords and optional bar notes.
   */
  lines: string[];
  instrumental?: boolean;
}

export interface ChordBookSong {
  id: string;
  title: string;
  subtitle: string;
  category: ChordBookCategory;
  keySignature: string;
  tempo: number;
  styleIdx: number;
  voiceIdx: number;
  startingChord: string;
  chordPalette: string[];
  sections: ChordBookSection[];
}

export interface ParsedChordSegment {
  chord?: string;
  text: string;
}

const FLAT_TO_SHARP: Record<string, string> = {
  Db: 'C#',
  Eb: 'D#',
  Gb: 'F#',
  Ab: 'G#',
  Bb: 'A#',
};

export function parseSimpleChordSymbol(
  rawSymbol: string,
): { root: number; type: ChordType; label: string } | null {
  const clean = rawSymbol.trim().replace(/\s+/g, '');
  if (!clean) return null;

  const match = clean.match(/^([A-G])([#b]?)(.*)$/);
  if (!match) return null;

  const base = match[1] + (match[2] || '');
  const normalizedRoot = FLAT_TO_SHARP[base] ?? base;
  const root = (NOTE_NAMES as readonly string[]).indexOf(normalizedRoot);
  if (root === -1) return null;

  // Strip slash bass if present for chord engine root detection
  const suffixRaw = (match[3] || '').split('/')[0].toLowerCase();

  let type: ChordType = 'Major';
  let displaySuffix = '';
  if (suffixRaw === '' || suffixRaw === 'maj') {
    type = 'Major';
    displaySuffix = ' Major';
  } else if (suffixRaw === 'm' || suffixRaw === 'min' || suffixRaw === '-') {
    type = 'Minor';
    displaySuffix = ' Minor';
  } else if (suffixRaw === '7') {
    type = '7th';
    displaySuffix = ' 7th';
  } else if (suffixRaw === 'm7' || suffixRaw === 'min7') {
    type = 'Min7';
    displaySuffix = ' Min7';
  } else if (suffixRaw === 'maj7' || suffixRaw === 'm7+' || suffixRaw === 'Δ7') {
    type = 'Maj7';
    displaySuffix = ' Maj7';
  } else if (suffixRaw === 'sus4' || suffixRaw === 'sus') {
    type = 'Sus4';
    displaySuffix = ' Sus4';
  } else if (suffixRaw === 'dim' || suffixRaw === '°') {
    type = 'Dim';
    displaySuffix = ' Dim';
  } else if (suffixRaw === 'aug' || suffixRaw === '+') {
    type = 'Aug';
    displaySuffix = ' Aug';
  } else if (suffixRaw.startsWith('m')) {
    type = 'Minor';
    displaySuffix = ' Minor';
  }

  return {
    root,
    type,
    label: `${NOTE_NAMES[root]}${displaySuffix}`,
  };
}

export function transposeChordSymbol(symbol: string, semitones: number): string {
  if (!semitones) return symbol;
  const parts = symbol.split('/');
  const shiftRoot = (token: string): string => {
    const m = token.trim().match(/^([A-G])([#b]?)(.*)$/);
    if (!m) return token;
    const base = m[1] + (m[2] || '');
    const norm = FLAT_TO_SHARP[base] ?? base;
    const idx = (NOTE_NAMES as readonly string[]).indexOf(norm);
    if (idx === -1) return token;
    const shifted = NOTE_NAMES[((idx + semitones) % 12 + 12) % 12];
    return `${shifted}${m[3] || ''}`;
  };
  return parts.map(shiftRoot).join('/');
}

export function parseChordLine(line: string): ParsedChordSegment[] {
  const segments: ParsedChordSegment[] = [];
  const regex = /\[([^\]]+)\]/g;
  let lastIndex = 0;
  let pendingChord: string | undefined;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    const before = line.slice(lastIndex, match.index);
    if (before.length > 0 || pendingChord !== undefined) {
      segments.push({ chord: pendingChord, text: before });
    }
    pendingChord = match[1].trim();
    lastIndex = regex.lastIndex;
  }

  const tail = line.slice(lastIndex);
  if (tail.length > 0 || pendingChord !== undefined) {
    segments.push({ chord: pendingChord, text: tail });
  }

  return segments;
}

export const CHORD_BOOK_SONGS: ChordBookSong[] = [
  // ===================== LAGU JAWA & TRADISI NUSANTARA =====================
  {
    id: 'jawa-gambang-suling',
    title: 'Gambang Suling',
    subtitle: 'Lagu Jawa Tradisional · Langgam',
    category: 'JAWA',
    keySignature: 'C Mayor',
    tempo: 84,
    styleIdx: 3, // Langgam Jawa Pelog
    voiceIdx: 0, // Suling Bambu Nusantara
    startingChord: 'C',
    chordPalette: ['C', 'F', 'G', 'Am', 'Dm'],
    sections: [
      {
        kind: 'INTRO',
        title: 'INTRO (Suling & Gamelan)',
        instrumental: true,
        lines: ['[C]   [F]   [G]   [C]', '[Am]  [Dm]  [G]   [C]'],
      },
      {
        kind: 'BAIT',
        title: 'BAIT 1',
        lines: [
          '[C]Gambang suling nguman[G]dhang swarane',
          '[F]Tulat-tulit kepenak [C]unine',
          '[Am]Unine mung nrenyu[Dm]hake',
          '[G]Barengan lan kentrung ketipung [C]suling',
          '[G]Sigrak kendang[C]ane',
        ],
      },
      {
        kind: 'REFF',
        title: 'REFF / ULANGAN',
        lines: [
          '[C]Gambang suling nguman[G]dhang swarane',
          '[F]Tulat-tulit kepenak [C]unine',
          '[F]Unine mung nrenyu[C]hake',
          '[Dm]Barengan lan ken[G]trung ketipung [C]suling',
          '[G]Sigrak kendang[C]ane',
        ],
      },
      {
        kind: 'INTERLUDE',
        title: 'INTERLUDE (Solo Suling / Rebab)',
        instrumental: true,
        lines: ['[C]   [G]   [F]   [C]', '[Dm]  [G]   [C]   [G]'],
      },
      {
        kind: 'BAIT',
        title: 'BAIT 2 (Ulang Halus)',
        lines: [
          '[C]Gambang suling nguman[G]dhang swarane',
          '[F]Tulat-tulit kepenak [C]unine',
          '[Am]Unine mung nrenyu[Dm]hake',
          '[G]Barengan lan kentrung ketipung [C]suling',
          '[G]Sigrak kendang[C]ane',
        ],
      },
      {
        kind: 'ENDING',
        title: 'ENDING (Suwuk Pelan)',
        instrumental: true,
        lines: ['[F]   [Dm]   [G]   [C]  (Gong)'],
      },
    ],
  },
  {
    id: 'jawa-suwe-ora-jamu',
    title: 'Suwe Ora Jamu',
    subtitle: 'Lagu Jawa Tradisional · Campursari',
    category: 'JAWA',
    keySignature: 'C Mayor',
    tempo: 112,
    styleIdx: 2, // Campursari Sragenan
    voiceIdx: 2, // Saron Barung Jawa
    startingChord: 'C',
    chordPalette: ['C', 'F', 'G', 'Am'],
    sections: [
      {
        kind: 'INTRO',
        title: 'INTRO (Saron & Kendang)',
        instrumental: true,
        lines: ['[C]   [F]   [G]   [C]', '[C]   [G]   [C]   [G]'],
      },
      {
        kind: 'BAIT',
        title: 'BAIT 1',
        lines: [
          '[C]Suwe ora jamu',
          '[F]Jamu godhong [C]tela',
          '[G]Suwe ora ketemu',
          'Ketemu pisan gawe ge[C]la',
        ],
      },
      {
        kind: 'REFF',
        title: 'REFF / PARIKAN',
        lines: [
          '[C]Suwe ora jamu',
          '[F]Jamu godhong [C]meniran',
          '[G]Wis suwe ora ketemu',
          'Ketemu pisan dadi piki[C]ran',
        ],
      },
      {
        kind: 'INTERLUDE',
        title: 'INTERLUDE (Kendang & Bonang)',
        instrumental: true,
        lines: ['[C]   [Am]  [F]   [G]', '[C]   [F]   [G]   [C]'],
      },
      {
        kind: 'BAIT',
        title: 'BAIT 2 (Ulang Ceria)',
        lines: [
          '[C]Suwe ora jamu',
          '[F]Jamu godhong [C]tela',
          '[G]Suwe ora ketemu',
          'Ketemu pisan gawe ge[C]la',
        ],
      },
      {
        kind: 'REFF',
        title: 'REFF AKHIR',
        lines: [
          '[C]Suwe ora jamu',
          '[F]Jamu godhong [C]meniran',
          '[G]Wis suwe ora ketemu',
          'Ketemu pisan dadi piki[C]ran',
        ],
      },
      {
        kind: 'ENDING',
        title: 'ENDING (Tutup Campursari)',
        instrumental: true,
        lines: ['[F]   [G]   [C]   [G]   [C]'],
      },
    ],
  },
  {
    id: 'jawa-prau-layar',
    title: 'Prau Layar',
    subtitle: 'Lagu Jawa Tradisional · Koplo Ambyar',
    category: 'JAWA',
    keySignature: 'G Mayor',
    tempo: 132,
    styleIdx: 6, // Campursari Koplo Ambyar
    voiceIdx: 2, // Saron Barung Jawa
    startingChord: 'G',
    chordPalette: ['G', 'C', 'D', 'Em', 'Am'],
    sections: [
      {
        kind: 'INTRO',
        title: 'INTRO (Kendang Koplo & Saron)',
        instrumental: true,
        lines: ['[G]   [C]   [D]   [G]', '[Em]  [Am]  [D]   [G]'],
      },
      {
        kind: 'BAIT',
        title: 'BAIT 1',
        lines: [
          '[G]Yo konco ning nggisik gem[C]biro',
          '[D]Alerap-lerap banyune segu[G]ro',
          '[G]Angliyak numpak prau [C]layar',
          '[D]Ing dino minggu keh pariwi[G]soto',
        ],
      },
      {
        kind: 'REFF',
        title: 'REFF',
        lines: [
          '[G]Alon praune wis [C]nengah',
          '[D]Byak byuk byak banyu binelah',
          '[G]Ora jemu-jemu karo mesem [C]ngguyu',
          '[D]Ngilangake roso lungkrah le[G]su',
          '[C]Adik njawil mas, jebul wis so[G]re',
          '[D]Witing kalopo katon ngawe-a[G]we',
          '[C]Prayogane becik balik [G]wae',
          '[D]Dene sesuk esuk tumandang nyambut ga[G]we',
        ],
      },
      {
        kind: 'INTERLUDE',
        title: 'INTERLUDE (Suling & Kendang)',
        instrumental: true,
        lines: ['[G]   [C]   [D]   [G]', '[C]   [G]   [D]   [G]'],
      },
      {
        kind: 'BAIT',
        title: 'BAIT 2',
        lines: [
          '[G]Yo konco ning nggisik gem[C]biro',
          '[D]Alerap-lerap banyune segu[G]ro',
          '[G]Angliyak numpak prau [C]layar',
          '[D]Ing dino minggu keh pariwi[G]soto',
        ],
      },
      {
        kind: 'REFF',
        title: 'REFF PENUTUP',
        lines: [
          '[C]Adik njawil mas, jebul wis so[G]re',
          '[D]Witing kalopo katon ngawe-a[G]we',
          '[C]Prayogane becik balik [G]wae',
          '[D]Dene sesuk esuk tumandang nyambut ga[G]we',
        ],
      },
      {
        kind: 'ENDING',
        title: 'ENDING',
        instrumental: true,
        lines: ['[C]   [D]   [G]   [D]   [G]'],
      },
    ],
  },
  {
    id: 'jawa-gundul-pacul',
    title: 'Gundul-Gundul Pacul',
    subtitle: 'Lagu Jawa Tradisional · Tayub Gending',
    category: 'JAWA',
    keySignature: 'C Mayor',
    tempo: 114,
    styleIdx: 9, // Campursari Tayub Gending
    voiceIdx: 3, // Bonang Penerus Jawa
    startingChord: 'C',
    chordPalette: ['C', 'F', 'G'],
    sections: [
      {
        kind: 'INTRO',
        title: 'INTRO (Bonang & Saron)',
        instrumental: true,
        lines: ['[C]   [F]   [G]   [C]  (2x)'],
      },
      {
        kind: 'BAIT',
        title: 'BAIT 1',
        lines: [
          '[C]Gundul-gundul pacul cul [G]gembelengan',
          '[C]Nyunggi-nyunggi wakul kul [G]gembelengan',
          '[F]Wakul ngglimpang segane dadi sak [C]latar',
          '[G]Wakul ngglimpang segane dadi sak [C]latar',
        ],
      },
      {
        kind: 'INTERLUDE',
        title: 'INTERLUDE (Sigrak Kendang)',
        instrumental: true,
        lines: ['[C]   [G]   [F]   [C]', '[G]   [C]'],
      },
      {
        kind: 'REFF',
        title: 'BAIT 2 / ULANG SEMANGAT',
        lines: [
          '[C]Gundul-gundul pacul cul [G]gembelengan',
          '[C]Nyunggi-nyunggi wakul kul [G]gembelengan',
          '[F]Wakul ngglimpang segane dadi sak [C]latar',
          '[G]Wakul ngglimpang segane dadi sak [C]latar',
        ],
      },
      {
        kind: 'ENDING',
        title: 'ENDING (Suwuk)',
        instrumental: true,
        lines: ['[F]   [G]   [C]  (Gong)'],
      },
    ],
  },
  {
    id: 'jawa-padhang-bulan',
    title: 'Padhang Bulan',
    subtitle: 'Lagu Jawa Tradisional · Congdut',
    category: 'JAWA',
    keySignature: 'G Mayor',
    tempo: 100,
    styleIdx: 8, // Campursari Congdut
    voiceIdx: 0, // Suling Bambu Nusantara
    startingChord: 'G',
    chordPalette: ['G', 'C', 'D', 'Em'],
    sections: [
      {
        kind: 'INTRO',
        title: 'INTRO (Cak-Cuk & Suling)',
        instrumental: true,
        lines: ['[G]   [C]   [D]   [G]', '[Em]  [C]   [D]   [G]'],
      },
      {
        kind: 'BAIT',
        title: 'BAIT 1',
        lines: [
          '[G]Yo prakanca dolanan ning [C]njaba',
          '[D]Padhang bulan padhange kaya [G]rina',
          '[G]Rembulane sing ngawe-a[C]we',
          '[D]Ngelikake aja turu so[G]re',
        ],
      },
      {
        kind: 'REFF',
        title: 'REFF / ULANG BERSAMA',
        lines: [
          '[C]Yo prakanca dolanan ning [G]njaba',
          '[D]Padhang bulan padhange kaya [G]rina',
          '[C]Rembulane sing ngawe-a[G]we',
          '[D]Ngelikake aja turu so[G]re',
        ],
      },
      {
        kind: 'INTERLUDE',
        title: 'INTERLUDE (Gamelan & Flute)',
        instrumental: true,
        lines: ['[G]   [C]   [D]   [G]'],
      },
      {
        kind: 'BAIT',
        title: 'BAIT 2',
        lines: [
          '[G]Yo prakanca dolanan ning [C]njaba',
          '[D]Padhang bulan padhange kaya [G]rina',
          '[G]Rembulane sing ngawe-a[C]we',
          '[D]Ngelikake aja turu so[G]re',
        ],
      },
      {
        kind: 'ENDING',
        title: 'ENDING',
        instrumental: true,
        lines: ['[C]   [D]   [G]'],
      },
    ],
  },
  {
    id: 'jawa-lir-ilir',
    title: 'Lir-Ilir',
    subtitle: 'Tembang Jawa Klasik · Langgam Pelog',
    category: 'JAWA',
    keySignature: 'A Minor',
    tempo: 82,
    styleIdx: 3, // Langgam Jawa Pelog
    voiceIdx: 5, // Rebab Gesek Jawa
    startingChord: 'Am',
    chordPalette: ['Am', 'Dm', 'E', 'G', 'C'],
    sections: [
      {
        kind: 'INTRO',
        title: 'INTRO (Rebab & Siter)',
        instrumental: true,
        lines: ['[Am]  [Dm]  [E]   [Am]', '[C]   [G]   [E]   [Am]'],
      },
      {
        kind: 'BAIT',
        title: 'BAIT 1',
        lines: [
          '[Am]Lir-ilir lir-ilir tandure wis [Dm]sumilir',
          '[E]Tak ijo royo-royo tak sengguh temanten [Am]anyar',
          '[Am]Cah angon cah angon penekna blimbing [Dm]kuwi',
          '[E]Lunyu-lunyu penekna kanggo mbasuh dodot[Am]ira',
        ],
      },
      {
        kind: 'REFF',
        title: 'REFF / BAGIAN TENGAH',
        lines: [
          '[C]Dodotira dodotira kumitir bedhah ing [G]pinggir',
          '[Dm]Dondomana jlumatana kanggo seba mengko [E]sore',
          '[Am]Mumpung padhang rembulane mumpung jembar kalan[Dm]gane',
          '[E]Yo suraka surak hi[Am]yo',
        ],
      },
      {
        kind: 'INTERLUDE',
        title: 'INTERLUDE (Suling & Gong)',
        instrumental: true,
        lines: ['[Am]  [G]   [Dm]  [E]', '[Am]  [Dm]  [E]   [Am]'],
      },
      {
        kind: 'BAIT',
        title: 'BAIT 2 (Penghayatan)',
        lines: [
          '[C]Dodotira dodotira kumitir bedhah ing [G]pinggir',
          '[Dm]Dondomana jlumatana kanggo seba mengko [E]sore',
          '[Am]Mumpung padhang rembulane mumpung jembar kalan[Dm]gane',
          '[E]Yo suraka surak hi[Am]yo',
        ],
      },
      {
        kind: 'ENDING',
        title: 'ENDING (Suwuk Halus)',
        instrumental: true,
        lines: ['[Dm]  [E]   [Am]'],
      },
    ],
  },
  {
    id: 'jawa-kangen-kuto-solo',
    title: 'Kangen Kuto Solo',
    subtitle: 'Campursari Congdut · Chord Sederhana',
    category: 'JAWA',
    keySignature: 'C Mayor',
    tempo: 102,
    styleIdx: 8, // Campursari Congdut
    voiceIdx: 4, // Siter Kecapi Jawa
    startingChord: 'C',
    chordPalette: ['C', 'G', 'Am', 'Em', 'F', 'Dm'],
    sections: [
      {
        kind: 'INTRO',
        title: 'INTRO (Siter & Cak-Cuk)',
        instrumental: true,
        lines: ['[C]   [G]   [Am]  [Em]', '[F]   [C]   [Dm]  [G]'],
      },
      {
        kind: 'BAIT',
        title: 'BAIT 1',
        lines: [
          '[C]Bengi iki angin [G]sumilir alon',
          '[Am]Nggawa rasa kangen [Em]ning njero ati',
          '[F]Kelingan swasana [C]kutha kang ayem',
          '[Dm]Lampu dalan padhang [G]ngancani sepi',
        ],
      },
      {
        kind: 'REFF',
        title: 'REFF',
        lines: [
          '[C]Ojo lali marang [G]janji biyen kae',
          '[Am]Nalika mlaku be[Em]barengan sore',
          '[F]Nadyan adoh papan [C]sing tak parani',
          '[Dm]Kangen kuto Solo [G]tansah ning a[C]ti',
        ],
      },
      {
        kind: 'INTERLUDE',
        title: 'INTERLUDE (Suling & Kendang)',
        instrumental: true,
        lines: ['[F]   [G]   [Em]  [Am]', '[Dm]  [G]   [C]   [G]'],
      },
      {
        kind: 'BAIT',
        title: 'BAIT 2',
        lines: [
          '[C]Swara gamelan alon [G]keprungu manis',
          '[Am]Ngelingake esem [Em]kang ora luntur',
          '[F]Mugo enggal bali [C]ketemu maneh',
          '[Dm]Ngrangkul rasa tentrem [G]ora bakal bubar',
        ],
      },
      {
        kind: 'REFF',
        title: 'REFF AKHIR',
        lines: [
          '[C]Ojo lali marang [G]janji biyen kae',
          '[Am]Nalika mlaku be[Em]barengan sore',
          '[F]Nadyan adoh papan [C]sing tak parani',
          '[Dm]Kangen kuto Solo [G]tansah ning a[C]ti',
        ],
      },
      {
        kind: 'ENDING',
        title: 'ENDING (Fade Out Halus)',
        instrumental: true,
        lines: ['[F]   [Dm]  [G]   [C]'],
      },
    ],
  },

  // ===================== LAGU POP INDONESIA SEDERHANA =====================
  {
    id: 'pop-senja-ujung-jalan',
    title: 'Senja di Ujung Jalan',
    subtitle: 'Pop Indonesia Ballad · Progresi Dasar C',
    category: 'POP',
    keySignature: 'C Mayor',
    tempo: 92,
    styleIdx: 7, // Pop Indonesia Ballad
    voiceIdx: 9, // Concert Grand Piano
    startingChord: 'C',
    chordPalette: ['C', 'G', 'Am', 'Em', 'F', 'Dm'],
    sections: [
      {
        kind: 'INTRO',
        title: 'INTRO (Piano & Strings)',
        instrumental: true,
        lines: ['[C]   [G]   [Am]  [Em]', '[F]   [C]   [Dm]  [G]'],
      },
      {
        kind: 'BAIT',
        title: 'BAIT 1',
        lines: [
          '[C]Langit jingga mulai [G]turun perlahan',
          '[Am]Menyapa langkah kecil [Em]di tepi jalan',
          '[F]Semua cerita yang [C]pernah kita simpan',
          '[Dm]Kini hadir lagi [G]dalam ingatan',
        ],
      },
      {
        kind: 'PRE_REFF',
        title: 'PRE-REFF',
        lines: [
          '[F]Bila waktu membawa [G]kita berbeda arah',
          '[Em]Biarkan rindu ini [Am]tetap bernyanyi',
          '[Dm]Sampai suatu hari [G]kita bertemu lagi',
        ],
      },
      {
        kind: 'REFF',
        title: 'REFF',
        lines: [
          '[C]Di ujung senja aku [G]masih menunggu',
          '[Am]Menyimpan hangat senyum [Em]manis milikmu',
          '[F]Walau jarak memisah[C]kan kita berdua',
          '[Dm]Doaku selalu [G]menjaga langkah[C]mu',
        ],
      },
      {
        kind: 'INTERLUDE',
        title: 'INTERLUDE (Solo Sax / Piano)',
        instrumental: true,
        lines: ['[F]   [G]   [Em]  [Am]', '[Dm]  [G]   [C]   [G]'],
      },
      {
        kind: 'BAIT',
        title: 'BAIT 2',
        lines: [
          '[C]Angin sore berbisik [G]di balik jendela',
          '[Am]Mengajak hati untuk [Em]tetap percaya',
          '[F]Setiap pertemuan [C]punya waktunya',
          '[Dm]Dan cinta yang tulus [G]tak pernah sirna',
        ],
      },
      {
        kind: 'REFF',
        title: 'REFF (2x Penutup)',
        lines: [
          '[C]Di ujung senja aku [G]masih menunggu',
          '[Am]Menyimpan hangat senyum [Em]manis milikmu',
          '[F]Walau jarak memisah[C]kan kita berdua',
          '[Dm]Doaku selalu [G]menjaga langkah[C]mu',
        ],
      },
      {
        kind: 'ENDING',
        title: 'ENDING',
        instrumental: true,
        lines: ['[F]   [C]   [Dm]  [G]   [C]'],
      },
    ],
  },
  {
    id: 'pop-langkah-baru',
    title: 'Langkah Baru Hari Ini',
    subtitle: 'Pop Indonesia Upbeat · 4 Chord Mudah',
    category: 'POP',
    keySignature: 'G Mayor',
    tempo: 120,
    styleIdx: 16, // Pop Indonesia Upbeat
    voiceIdx: 10, // DX7 Sweet E.Piano
    startingChord: 'G',
    chordPalette: ['G', 'D', 'Em', 'C', 'Am'],
    sections: [
      {
        kind: 'INTRO',
        title: 'INTRO (Full Band Upbeat)',
        instrumental: true,
        lines: ['[G]   [D]   [Em]  [C]  (2x)'],
      },
      {
        kind: 'BAIT',
        title: 'BAIT 1',
        lines: [
          '[G]Pagi cerah membuka [D]lembaran baru',
          '[Em]Tersenyum hangat menyambut [C]hari ini',
          '[G]Lepaskan resah yang [D]sempat membebani',
          '[Em]Saatnya melangkah dengan [C]penuh percaya diri',
        ],
      },
      {
        kind: 'REFF',
        title: 'REFF',
        lines: [
          '[G]Mari bernyanyi bersama [D]sambut mentari',
          '[Em]Genggam harapan di dalam [C]hati ini',
          '[G]Tak ada mimpi yang terlalu [D]jauh digapai',
          '[Am]Selama kita terus [D]berjalan sampai [G]nanti',
        ],
      },
      {
        kind: 'INTERLUDE',
        title: 'INTERLUDE (E.Piano / Gitar)',
        instrumental: true,
        lines: ['[C]   [D]   [Em]  [D]', '[C]   [Am]  [D]'],
      },
      {
        kind: 'BAIT',
        title: 'BAIT 2',
        lines: [
          '[G]Bila rintangan datang [D]di tengah jalan',
          '[Em]Jangan berhenti tetaplah [C]kau bertahan',
          '[G]Setiap peluh akan [D]berbuah indah',
          '[Em]Menjadi kisah manis [C]di masa depan',
        ],
      },
      {
        kind: 'REFF',
        title: 'REFF PENUTUP',
        lines: [
          '[G]Mari bernyanyi bersama [D]sambut mentari',
          '[Em]Genggam harapan di dalam [C]hati ini',
          '[G]Tak ada mimpi yang terlalu [D]jauh digapai',
          '[Am]Selama kita terus [D]berjalan sampai [G]nanti',
        ],
      },
      {
        kind: 'ENDING',
        title: 'ENDING',
        instrumental: true,
        lines: ['[G]   [D]   [C]   [D]   [G]'],
      },
    ],
  },
  {
    id: 'pop-hujan-di-beranda',
    title: 'Hujan di Beranda',
    subtitle: 'Pop Indonesia Akustik · Santai',
    category: 'POP',
    keySignature: 'C Mayor',
    tempo: 102,
    styleIdx: 17, // Pop Indonesia Akustik
    voiceIdx: 9, // Concert Grand Piano
    startingChord: 'C',
    chordPalette: ['C', 'Am', 'F', 'G', 'Dm', 'Em'],
    sections: [
      {
        kind: 'INTRO',
        title: 'INTRO (Gitar Akustik)',
        instrumental: true,
        lines: ['[C]   [Am]  [F]   [G]  (2x)'],
      },
      {
        kind: 'BAIT',
        title: 'BAIT 1',
        lines: [
          '[C]Rintik hujan jatuh [Am]di atas beranda',
          '[F]Secangkir kopi hangat [G]temani suasana',
          '[C]Terdengar melodi [Am]dari ruang sebelah',
          '[F]Menenangkan hati yang [G]mulai lelah',
        ],
      },
      {
        kind: 'REFF',
        title: 'REFF',
        lines: [
          '[F]Biarlah hujan turun [G]membasuh bumi',
          '[Em]Membawa damai di [Am]sore hari ini',
          '[Dm]Duduk bersama bercerita [G]tanpa tergesa',
          '[C]Menikmati indah hidup [G]apa adanya',
        ],
      },
      {
        kind: 'INTERLUDE',
        title: 'INTERLUDE (Akustik Ringan)',
        instrumental: true,
        lines: ['[C]   [Am]  [Dm]  [G]'],
      },
      {
        kind: 'BAIT',
        title: 'BAIT 2',
        lines: [
          '[C]Awan kelabu perlahan [Am]akan berlalu',
          '[F]Pelangi indah menanti [G]di balik waktu',
          '[C]Syukuri setiap detik [Am]yang kita punya',
          '[F]Karena bahagia hadir [G]dari sederhana',
        ],
      },
      {
        kind: 'REFF',
        title: 'REFF AKHIR',
        lines: [
          '[F]Biarlah hujan turun [G]membasuh bumi',
          '[Em]Membawa damai di [Am]sore hari ini',
          '[Dm]Duduk bersama bercerita [G]tanpa tergesa',
          '[C]Menikmati indah hidup [G]apa ada[C]nya',
        ],
      },
      {
        kind: 'ENDING',
        title: 'ENDING',
        instrumental: true,
        lines: ['[Am]  [F]   [G]   [C]'],
      },
    ],
  },
  {
    id: 'pop-bintang-malam-ini',
    title: 'Bintang Malam Ini',
    subtitle: 'Pop Slow Rock 90an · Nada Minor',
    category: 'POP',
    keySignature: 'A Minor',
    tempo: 78,
    styleIdx: 18, // Pop Slow Rock 90an
    voiceIdx: 11, // Live! Symphony Strings
    startingChord: 'Am',
    chordPalette: ['Am', 'Dm', 'G', 'C', 'F', 'E'],
    sections: [
      {
        kind: 'INTRO',
        title: 'INTRO (Slow Rock Strings)',
        instrumental: true,
        lines: ['[Am]  [Dm]  [G]   [C]', '[F]   [Dm]  [E]   [Am]'],
      },
      {
        kind: 'BAIT',
        title: 'BAIT 1',
        lines: [
          '[Am]Malam yang sunyi ber[Dm]tabur cahaya',
          '[G]Ku tatap langit penuh [C]tanda tanya',
          '[F]Di mana kini dirimu [Dm]berada',
          '[E]Masihkah ingat janji kita ber[Am]sama',
        ],
      },
      {
        kind: 'PRE_REFF',
        title: 'PRE-REFF',
        lines: [
          '[Dm]Andai angin malam bisa [Am]menyampaikan',
          '[F]Betapa dalam rasa yang [E]ku simpan',
        ],
      },
      {
        kind: 'REFF',
        title: 'REFF',
        lines: [
          '[Am]Bintang malam ini [Dm]jadilah saksi',
          '[G]Setia hatiku takkan [C]pernah terganti',
          '[F]Walau badai datang me[Dm]nguji cinta ini',
          '[E]Namamu terukir indah [Am]di dalam hati',
        ],
      },
      {
        kind: 'INTERLUDE',
        title: 'INTERLUDE (Solo Lead / Strings)',
        instrumental: true,
        lines: ['[Dm]  [G]   [C]   [F]', '[Dm]  [E]   [Am]  [E]'],
      },
      {
        kind: 'BAIT',
        title: 'BAIT 2',
        lines: [
          '[Am]Langkahku terus mencari [Dm]bayangmu',
          '[G]Menyimpan rindu di se[C]tiap doaku',
          '[F]Ku yakin esok mentari [Dm]kan bersinar',
          '[E]Menyatukan kembali cinta yang [Am]benar',
        ],
      },
      {
        kind: 'REFF',
        title: 'REFF AKHIR',
        lines: [
          '[Am]Bintang malam ini [Dm]jadilah saksi',
          '[G]Setia hatiku takkan [C]pernah terganti',
          '[F]Walau badai datang me[Dm]nguji cinta ini',
          '[E]Namamu terukir indah [Am]di dalam hati',
        ],
      },
      {
        kind: 'ENDING',
        title: 'ENDING (Dramatis)',
        instrumental: true,
        lines: ['[F]   [Dm]  [E]   [Am]'],
      },
    ],
  },
  {
    id: 'pop-rindu-pinggir-pantai',
    title: 'Rindu di Pinggir Pantai',
    subtitle: 'Pop Santai / Bossa · Kunci D',
    category: 'POP',
    keySignature: 'D Mayor',
    tempo: 98,
    styleIdx: 11, // Keroncong Modern Bossa
    voiceIdx: 1, // Tenor Saxophone Expressive
    startingChord: 'D',
    chordPalette: ['D', 'Bm', 'G', 'A', 'Em'],
    sections: [
      {
        kind: 'INTRO',
        title: 'INTRO (Saxophone & Bossa)',
        instrumental: true,
        lines: ['[D]   [Bm]  [G]   [A]  (2x)'],
      },
      {
        kind: 'BAIT',
        title: 'BAIT 1',
        lines: [
          '[D]Ombak berkejaran di [Bm]pasir putih',
          '[G]Angin laut berhembus [A]begitu lembut',
          '[D]Suara tawa kita ma[Bm]sih terngiang',
          '[G]Saat menyusuri pantai [A]menjelang petang',
        ],
      },
      {
        kind: 'REFF',
        title: 'REFF',
        lines: [
          '[G]Di pinggir pantai ini [A]ku kirim rindu',
          '[D]Lewat nyanyian ombak [Bm]yang tak jemu',
          '[Em]Semoga kau dengar nada [A]dari hatiku',
          '[D]Yang selalu merindu[A]kan hadir[D]mu',
        ],
      },
      {
        kind: 'INTERLUDE',
        title: 'INTERLUDE (Solo Saxophone)',
        instrumental: true,
        lines: ['[G]   [A]   [D]   [Bm]', '[Em]  [A]   [D]'],
      },
      {
        kind: 'BAIT',
        title: 'BAIT 2',
        lines: [
          '[D]Cahaya senja memantul [Bm]di permukaan',
          '[G]Melukis tenang di da[A]lam perasaan',
          '[D]Kelak kita kembali [Bm]ke tempat ini',
          '[G]Mengulang cerita indah [A]sekali lagi',
        ],
      },
      {
        kind: 'REFF',
        title: 'REFF AKHIR',
        lines: [
          '[G]Di pinggir pantai ini [A]ku kirim rindu',
          '[D]Lewat nyanyian ombak [Bm]yang tak jemu',
          '[Em]Semoga kau dengar nada [A]dari hatiku',
          '[D]Yang selalu merindu[A]kan hadir[D]mu',
        ],
      },
      {
        kind: 'ENDING',
        title: 'ENDING',
        instrumental: true,
        lines: ['[G]   [Em]  [A]   [D]'],
      },
    ],
  },
  {
    id: 'pop-joget-malam-minggu',
    title: 'Joget Malam Minggu',
    subtitle: 'Pop Dangdut Koplo · Chord Simpel',
    category: 'POP',
    keySignature: 'A Minor',
    tempo: 138,
    styleIdx: 0, // Koplo Jaranan Pro
    voiceIdx: 0, // Suling Bambu Nusantara
    startingChord: 'Am',
    chordPalette: ['Am', 'G', 'F', 'E', 'Dm'],
    sections: [
      {
        kind: 'INTRO',
        title: 'INTRO (Kendang Koplo & Suling)',
        instrumental: true,
        lines: ['[Am]  [G]   [F]   [E]', '[Am]  [Dm]  [E]   [Am]'],
      },
      {
        kind: 'BAIT',
        title: 'BAIT 1',
        lines: [
          '[Am]Malam minggu tiba saat[G]nya bergembira',
          '[F]Lupakan penat kerja se[E]panjang pekan',
          '[Am]Dengarkan kendang ber[G]tabuh meriah',
          '[F]Ajak semua teman [E]ikut bernyanyi[Am]',
        ],
      },
      {
        kind: 'REFF',
        title: 'REFF (Goyang Bersama)',
        lines: [
          '[Dm]Ayo goyang kanan ayo [Am]goyang kiri',
          '[E]Ikuti irama koplo [Am]malam ini',
          '[Dm]Tepuk tangan ramai jan[Am]gan malu-malu',
          '[F]Biar hati senang [E]sampai waktu la[Am]rut',
        ],
      },
      {
        kind: 'INTERLUDE',
        title: 'INTERLUDE (Suling & Fill Kendang)',
        instrumental: true,
        lines: ['[Am]  [G]   [F]   [E]', '[Dm]  [Am]  [E]   [Am]'],
      },
      {
        kind: 'BAIT',
        title: 'BAIT 2',
        lines: [
          '[Am]Lampu panggung nyala [G]warna-warni indah',
          '[F]Suara musik membuat [E]semua tersenyum',
          '[Am]Tak perlu bersedih ma[G]ri kita rukun',
          '[F]Joget malam minggu [E]hati jadi ri[Am]ang',
        ],
      },
      {
        kind: 'REFF',
        title: 'REFF PENUTUP',
        lines: [
          '[Dm]Ayo goyang kanan ayo [Am]goyang kiri',
          '[E]Ikuti irama koplo [Am]malam ini',
          '[Dm]Tepuk tangan ramai jan[Am]gan malu-malu',
          '[F]Biar hati senang [E]sampai waktu la[Am]rut',
        ],
      },
      {
        kind: 'ENDING',
        title: 'ENDING (Break & Gong)',
        instrumental: true,
        lines: ['[F]   [E]   [Am]  (Tutup)'],
      },
    ],
  },
];
