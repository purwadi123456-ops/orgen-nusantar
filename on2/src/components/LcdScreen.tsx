import React, { useEffect, useRef } from 'react';
import { MidiChordSource, ParsedMidiFile } from '../audio/midiParser';
import { LcdTab, SONGBOOK, StyleItem, STYLES, VOICES } from '../data/workstationData';
import { UploadedSongItem } from './YoutubePlayerDock';

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface LcdScreenProps {
  lcdTab: LcdTab;
  lcdCursorIdx: number;
  chordGameNode: React.ReactNode;
  styles: StyleItem[];
  styleIdx: number;
  voiceIdx: number;
  dualVoiceOn: boolean;
  voice2Idx: number;
  leftVoiceOn: boolean;
  arpEnabled: boolean;
  arpBadgeText: string;
  choirEnabled: boolean;
  sectionLabel: string;
  activeRegIdx: number | null;
  tempo: number;
  chordLabel: string;
  bar: number;
  beat: number;
  isPlaying: boolean;
  midiPlaying: boolean;
  midiPositionSec: number;
  midiName: string;
  midiChordLabel: string;
  midiNextChordLabel: string;
  midiChordSource: MidiChordSource;
  uploadedMidis: ParsedMidiFile[];
  uploadedSongs: UploadedSongItem[];
  onSwitchTab: (tab: LcdTab) => void;
  onHoverCursor: (idx: number) => void;
  onSelectStyle: (idx: number) => void;
  onDeleteCustomStyle: (id: string) => void;
  onSelectVoice: (idx: number) => void;
  onLoadSongbook: (idx: number) => void;
  onSelectUploadedMidi: (midi: ParsedMidiFile) => void;
  onSelectUploadedSong: (songId: string) => void;
  onOpenUploadPanel: () => void;
}

export const LcdScreen: React.FC<LcdScreenProps> = ({
  lcdTab,
  lcdCursorIdx,
  chordGameNode,
  styles,
  styleIdx,
  voiceIdx,
  dualVoiceOn,
  voice2Idx,
  leftVoiceOn,
  arpEnabled,
  arpBadgeText,
  choirEnabled,
  sectionLabel,
  activeRegIdx,
  tempo,
  chordLabel,
  bar,
  beat,
  isPlaying,
  midiPlaying,
  midiPositionSec,
  midiName,
  midiChordLabel,
  midiNextChordLabel,
  midiChordSource,
  uploadedMidis,
  uploadedSongs,
  onSwitchTab,
  onHoverCursor,
  onSelectStyle,
  onDeleteCustomStyle,
  onSelectVoice,
  onLoadSongbook,
  onSelectUploadedMidi,
  onSelectUploadedSong,
  onOpenUploadPanel,
}) => {
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (lcdTab === 'HOME' || lcdTab === 'CHORD') return;
    const listEl = listRef.current;
    if (!listEl) return;
    const items = listEl.querySelectorAll<HTMLButtonElement>('[data-lcd-item="true"]');
    const target = items[lcdCursorIdx];
    if (target) {
      target.scrollIntoView({ block: 'nearest', behavior: 'auto' });
    }
  }, [lcdTab, lcdCursorIdx]);

  const style = styles[styleIdx] || styles[0];
  const voice = VOICES[voiceIdx];
  const voice2 = VOICES[voice2Idx];
  const activeBeat = isPlaying ? beat : -1;
  const activeVoiceText = dualVoiceOn && voice2 ? `${voice.short} + ${voice2.short}` : voice.name;
  const totalSongs = SONGBOOK.length + uploadedMidis.length + uploadedSongs.length;
  const showMidiChord =
    (midiPlaying || (!isPlaying && midiPositionSec > 0.05)) &&
    (Boolean(midiChordLabel) || Boolean(midiNextChordLabel));
  const midiSourceTag =
    midiChordSource === 'XF' ? 'XF' : midiChordSource === 'TEXT' ? 'TXT' : 'AUTO';

  const tabs: { id: LcdTab; label: string }[] = [
    { id: 'HOME', label: 'HOME' },
    { id: 'STYLE', label: `STYLE (${styles.length})` },
    { id: 'VOICE', label: `VOICE (${VOICES.length})` },
    { id: 'SONG', label: `SONG (${totalSongs})` },
    { id: 'CHORD', label: 'CHORD' },
  ];

  return (
    <div className="lcd-frame-col bg-[#070b12] border-2 border-[#3b475e] rounded-[6px] flex flex-col overflow-hidden shadow-[inset_0_0_12px_rgba(0,180,255,0.22)] min-w-0">
      <div className="flex bg-[#0f172a] border-b border-[#1e293b] h-[18px] shrink-0">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onSwitchTab(tab.id)}
            className={`flex-1 min-w-0 border-r border-[#1e293b] last:border-r-0 text-[7.5px] font-extrabold cursor-pointer whitespace-nowrap overflow-hidden text-ellipsis transition-colors ${
              lcdTab === tab.id
                ? 'bg-gradient-to-b from-[#0284c7] to-[#0369a1] text-white'
                : 'bg-transparent text-[#94a3b8] hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div
        className="lcd-screen-area px-[5px] py-[4px] flex flex-col justify-between overflow-hidden"
        style={{ background: 'radial-gradient(circle at top, #0f294a 0%, #071324 100%)' }}
      >
        {lcdTab === 'HOME' && (
          <div className="grid grid-cols-[1.32fr_1fr] gap-[5px] h-full min-h-0">
            <div className="bg-[rgba(15,35,65,0.75)] border border-[rgba(56,189,248,0.32)] rounded-[4px] px-[6px] py-[4px] flex flex-col justify-between min-w-0 gap-[4px]">
              <div className="flex flex-col gap-[1px] min-w-0">
                <div className="flex items-center justify-between gap-[3px] min-w-0">
                  <span className="text-[7.5px] text-[#7dd3fc] uppercase font-bold truncate leading-none">
                    STYLE ({style.cat})
                  </span>
                  <span className="text-[7px] font-black bg-[#0f172a] border border-[#f59e0b]/70 text-[#fde047] px-[3.5px] py-[0.5px] rounded-[2px] shrink-0 leading-tight">
                    {sectionLabel}
                  </span>
                </div>
                <div
                  title={style.name}
                  className="text-[10.5px] font-extrabold text-[#fde047] truncate leading-[1.3]"
                >
                  {style.name}
                </div>
              </div>

              <div className="flex flex-col gap-[1px] min-w-0 pt-[3px] border-t border-[rgba(56,189,248,0.2)]">
                <div className="flex items-center justify-between gap-[3px] min-w-0">
                  <span className="text-[7.5px] text-[#7dd3fc] uppercase font-bold truncate leading-none">
                    {dualVoiceOn ? 'DUAL R1+R2' : `VOICE (${voice.cat})`}
                  </span>
                  <div className="flex items-center gap-[2px] shrink-0">
                    {arpEnabled && (
                      <span className="text-[6.8px] font-black bg-[#083344] border border-[#22d3ee] text-[#a5f3fc] px-[3px] rounded-[2px] leading-tight">
                        {arpBadgeText}
                      </span>
                    )}
                    {choirEnabled && (
                      <span className="text-[6.8px] font-black bg-[#3b0764] border border-[#d946ef] text-[#f5d0fe] px-[3px] rounded-[2px] leading-tight">
                        CHR
                      </span>
                    )}
                    {leftVoiceOn && (
                      <span className="text-[6.8px] font-black bg-[#064e3b] border border-[#34d399] text-[#a7f3d0] px-[3px] rounded-[2px] leading-tight">
                        LFT
                      </span>
                    )}
                    {activeRegIdx !== null && (
                      <span className="text-[6.8px] font-black bg-[#1e3a8a] border border-[#7dd3fc] text-[#e0f2fe] px-[3px] rounded-[2px] leading-tight">
                        R{activeRegIdx + 1}
                      </span>
                    )}
                  </div>
                </div>
                <div
                  title={activeVoiceText}
                  className="text-[10.5px] font-extrabold text-[#e0f2fe] truncate leading-[1.3]"
                >
                  {activeVoiceText}
                </div>
              </div>
            </div>

            <div
              className={`rounded-[4px] px-[5px] py-[3px] flex flex-col justify-between min-w-0 border ${
                showMidiChord
                  ? 'bg-[rgba(12,42,74,0.88)] border-[rgba(56,189,248,0.58)]'
                  : 'bg-[rgba(15,35,65,0.72)] border-[rgba(56,189,248,0.3)]'
              }`}
            >
              {showMidiChord ? (
                <>
                  <div className="flex justify-between items-center gap-1 min-w-0">
                    <span className="text-[7px] text-[#38bdf8] uppercase font-extrabold truncate">
                      MIDI CHORD · {midiSourceTag}
                    </span>
                    <span className="text-[8px] text-[#94a3b8] font-extrabold tabular-nums shrink-0">
                      {formatClock(midiPositionSec)}
                    </span>
                  </div>
                  <div
                    title={midiChordLabel || 'Intro / Menunggu Chord'}
                    className={`text-[14px] font-black leading-tight truncate ${
                      midiChordLabel === 'N.C.' || !midiChordLabel
                        ? 'text-[#fde047]'
                        : 'text-[#4ade80]'
                    }`}
                  >
                    {midiChordLabel || '---'}
                  </div>
                  <div className="flex justify-between items-center gap-1.5 min-w-0">
                    <span
                      title={midiName}
                      className="text-[7.5px] text-[#cbd5e1] font-semibold truncate"
                    >
                      {midiPlaying ? '▶' : '❚❚'} {midiName || 'MIDI'}
                    </span>
                    {midiNextChordLabel && (
                      <span className="text-[7.8px] font-extrabold text-[#fde047] shrink-0 tabular-nums">
                        NEXT: {midiNextChordLabel}
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="flex justify-between items-center gap-1">
                    <span className="text-[7px] text-[#7dd3fc] uppercase font-bold">CHORD</span>
                    <span className="text-[8px] text-[#94a3b8] font-extrabold tabular-nums">
                      BAR {String(bar).padStart(3, '0')}:{beat + 1}
                    </span>
                  </div>
                  <div className="text-[12.5px] font-extrabold text-[#4ade80] truncate">{chordLabel}</div>
                  <div className="flex justify-between items-center">
                    <span className="text-[8px] text-[#cbd5e1] font-bold tabular-nums">♩={tempo}</span>
                    <div className="flex gap-[3px] items-center">
                      {[0, 1, 2, 3].map((i) => {
                        const isActive = activeBeat === i;
                        return (
                          <span
                            key={i}
                            className={`w-[7px] h-[7px] rounded-full border ${
                              isActive
                                ? i === 0
                                  ? 'bg-[#ef4444] border-[#fca5a5] shadow-[0_0_6px_#ef4444]'
                                  : 'bg-[#22c55e] border-[#86efac] shadow-[0_0_6px_#22c55e]'
                                : 'bg-[#1e293b] border-[#475569]'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {lcdTab === 'STYLE' && (
          <div
            ref={listRef}
            tabIndex={0}
            className="flex flex-col gap-[4px] overflow-y-auto h-full touch-pan-y outline-none pr-[2px] focus:ring-1 focus:ring-inset focus:ring-[rgba(56,189,248,0.65)] rounded-[3px]"
          >
            {styles.map((st, idx) => {
              const isSelected = idx === styleIdx;
              const isCursor = idx === lcdCursorIdx;
              const isCustom =
                idx >= STYLES.length &&
                st.groove === 'custom' &&
                !STYLES.some((builtin) => builtin.id === st.id);
              const rowClass = isSelected
                ? 'bg-gradient-to-r from-[#0284c7] to-[#2563eb] border-[#7dd3fc] text-white'
                : isCursor
                  ? 'bg-[rgba(30,58,138,0.92)] border-[#fde047] text-[#fef08a]'
                  : 'bg-[rgba(15,23,42,0.88)] border-[#1e3a5f] text-[#e2e8f0]';

              if (isCustom) {
                return (
                  <div
                    key={st.id}
                    className={`flex items-stretch shrink-0 min-h-[23px] rounded-[3px] border overflow-hidden ${rowClass}`}
                  >
                    <button
                      type="button"
                      data-lcd-item="true"
                      onMouseEnter={() => onHoverCursor(idx)}
                      onClick={() => onSelectStyle(idx)}
                      className="flex-1 min-w-0 text-[10px] leading-[1.3] font-bold px-[7px] py-[3px] cursor-pointer text-left truncate bg-transparent text-inherit"
                    >
                      {idx + 1}. ★ {st.name} ({st.tempo} BPM)
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteCustomStyle(st.id);
                      }}
                      title="Hapus Style ini"
                      className="px-[6px] text-[8.5px] font-black bg-[#7f1d1d]/80 hover:bg-[#dc2626] text-[#fecaca] hover:text-white cursor-pointer border-l border-white/15 shrink-0"
                    >
                      ✕
                    </button>
                  </div>
                );
              }

              return (
                <button
                  key={st.id}
                  type="button"
                  data-lcd-item="true"
                  onMouseEnter={() => onHoverCursor(idx)}
                  onClick={() => onSelectStyle(idx)}
                  className={`shrink-0 min-h-[23px] text-[10px] leading-[1.3] font-bold px-[7px] py-[3px] rounded-[3px] cursor-pointer text-left truncate border ${rowClass}`}
                >
                  {idx + 1}. {st.name} ({st.tempo} BPM)
                </button>
              );
            })}
            <button
              type="button"
              onClick={onOpenUploadPanel}
              className="shrink-0 min-h-[23px] text-[9.5px] leading-[1.3] font-extrabold px-[7px] py-[3px] rounded-[3px] cursor-pointer text-center truncate border border-dashed border-[#fbbf24] bg-[rgba(146,64,14,0.35)] text-[#fde68a] hover:bg-[rgba(180,83,9,0.55)]"
            >
              + Unggah Style (.sty/.json)
            </button>
          </div>
        )}

        {lcdTab === 'VOICE' && (
          <div
            ref={listRef}
            tabIndex={0}
            className="flex flex-col gap-[4px] overflow-y-auto h-full touch-pan-y outline-none pr-[2px] focus:ring-1 focus:ring-inset focus:ring-[rgba(56,189,248,0.65)] rounded-[3px]"
          >
            {VOICES.map((vc, idx) => {
              const isSelected = idx === voiceIdx;
              const isCursor = idx === lcdCursorIdx;
              return (
                <button
                  key={vc.id}
                  type="button"
                  data-lcd-item="true"
                  onMouseEnter={() => onHoverCursor(idx)}
                  onClick={() => onSelectVoice(idx)}
                  className={`shrink-0 min-h-[24px] flex items-center justify-between gap-2 text-[10px] leading-[1.3] font-bold px-[7px] py-[3.5px] rounded-[3px] cursor-pointer text-left border ${
                    isSelected
                      ? 'bg-gradient-to-r from-[#0284c7] to-[#2563eb] border-[#7dd3fc] text-white'
                      : isCursor
                        ? 'bg-[rgba(30,58,138,0.92)] border-[#fde047] text-[#fef08a]'
                        : 'bg-[rgba(15,23,42,0.88)] border-[#1e3a5f] text-[#e2e8f0]'
                  }`}
                >
                  <span className="truncate">
                    {idx + 1}. {vc.name}
                  </span>
                  <span className="text-[8.5px] font-semibold opacity-75 shrink-0">{vc.cat}</span>
                </button>
              );
            })}
          </div>
        )}

        {lcdTab === 'SONG' && (
          <div
            ref={listRef}
            tabIndex={0}
            className="flex flex-col gap-[4px] overflow-y-auto h-full touch-pan-y outline-none pr-[2px] focus:ring-1 focus:ring-inset focus:ring-[rgba(56,189,248,0.65)] rounded-[3px]"
          >
            {SONGBOOK.map((sg, idx) => {
              const isCursor = idx === lcdCursorIdx;
              return (
                <button
                  key={sg.title}
                  type="button"
                  data-lcd-item="true"
                  onMouseEnter={() => onHoverCursor(idx)}
                  onClick={() => onLoadSongbook(idx)}
                  className={`shrink-0 min-h-[23px] text-[10px] leading-[1.3] font-bold px-[7px] py-[3px] rounded-[3px] cursor-pointer text-left truncate border ${
                    isCursor
                      ? 'bg-[rgba(30,58,138,0.92)] border-[#fde047] text-[#fef08a]'
                      : 'bg-[rgba(15,23,42,0.88)] border-[#1e3a5f] text-[#e2e8f0]'
                  }`}
                >
                  ♪ {sg.title}
                </button>
              );
            })}
            {uploadedMidis.map((midi, mIdx) => {
              const flatIdx = SONGBOOK.length + mIdx;
              const isCursor = flatIdx === lcdCursorIdx;
              return (
                <button
                  key={midi.id}
                  type="button"
                  data-lcd-item="true"
                  onMouseEnter={() => onHoverCursor(flatIdx)}
                  onClick={() => onSelectUploadedMidi(midi)}
                  className={`shrink-0 min-h-[23px] text-[10px] leading-[1.3] font-bold px-[7px] py-[3px] rounded-[3px] cursor-pointer text-left truncate border ${
                    isCursor
                      ? 'bg-[rgba(30,58,138,0.92)] border-[#fde047] text-[#fef08a]'
                      : 'border-[#0284c7] bg-[rgba(2,132,199,0.22)] text-[#bae6fd] hover:bg-[rgba(2,132,199,0.4)]'
                  }`}
                >
                  🎼 MIDI: {midi.name}
                </button>
              );
            })}
            {uploadedSongs.map((song, sIdx) => {
              const flatIdx = SONGBOOK.length + uploadedMidis.length + sIdx;
              const isCursor = flatIdx === lcdCursorIdx;
              return (
                <button
                  key={song.id}
                  type="button"
                  data-lcd-item="true"
                  onMouseEnter={() => onHoverCursor(flatIdx)}
                  onClick={() => onSelectUploadedSong(song.id)}
                  className={`shrink-0 min-h-[23px] text-[10px] leading-[1.3] font-bold px-[7px] py-[3px] rounded-[3px] cursor-pointer text-left truncate border ${
                    isCursor
                      ? 'bg-[rgba(30,58,138,0.92)] border-[#fde047] text-[#fef08a]'
                      : 'border-[#059669] bg-[rgba(5,150,105,0.22)] text-[#a7f3d0] hover:bg-[rgba(5,150,105,0.4)]'
                  }`}
                >
                  🎵 SONG: {song.name}
                </button>
              );
            })}
            <button
              type="button"
              onClick={onOpenUploadPanel}
              className="shrink-0 min-h-[23px] text-[9.5px] leading-[1.3] font-extrabold px-[7px] py-[3px] rounded-[3px] cursor-pointer text-center truncate border border-dashed border-[#38bdf8] bg-[rgba(3,105,161,0.3)] text-[#bae6fd] hover:bg-[rgba(2,132,199,0.45)]"
            >
              + Unggah MIDI / Song
            </button>
          </div>
        )}

        {lcdTab === 'CHORD' && chordGameNode}
      </div>
    </div>
  );
};
