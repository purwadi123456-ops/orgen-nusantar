import { ChordType, FingeringMode, NOTE_NAMES } from '../data/workstationData';

export function getChordIntervals(type: ChordType): number[] {
  switch (type) {
    case 'Minor':
      return [0, 3, 7];
    case '7th':
      return [0, 4, 7, 10];
    case 'Min7':
      return [0, 3, 7, 10];
    case 'Maj7':
      return [0, 4, 7, 11];
    case 'Sus4':
      return [0, 5, 7];
    case 'Dim':
      return [0, 3, 6];
    case 'Aug':
      return [0, 4, 8];
    default:
      return [0, 4, 7];
  }
}

export function evaluateChordFromNotes(
  notesSet: Set<number>,
  fingerMode: FingeringMode,
): { root: number; type: ChordType; label: string } | null {
  if (!notesSet || notesSet.size === 0) return null;
  const sorted = Array.from(notesSet).sort((a, b) => a - b);
  let chordRoot = 0;
  let chordType: ChordType = 'Major';

  if (fingerMode === 'SINGLE') {
    const root = sorted[sorted.length - 1];
    let hasLeftWhite = false;
    let hasLeftBlack = false;
    let hasLeftFive = false;
    for (let i = 0; i < sorted.length - 1; i++) {
      const diff = root - sorted[i];
      if (diff > 0 && diff <= 4) {
        if ([1, 3, 6, 8, 10].includes(sorted[i] % 12)) hasLeftBlack = true;
        else hasLeftWhite = true;
      } else if (diff === 5) {
        hasLeftFive = true;
      }
    }
    chordRoot = root % 12;
    chordType =
      hasLeftWhite && hasLeftBlack
        ? 'Min7'
        : hasLeftWhite
          ? 'Minor'
          : hasLeftBlack
            ? '7th'
            : hasLeftFive
              ? 'Sus4'
              : 'Major';
  } else {
    const root = sorted[0];
    const pcs = new Set(sorted.map((n) => (n - root + 120) % 12));
    chordRoot = root % 12;

    if (pcs.has(3) && pcs.has(6) && !pcs.has(7)) {
      chordType = 'Dim';
    } else if (pcs.has(4) && pcs.has(8) && !pcs.has(7)) {
      chordType = 'Aug';
    } else if (pcs.has(5) && !pcs.has(3) && !pcs.has(4)) {
      chordType = 'Sus4';
    } else if (pcs.has(3) && pcs.has(10)) {
      chordType = 'Min7';
    } else if (pcs.has(4) && pcs.has(11)) {
      chordType = 'Maj7';
    } else if (pcs.has(3)) {
      chordType = 'Minor';
    } else if (pcs.has(10)) {
      chordType = '7th';
    } else {
      chordType = 'Major';
    }
  }

  return {
    root: chordRoot,
    type: chordType,
    label: `${NOTE_NAMES[chordRoot]} ${chordType}`,
  };
}

export interface ParsedYoutubeInput {
  videoId: string;
  playlistId: string;
}

export function parseYoutubeInput(input: string): ParsedYoutubeInput {
  const str = (input || '').trim();
  if (!str) return { videoId: '', playlistId: '' };

  // Direct 11-char YouTube video ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(str)) {
    return { videoId: str, playlistId: '' };
  }

  let videoId = '';
  let playlistId = '';

  try {
    const normalized = /^https?:\/\//i.test(str) ? str : `https://${str}`;
    const url = new URL(normalized);
    const host = url.hostname.replace(/^www\./i, '').toLowerCase();

    if (host === 'youtu.be') {
      const seg = url.pathname.split('/').filter(Boolean)[0] || '';
      if (/^[a-zA-Z0-9_-]{11}$/.test(seg)) videoId = seg;
      playlistId = url.searchParams.get('list') || '';
    } else if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const vParam = url.searchParams.get('v') || '';
      if (/^[a-zA-Z0-9_-]{11}$/.test(vParam)) {
        videoId = vParam;
      } else {
        const pathMatch = url.pathname.match(/\/(?:embed|v|shorts|live)\/([a-zA-Z0-9_-]{11})/);
        if (pathMatch) videoId = pathMatch[1];
      }
      playlistId = url.searchParams.get('list') || '';
    }
  } catch {
    // Fallback regex extraction
    const vidMatch = str.match(
      /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|v\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    );
    if (vidMatch) videoId = vidMatch[1];
    const listMatch = str.match(/[?&]list=([a-zA-Z0-9_-]+)/);
    if (listMatch) playlistId = listMatch[1];
  }

  return { videoId, playlistId };
}
