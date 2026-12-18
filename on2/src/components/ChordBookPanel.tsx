import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CHORD_BOOK_SONGS,
  ChordBookCategory,
  ChordBookSong,
  ChordSectionKind,
  parseChordLine,
  parseSimpleChordSymbol,
  transposeChordSymbol,
} from '../data/chordBookData';
import { ChordType, STYLES } from '../data/workstationData';

interface ChordBookPanelProps {
  transpose: number;
  expanded: boolean;
  onToggleExpand: () => void;
  onLoadSongSetup: (song: ChordBookSong) => void;
  onTriggerChord: (root: number, type: ChordType, label: string) => void;
}

const SECTION_STYLE: Record<ChordSectionKind, { badge: string; border: string; bg: string }> = {
  INTRO: {
    badge: 'bg-[#0369a1] text-[#e0f2fe] border-[#38bdf8]/60',
    border: 'border-[#0284c7]/40',
    bg: 'bg-[#082f49]/25',
  },
  BAIT: {
    badge: 'bg-[#334155] text-[#f1f5f9] border-[#64748b]/60',
    border: 'border-[#334155]/70',
    bg: 'bg-[#0f172a]/55',
  },
  PRE_REFF: {
    badge: 'bg-[#7c3aed] text-[#ede9fe] border-[#a78bfa]/60',
    border: 'border-[#7c3aed]/40',
    bg: 'bg-[#2e1065]/25',
  },
  REFF: {
    badge: 'bg-[#d97706] text-[#fef3c7] border-[#fbbf24]/70',
    border: 'border-[#f59e0b]/45',
    bg: 'bg-[#451a03]/25',
  },
  INTERLUDE: {
    badge: 'bg-[#0d9488] text-[#ccfbf1] border-[#2dd4bf]/60',
    border: 'border-[#14b8a6]/40',
    bg: 'bg-[#042f2e]/25',
  },
  BRIDGE: {
    badge: 'bg-[#be185d] text-[#fce7f3] border-[#f472b6]/60',
    border: 'border-[#db2777]/40',
    bg: 'bg-[#500724]/25',
  },
  ENDING: {
    badge: 'bg-[#b91c1c] text-[#fee2e2] border-[#f87171]/60',
    border: 'border-[#ef4444]/40',
    bg: 'bg-[#450a0a]/25',
  },
};

export const ChordBookPanel: React.FC<ChordBookPanelProps> = ({
  transpose,
  expanded,
  onToggleExpand,
  onLoadSongSetup,
  onTriggerChord,
}) => {
  const [category, setCategory] = useState<'ALL' | ChordBookCategory>('ALL');
  const [selectedId, setSelectedId] = useState<string>(CHORD_BOOK_SONGS[0].id);
  const [autoScroll, setAutoScroll] = useState(false);
  const [scrollSpeed, setScrollSpeed] = useState(1); // 1=lambat, 2=sedang, 3=cepat
  const [fontScale, setFontScale] = useState(1); // 0=kecil, 1=normal, 2=besar
  const [lastTriggeredChord, setLastTriggeredChord] = useState('');

  // Floating reader drag state
  const [floatPos, setFloatPos] = useState<{ x: number; y: number } | null>(null);
  const floatBoxRef = useRef<HTMLDivElement | null>(null);
  const dragOffsetRef = useRef<{ dx: number; dy: number } | null>(null);

  const dockScrollRef = useRef<HTMLDivElement | null>(null);
  const floatScrollRef = useRef<HTMLDivElement | null>(null);

  const filteredSongs = useMemo(() => {
    if (category === 'ALL') return CHORD_BOOK_SONGS;
    return CHORD_BOOK_SONGS.filter((s) => s.category === category);
  }, [category]);

  const activeSong = useMemo(() => {
    return (
      filteredSongs.find((s) => s.id === selectedId) ||
      filteredSongs[0] ||
      CHORD_BOOK_SONGS[0]
    );
  }, [filteredSongs, selectedId]);

  useEffect(() => {
    if (!filteredSongs.some((s) => s.id === selectedId) && filteredSongs[0]) {
      setSelectedId(filteredSongs[0].id);
    }
  }, [filteredSongs, selectedId]);

  // Reset scroll to top when song changes
  useEffect(() => {
    if (dockScrollRef.current) dockScrollRef.current.scrollTop = 0;
    if (floatScrollRef.current) floatScrollRef.current.scrollTop = 0;
    setAutoScroll(false);
  }, [activeSong.id]);

  // Smooth auto-scroll from Intro to Ending
  useEffect(() => {
    if (!autoScroll) return;
    let rafId = 0;
    let lastTs = performance.now();
    let remainder = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      const pxPerSec = scrollSpeed === 1 ? 14 : scrollSpeed === 2 ? 26 : 42;
      const el = expanded ? floatScrollRef.current : dockScrollRef.current;
      if (el) {
        remainder += pxPerSec * dt;
        if (remainder >= 1) {
          const step = Math.floor(remainder);
          remainder -= step;
          el.scrollTop += step;
          if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) {
            setAutoScroll(false);
            return;
          }
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [autoScroll, expanded, scrollSpeed]);

  // Dragging for expanded floating reader
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const off = dragOffsetRef.current;
      const box = floatBoxRef.current;
      if (!off || !box) return;
      const maxX = Math.max(8, window.innerWidth - box.offsetWidth - 8);
      const maxY = Math.max(8, window.innerHeight - box.offsetHeight - 8);
      const nextX = Math.max(8, Math.min(maxX, e.clientX - off.dx));
      const nextY = Math.max(8, Math.min(maxY, e.clientY - off.dy));
      setFloatPos({ x: nextX, y: nextY });
    };
    const onUp = () => {
      dragOffsetRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, []);

  const handleStartDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, select, input')) return;
    const box = floatBoxRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    dragOffsetRef.current = { dx: e.clientX - rect.left, dy: e.clientY - rect.top };
    setFloatPos({ x: rect.left, y: rect.top });
  };

  const handleChordClick = (originalChord: string) => {
    const shifted = transposeChordSymbol(originalChord, transpose);
    const parsed = parseSimpleChordSymbol(shifted);
    if (!parsed) return;
    setLastTriggeredChord(shifted);
    onTriggerChord(parsed.root, parsed.type, parsed.label);
  };

  const renderSongSheet = (isFloating: boolean) => {
    const lyricTextClass = isFloating
      ? fontScale === 0
        ? 'text-[11px]'
        : fontScale === 2
          ? 'text-[15px]'
          : 'text-[13px]'
      : 'text-[8.8px]';

    const chordBadgeClass = isFloating
      ? fontScale === 0
        ? 'text-[9.5px] px-[4px] py-[0.5px]'
        : fontScale === 2
          ? 'text-[12.5px] px-[6px] py-[1px]'
          : 'text-[11px] px-[5px] py-[0.5px]'
      : 'text-[7.5px] px-[3px] py-0';

    const styleName = STYLES[activeSong.styleIdx]?.name || 'Pop Indonesia';

    return (
      <div className={isFloating ? 'flex flex-col gap-[10px]' : 'flex flex-col gap-[5px]'}>
        {/* Song Info & Quick Chord Palette */}
        <div
          className={`flex flex-wrap items-center justify-between gap-[4px] bg-[#0f172a] border border-[#1e3a5f] rounded-[4px] ${
            isFloating ? 'px-[10px] py-[6px]' : 'px-[5px] py-[3px]'
          }`}
        >
          <div className="min-w-0">
            <div
              className={`font-black text-[#fde047] truncate ${
                isFloating ? 'text-[13px]' : 'text-[8.5px]'
              }`}
            >
              {activeSong.title}
              {transpose !== 0 && (
                <span className="ml-[5px] text-[#38bdf8] font-extrabold">
                  (Trans {transpose > 0 ? `+${transpose}` : transpose})
                </span>
              )}
            </div>
            <div className={`text-[#94a3b8] truncate ${isFloating ? 'text-[10px]' : 'text-[6.8px]'}`}>
              {activeSong.subtitle} &bull; Nada: {transposeChordSymbol(activeSong.startingChord, transpose)} &bull; {activeSong.tempo} BPM &bull; {styleName}
            </div>
          </div>

          <div className="flex items-center gap-[3px] flex-wrap">
            {activeSong.chordPalette.map((ch) => {
              const disp = transposeChordSymbol(ch, transpose);
              const isLast = lastTriggeredChord === disp;
              return (
                <button
                  key={ch}
                  type="button"
                  onClick={() => handleChordClick(ch)}
                  title={`Klik untuk bunyikan/pindah ke chord ${disp}`}
                  className={`font-black rounded-[3px] border cursor-pointer transition-colors ${
                    isFloating ? 'text-[10px] px-[5px] py-[1px]' : 'text-[7px] px-[3.5px] py-[0.5px]'
                  } ${
                    isLast
                      ? 'bg-[#f59e0b] border-[#fef3c7] text-[#0f172a]'
                      : 'bg-[#1e293b] border-[#38bdf8]/60 text-[#fde047] hover:bg-[#0284c7] hover:text-white'
                  }`}
                >
                  {disp}
                </button>
              );
            })}
          </div>
        </div>

        {/* Full Arrangement Sections: INTRO -> BAIT -> REFF -> INTERLUDE -> ENDING */}
        {activeSong.sections.map((section, sIdx) => {
          const st = SECTION_STYLE[section.kind];
          return (
            <div
              key={`${activeSong.id}-sec-${sIdx}`}
              className={`rounded-[4px] border ${st.border} ${st.bg} ${
                isFloating ? 'px-[10px] py-[7px]' : 'px-[5px] py-[3.5px]'
              }`}
            >
              <div className="flex items-center justify-between gap-[6px] mb-[3px]">
                <span
                  className={`inline-block font-black uppercase tracking-[0.4px] rounded-[3px] border ${st.badge} ${
                    isFloating ? 'text-[9.5px] px-[6px] py-[1px]' : 'text-[6.5px] px-[4px] py-[0.5px]'
                  }`}
                >
                  {section.title}
                </span>
                {section.instrumental && (
                  <span className={`text-[#7dd3fc] font-bold ${isFloating ? 'text-[9px]' : 'text-[6.2px]'}`}>
                    Instrumental
                  </span>
                )}
              </div>

              <div className={isFloating ? 'flex flex-col gap-[6px]' : 'flex flex-col gap-[3px]'}>
                {section.lines.map((line, lIdx) => {
                  const segs = parseChordLine(line);
                  if (section.instrumental) {
                    return (
                      <div key={lIdx} className="flex flex-wrap items-center gap-[4px]">
                        {segs.map((seg, idx) => (
                          <React.Fragment key={idx}>
                            {seg.chord && (
                              <button
                                type="button"
                                onClick={() => handleChordClick(seg.chord!)}
                                title={`Klik chord ${transposeChordSymbol(seg.chord, transpose)}`}
                                className={`font-black rounded-[3px] border cursor-pointer transition-colors ${
                                  isFloating
                                    ? 'text-[11px] px-[7px] py-[2px]'
                                    : 'text-[7.5px] px-[4px] py-[0.5px]'
                                } ${
                                  lastTriggeredChord === transposeChordSymbol(seg.chord, transpose)
                                    ? 'bg-[#f59e0b] border-[#fef3c7] text-[#0f172a]'
                                    : 'bg-[#0f172a] border-[#38bdf8] text-[#fde047] hover:bg-[#0284c7] hover:text-white'
                                }`}
                              >
                                {transposeChordSymbol(seg.chord, transpose)}
                              </button>
                            )}
                            {seg.text.trim() && (
                              <span
                                className={`text-[#cbd5e1] font-semibold ${
                                  isFloating ? 'text-[11px]' : 'text-[7.5px]'
                                }`}
                              >
                                {seg.text.trim()}
                              </span>
                            )}
                          </React.Fragment>
                        ))}
                      </div>
                    );
                  }

                  return (
                    <div
                      key={lIdx}
                      className="flex flex-wrap items-end leading-tight gap-y-[2px]"
                    >
                      {segs.map((seg, idx) => {
                        const shiftedChord = seg.chord
                          ? transposeChordSymbol(seg.chord, transpose)
                          : undefined;
                        return (
                          <span key={idx} className="inline-flex flex-col items-start">
                            {shiftedChord ? (
                              <button
                                type="button"
                                onClick={() => handleChordClick(seg.chord!)}
                                title={`Pindah ke chord ${shiftedChord}`}
                                className={`font-black rounded-[2px] border leading-none mb-[1.5px] cursor-pointer transition-colors ${chordBadgeClass} ${
                                  lastTriggeredChord === shiftedChord
                                    ? 'bg-[#f59e0b] border-[#fef3c7] text-[#0f172a]'
                                    : 'bg-[#1e293b] border-[#fbbf24]/70 text-[#fde047] hover:bg-[#d97706] hover:text-white'
                                }`}
                              >
                                {shiftedChord}
                              </button>
                            ) : (
                              <span className="h-[1px]" />
                            )}
                            <span
                              className={`text-[#f1f5f9] font-medium whitespace-pre-wrap ${lyricTextClass}`}
                            >
                              {seg.text}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <>
      {/* Compact Docked Chord Book View (alternating in the same slot as YouTube / Upload) */}
      <div className="dock-body-area px-[5px] py-[3px] flex flex-col gap-[3px] overflow-hidden bg-[#0b111e]">
        {/* Compact Control Bar */}
        <div className="flex items-center gap-[2.5px] shrink-0 min-w-0">
          {(['ALL', 'POP', 'JAWA'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`text-[6.6px] font-extrabold px-[4px] h-[17px] rounded-[3px] border cursor-pointer shrink-0 ${
                category === cat
                  ? cat === 'JAWA'
                    ? 'bg-[#b45309] border-[#fde68a] text-white'
                    : cat === 'POP'
                      ? 'bg-[#0284c7] border-[#7dd3fc] text-white'
                      : 'bg-[#059669] border-[#6ee7b7] text-white'
                  : 'bg-[#1e293b] border-[#334155] text-[#94a3b8] hover:text-white'
              }`}
            >
              {cat === 'ALL' ? 'SEMUA' : cat}
            </button>
          ))}

          <select
            aria-label="Pilih Lagu Buku Chord"
            value={activeSong.id}
            onChange={(e) => setSelectedId(e.target.value)}
            className="flex-1 min-w-[60px] h-[17px] bg-[#0f172a] border border-[#475569] focus:border-[#fbbf24] text-[#fde047] text-[7.3px] font-bold px-[3px] rounded-[3px] outline-none cursor-pointer"
          >
            {filteredSongs.map((s) => (
              <option key={s.id} value={s.id}>
                [{s.category}] {s.title} ({s.startingChord})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => onLoadSongSetup(activeSong)}
            title="Muat otomatis Style, Voice, Tempo & Nada Dasar lagu ini ke workstation"
            className="bg-[#059669] hover:bg-[#10b981] border border-[#6ee7b7] text-white text-[6.6px] font-extrabold px-[4px] h-[17px] rounded-[3px] cursor-pointer whitespace-nowrap shrink-0"
          >
            ▶ STYLE
          </button>

          <button
            type="button"
            onClick={() => setAutoScroll((v) => !v)}
            title="Gulir otomatis lirik dari Intro sampai Ending"
            className={`text-[6.6px] font-extrabold px-[4px] h-[17px] rounded-[3px] border cursor-pointer whitespace-nowrap shrink-0 ${
              autoScroll
                ? 'bg-[#d97706] border-[#fde68a] text-white'
                : 'bg-[#1e293b] border-[#475569] text-[#cbd5e1] hover:text-white'
            }`}
          >
            {autoScroll ? '⏸ GULIR' : '↕ GULIR'}
          </button>

          <button
            type="button"
            onClick={onToggleExpand}
            title="Perbesar Buku Chord ke jendela baca utuh mengambang (Intro–Ending)"
            className={`text-[6.8px] font-extrabold px-[4px] h-[17px] rounded-[3px] border cursor-pointer whitespace-nowrap shrink-0 ${
              expanded
                ? 'bg-[#0284c7] border-[#7dd3fc] text-white'
                : 'bg-[#1e293b] border-[#fbbf24]/70 text-[#fde047] hover:bg-[#334155]'
            }`}
          >
            {expanded ? '↙' : '⛶'}
          </button>
        </div>

        {/* Scrollable Full Song Content inside Dock */}
        {expanded ? (
          <div className="flex-1 min-h-0 flex flex-col items-center justify-center bg-[#0f172a] border border-[#1e3a5f] rounded-[4px] text-center px-[6px] gap-[3px]">
            <div className="text-[7.6px] font-bold text-[#fde047]">
              📖 Buku Chord &quot;{activeSong.title}&quot; terbuka di layar baca penuh
            </div>
            <div className="flex items-center gap-[4px]">
              <button
                type="button"
                onClick={onToggleExpand}
                className="bg-[#1e293b] hover:bg-[#334155] border border-[#475569] text-white px-[6px] py-[1.5px] rounded-[3px] text-[7px] font-bold cursor-pointer"
              >
                ↙ Kembalikan ke Dock
              </button>
              <button
                type="button"
                onClick={() => onLoadSongSetup(activeSong)}
                className="bg-[#059669] hover:bg-[#10b981] border border-[#6ee7b7] text-white px-[6px] py-[1.5px] rounded-[3px] text-[7px] font-bold cursor-pointer"
              >
                ▶ Muat Style
              </button>
            </div>
          </div>
        ) : (
          <div
            ref={dockScrollRef}
            className="flex-1 min-h-0 overflow-y-auto pr-[2px] bg-[#090e18] border border-[#1e293b] rounded-[4px] p-[4px]"
          >
            {renderSongSheet(false)}
          </div>
        )}
      </div>

      {/* Expanded Draggable Full-Arrangement Chord Book Reader */}
      {expanded && (
        <div
          ref={floatBoxRef}
          style={
            floatPos
              ? { left: `${floatPos.x}px`, top: `${floatPos.y}px` }
              : { top: '28px', right: '10px' }
          }
          className="fixed z-[945] w-[min(94vw,540px)] h-[min(76dvh,590px)] bg-[#0b111e] border-2 border-[#f59e0b] rounded-[8px] overflow-hidden shadow-[0_16px_40px_rgba(0,0,0,0.88)] flex flex-col"
        >
          {/* Draggable Header */}
          <div
            onPointerDown={handleStartDrag}
            title="Seret bagian ini untuk memindahkan jendela Buku Chord"
            className="flex items-center justify-between px-[10px] py-[5px] bg-gradient-to-r from-[#92400e] via-[#b45309] to-[#92400e] text-white text-[10.5px] font-extrabold gap-[6px] cursor-move touch-none shrink-0"
          >
            <span className="truncate">✥ BUKU CHORD &amp; LIRIK POP / JAWA (INTRO–ENDING)</span>
            <div className="flex items-center gap-[4px] shrink-0">
              <button
                type="button"
                onClick={() => setFontScale((f) => Math.max(0, f - 1))}
                title="Perkecil huruf"
                className="bg-[#0f172a]/85 hover:bg-[#0f172a] border border-[#fde68a]/60 text-[#fef3c7] px-[5px] py-[1px] rounded-[3px] text-[9px] font-bold cursor-pointer"
              >
                A−
              </button>
              <button
                type="button"
                onClick={() => setFontScale((f) => Math.min(2, f + 1))}
                title="Perbesar huruf"
                className="bg-[#0f172a]/85 hover:bg-[#0f172a] border border-[#fde68a]/60 text-[#fef3c7] px-[5px] py-[1px] rounded-[3px] text-[9px] font-bold cursor-pointer"
              >
                A+
              </button>
              <button
                type="button"
                onClick={onToggleExpand}
                className="bg-[#0f172a]/85 hover:bg-[#0f172a] border border-[#cbd5e1] text-white px-[6px] py-[1px] rounded-[3px] text-[9px] font-bold cursor-pointer"
              >
                ↙ KECILKAN
              </button>
            </div>
          </div>

          {/* Toolbar inside Floating Reader */}
          <div className="flex flex-wrap items-center gap-[5px] px-[10px] py-[6px] bg-[#0f172a] border-b border-[#1e293b] shrink-0">
            <div className="flex items-center gap-[3px]">
              {(['ALL', 'POP', 'JAWA'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`text-[9px] font-extrabold px-[7px] py-[2px] rounded-[4px] border cursor-pointer ${
                    category === cat
                      ? cat === 'JAWA'
                        ? 'bg-[#b45309] border-[#fde68a] text-white'
                        : cat === 'POP'
                          ? 'bg-[#0284c7] border-[#7dd3fc] text-white'
                          : 'bg-[#059669] border-[#6ee7b7] text-white'
                      : 'bg-[#1e293b] border-[#334155] text-[#cbd5e1] hover:text-white'
                  }`}
                >
                  {cat === 'ALL' ? `Semua (${CHORD_BOOK_SONGS.length})` : cat === 'POP' ? 'Pop Indo' : 'Lagu Jawa'}
                </button>
              ))}
            </div>

            <select
              aria-label="Pilih Lagu Buku Chord Lengkap"
              value={activeSong.id}
              onChange={(e) => setSelectedId(e.target.value)}
              className="flex-1 min-w-[150px] h-[24px] bg-[#090d16] border border-[#475569] focus:border-[#fbbf24] text-[#fde047] text-[10.5px] font-bold px-[6px] rounded-[4px] outline-none cursor-pointer"
            >
              {filteredSongs.map((s) => (
                <option key={s.id} value={s.id}>
                  [{s.category}] {s.title} — {s.startingChord} ({s.tempo} BPM)
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => onLoadSongSetup(activeSong)}
              className="bg-[#059669] hover:bg-[#10b981] border border-[#6ee7b7] text-white text-[9.5px] font-extrabold px-[8px] py-[3px] rounded-[4px] cursor-pointer whitespace-nowrap"
            >
              ▶ Muat Style
            </button>

            <div className="flex items-center gap-[3px]">
              <button
                type="button"
                onClick={() => setAutoScroll((v) => !v)}
                className={`text-[9.5px] font-extrabold px-[7px] py-[3px] rounded-[4px] border cursor-pointer whitespace-nowrap ${
                  autoScroll
                    ? 'bg-[#d97706] border-[#fde68a] text-white'
                    : 'bg-[#1e293b] border-[#475569] text-[#cbd5e1] hover:text-white'
                }`}
              >
                {autoScroll ? '⏸ Henti Gulir' : '↕ Auto Gulir'}
              </button>
              <button
                type="button"
                onClick={() => setScrollSpeed((s) => (s % 3) + 1)}
                title="Ubah kecepatan gulir otomatis"
                className="bg-[#1e293b] hover:bg-[#334155] border border-[#475569] text-[#7dd3fc] text-[9px] font-extrabold px-[5px] py-[3px] rounded-[4px] cursor-pointer"
              >
                {scrollSpeed}x
              </button>
            </div>
          </div>

          {/* Full Scrollable Sheet */}
          <div ref={floatScrollRef} className="flex-1 min-h-0 overflow-y-auto p-[10px] bg-[#080c14]">
            {renderSongSheet(true)}
          </div>

          {/* Footer Hint */}
          <div className="px-[10px] py-[4px] bg-[#0f172a] border-t border-[#1e293b] text-[9px] text-[#94a3b8] flex items-center justify-between gap-[6px] shrink-0">
            <span>Klik badge chord kuning di lirik untuk langsung pindah chord iringan &amp; paduan suara.</span>
            <span className="text-[#fde047] font-bold shrink-0">Intro → Ending Utuh</span>
          </div>
        </div>
      )}
    </>
  );
};
