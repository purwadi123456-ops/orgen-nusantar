import React, { useEffect, useRef, useState } from 'react';
import { MidiPartMutes } from '../audio/AudioEngine';
import { ParsedMidiFile } from '../audio/midiParser';
import { parseYoutubeInput } from '../audio/parsers';
import { ChordBookSong } from '../data/chordBookData';
import { ChordType } from '../data/workstationData';
import { ChordBookPanel } from './ChordBookPanel';

export type DockTab = 'YOUTUBE' | 'UPLOAD' | 'CHORDBOOK';

export interface UploadedSongItem {
  id: string;
  name: string;
  url: string;
}

interface YoutubePlayerDockProps {
  visible: boolean;
  activeTab: DockTab;
  onChangeTab: (tab: DockTab) => void;
  uploadedStylesCount: number;
  midiList: ParsedMidiFile[];
  activeMidiId: string;
  midiPlaying: boolean;
  midiPositionSec: number;
  midiDurationSec: number;
  midiTempoScale: number;
  midiMuteMelody: boolean;
  midiPartMutes: MidiPartMutes;
  songList: UploadedSongItem[];
  activeSongId: string;
  uploadNotice: string;
  masterVol: number;
  songVol: number;
  transpose: number;
  panicSignal: number;
  onUploadStyleFiles: (files: FileList) => void;
  onUploadMidiFiles: (files: FileList) => void;
  onUploadSongFiles: (files: FileList) => void;
  onSelectMidi: (midi: ParsedMidiFile) => void;
  onTogglePlayMidi: () => void;
  onStopMidi: () => void;
  onSeekMidi: (sec: number) => void;
  onChangeMidiTempoScale: (scale: number) => void;
  onToggleMidiMuteMelody: () => void;
  onToggleMidiPartMute: (part: keyof MidiPartMutes) => void;
  onDeleteMidi: (id: string) => void;
  onSelectSong: (songId: string) => void;
  onDeleteSong: (id: string) => void;
  onLoadChordBookSong: (song: ChordBookSong) => void;
  onTriggerChordFromBook: (root: number, type: ChordType, label: string) => void;
}

function formatTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const YoutubePlayerDock: React.FC<YoutubePlayerDockProps> = ({
  visible,
  activeTab,
  onChangeTab,
  uploadedStylesCount,
  midiList,
  activeMidiId,
  midiPlaying,
  midiPositionSec,
  midiDurationSec,
  midiTempoScale,
  midiMuteMelody,
  midiPartMutes,
  songList,
  activeSongId,
  uploadNotice,
  masterVol,
  songVol,
  transpose,
  panicSignal,
  onUploadStyleFiles,
  onUploadMidiFiles,
  onUploadSongFiles,
  onSelectMidi,
  onTogglePlayMidi,
  onStopMidi,
  onSeekMidi,
  onChangeMidiTempoScale,
  onToggleMidiMuteMelody,
  onToggleMidiPartMute,
  onDeleteMidi,
  onSelectSong,
  onDeleteSong,
  onLoadChordBookSong,
  onTriggerChordFromBook,
}) => {
  const [ytInput, setYtInput] = useState('');
  const [videoId, setVideoId] = useState('');
  const [playlistId, setPlaylistId] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [chordBookExpanded, setChordBookExpanded] = useState(false);
  const [notice, setNotice] = useState<string>('');
  const [searchQueryForLink, setSearchQueryForLink] = useState('');
  const [floatPos, setFloatPos] = useState<{ x: number; y: number } | null>(null);
  const floatBoxRef = useRef<HTMLDivElement | null>(null);
  const dragOffsetRef = useRef<{ dx: number; dy: number } | null>(null);

  // Local Audio Song player state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [songPlaying, setSongPlaying] = useState(false);
  const [songTime, setSongTime] = useState(0);
  const [songDuration, setSongDuration] = useState(0);
  const [playerMode, setPlayerMode] = useState<'MIDI' | 'SONG'>('MIDI');

  // File input refs
  const styleInputRef = useRef<HTMLInputElement | null>(null);
  const midiInputRef = useRef<HTMLInputElement | null>(null);
  const songInputRef = useRef<HTMLInputElement | null>(null);

  const activeSong = songList.find((s) => s.id === activeSongId) || null;
  const activeMidi = midiList.find((m) => m.id === activeMidiId) || null;

  useEffect(() => {
    if (activeSongId) setPlayerMode('SONG');
  }, [activeSongId]);

  useEffect(() => {
    if (activeMidiId) setPlayerMode('MIDI');
  }, [activeMidiId]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.volume = Math.max(0, Math.min(1, (masterVol / 100) * (songVol / 100)));
  }, [masterVol, songVol, activeSong]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    if (!activeSong) {
      el.pause();
      el.removeAttribute('src');
      el.load();
      setSongPlaying(false);
      setSongTime(0);
      setSongDuration(0);
      return;
    }
    el.src = activeSong.url;
    el.volume = Math.max(0, Math.min(1, (masterVol / 100) * (songVol / 100)));
    el.currentTime = 0;
    setSongTime(0);
    el.play()
      .then(() => setSongPlaying(true))
      .catch(() => setSongPlaying(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSong]);

  useEffect(() => {
    if (panicSignal > 0) {
      const el = audioRef.current;
      if (el) {
        el.pause();
        el.currentTime = 0;
      }
      setSongPlaying(false);
      setSongTime(0);
    }
  }, [panicSignal]);

  const handleToggleSongPlay = () => {
    const el = audioRef.current;
    if (!el || !activeSong) return;
    if (el.paused) {
      el.play()
        .then(() => setSongPlaying(true))
        .catch(() => setSongPlaying(false));
    } else {
      el.pause();
      setSongPlaying(false);
    }
  };

  const handleStopSong = () => {
    const el = audioRef.current;
    if (!el) return;
    el.pause();
    el.currentTime = 0;
    setSongPlaying(false);
    setSongTime(0);
  };

  const handleSeekSong = (val: number) => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = val;
    setSongTime(val);
  };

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

  const handleStartDragFloat = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, a')) return;
    const box = floatBoxRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    dragOffsetRef.current = { dx: e.clientX - rect.left, dy: e.clientY - rect.top };
    setFloatPos({ x: rect.left, y: rect.top });
  };

  if (!visible) return null;

  const hasActiveMedia = Boolean(videoId || playlistId);

  const embedUrl = (() => {
    if (videoId) {
      const listParam = playlistId ? `&list=${encodeURIComponent(playlistId)}` : '';
      return `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0&playsinline=1${listParam}`;
    }
    if (playlistId) {
      return `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(playlistId)}&autoplay=1&rel=0&playsinline=1`;
    }
    return '';
  })();

  const externalUrl = (() => {
    if (videoId) {
      return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}${
        playlistId ? `&list=${encodeURIComponent(playlistId)}` : ''
      }`;
    }
    if (playlistId) {
      return `https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}`;
    }
    const q = (searchQueryForLink || ytInput.trim() || 'karaoke dangdut campursari') + ' karaoke';
    return `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;
  })();

  const handleLoadYoutube = () => {
    const raw = ytInput.trim();
    if (!raw) {
      setNotice('Tempel link YouTube (youtu.be / watch?v=...) atau ID 11 karakter.');
      return;
    }

    const parsed = parseYoutubeInput(raw);
    if (parsed.videoId || parsed.playlistId) {
      setVideoId(parsed.videoId);
      setPlaylistId(parsed.playlistId);
      setNotice('');
      setSearchQueryForLink('');
      setExpanded(true);
      window.setTimeout(() => window.focus(), 180);
    } else {
      setVideoId('');
      setPlaylistId('');
      setExpanded(false);
      setSearchQueryForLink(raw);
      setNotice('Bukan link/ID YouTube. Klik "Cari di YT ↗" lalu tempel link videonya di sini.');
    }
  };

  const handleStopYoutube = () => {
    setVideoId('');
    setPlaylistId('');
    setExpanded(false);
    setNotice('Pemutar karaoke dihentikan.');
    window.focus();
  };

  return (
    <>
      {/* Hidden persistent audio element for uploaded Song (.mp3/.wav/.ogg/.m4a) */}
      <audio
        ref={audioRef}
        onTimeUpdate={(e) => setSongTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setSongDuration(e.currentTarget.duration || 0)}
        onEnded={() => setSongPlaying(false)}
        className="hidden"
      />

      {/* Hidden file inputs */}
      <input
        ref={styleInputRef}
        type="file"
        accept=".sty,.prs,.bcs,.sst,.pcs,.fps,.tus,.stl,.pat,.ckf,.ac7,.set,.mid,.midi,.json"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onUploadStyleFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />
      <input
        ref={midiInputRef}
        type="file"
        accept=".mid,.midi,.kar,.rmi,.smf,.sty"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onUploadMidiFiles(e.target.files);
            setPlayerMode('MIDI');
          }
          e.target.value = '';
        }}
      />
      <input
        ref={songInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onUploadSongFiles(e.target.files);
            setPlayerMode('SONG');
          }
          e.target.value = '';
        }}
      />

      <div className="dock-panel-col bg-[#090d16] border-2 border-[#3b475e] rounded-[6px] flex flex-col overflow-hidden shadow-[inset_0_0_10px_rgba(2,132,199,0.18)] min-w-0">
        {/* Triple Tab Header: Upload | YouTube | Buku Chord */}
        <div className="flex bg-[#0f172a] border-b border-[#1e293b] h-[18px] shrink-0">
          <button
            type="button"
            onClick={() => onChangeTab('UPLOAD')}
            className={`flex-[1.15] min-w-0 border-r border-[#1e293b] text-[6.9px] font-extrabold cursor-pointer whitespace-nowrap overflow-hidden text-ellipsis transition-colors px-[3px] ${
              activeTab === 'UPLOAD'
                ? 'bg-gradient-to-b from-[#0284c7] to-[#0369a1] text-white'
                : 'bg-transparent text-[#94a3b8] hover:text-white'
            }`}
          >
            📂 UNGGAH
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('YOUTUBE')}
            className={`flex-1 min-w-0 border-r border-[#1e293b] text-[6.9px] font-extrabold cursor-pointer whitespace-nowrap overflow-hidden text-ellipsis transition-colors flex items-center justify-center gap-[2px] px-[3px] ${
              activeTab === 'YOUTUBE'
                ? 'bg-gradient-to-b from-[#dc2626] to-[#991b1b] text-white'
                : 'bg-transparent text-[#94a3b8] hover:text-white'
            }`}
          >
            <span>🎬 YOUTUBE</span>
            {hasActiveMedia && (
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  setExpanded((v) => !v);
                }}
                className="bg-[#0f172a]/85 border border-[#fca5a5] text-[#fef2f2] text-[6.2px] px-[2.5px] rounded-[2px]"
              >
                {expanded ? '↙' : '⛶'}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('CHORDBOOK')}
            className={`flex-[1.15] min-w-0 text-[6.9px] font-extrabold cursor-pointer whitespace-nowrap overflow-hidden text-ellipsis transition-colors flex items-center justify-center gap-[2px] px-[3px] ${
              activeTab === 'CHORDBOOK'
                ? 'bg-gradient-to-b from-[#d97706] to-[#92400e] text-[#fef3c7]'
                : 'bg-transparent text-[#fbbf24] hover:text-white'
            }`}
          >
            <span>📖 BUKU CHORD</span>
            {activeTab === 'CHORDBOOK' && (
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  setChordBookExpanded((v) => !v);
                }}
                title="Perbesar / Kecilkan Buku Chord"
                className="bg-[#0f172a]/85 border border-[#fde68a] text-[#fef3c7] text-[6.2px] px-[2.5px] rounded-[2px]"
              >
                {chordBookExpanded ? '↙' : '⛶'}
              </span>
            )}
          </button>
        </div>

        {/* TAB 1: UNGGAH STYLE / MIDI / SONG */}
        {activeTab === 'UPLOAD' && (
          <div className="dock-body-area px-[5px] py-[4px] flex flex-col justify-between gap-[3px] overflow-hidden bg-[#0b111e]">
            {/* 3 Dedicated Upload Buttons */}
            <div className="grid grid-cols-3 gap-[3px] shrink-0">
              <button
                type="button"
                onClick={() => styleInputRef.current?.click()}
                className="bg-gradient-to-b from-[#b45309] to-[#92400e] hover:from-[#d97706] hover:to-[#b45309] border border-[#fbbf24] text-[#fef3c7] text-[7.2px] font-extrabold h-[19px] rounded-[3px] cursor-pointer whitespace-nowrap truncate px-[3px]"
                title="Unggah semua Style Yamaha/Korg/Roland/Casio (.sty/.prs/.stl/.ckf/.ac7/.set/.mid/.json)"
              >
                + STYLE{uploadedStylesCount > 0 ? ` (${uploadedStylesCount})` : ''}
              </button>
              <button
                type="button"
                onClick={() => midiInputRef.current?.click()}
                className="bg-gradient-to-b from-[#0284c7] to-[#0369a1] hover:from-[#0ea5e9] hover:to-[#0284c7] border border-[#7dd3fc] text-white text-[7.2px] font-extrabold h-[19px] rounded-[3px] cursor-pointer whitespace-nowrap truncate px-[3px]"
                title="Unggah semua MIDI (.mid / .midi / .kar / .rmi / .smf)"
              >
                + MIDI{midiList.length > 0 ? ` (${midiList.length})` : ''}
              </button>
              <button
                type="button"
                onClick={() => songInputRef.current?.click()}
                className="bg-gradient-to-b from-[#059669] to-[#047857] hover:from-[#10b981] hover:to-[#059669] border border-[#6ee7b7] text-[#ecfdf5] text-[7.2px] font-extrabold h-[19px] rounded-[3px] cursor-pointer whitespace-nowrap truncate px-[3px]"
                title="Unggah file Lagu Audio (.mp3 / .wav / .ogg / .m4a)"
              >
                + SONG{songList.length > 0 ? ` (${songList.length})` : ''}
              </button>
            </div>

            {/* Active MIDI / SONG Player Box */}
            <div className="flex-1 min-h-0 bg-[#0f172a] border border-[#1e3a5f] rounded-[4px] px-[5px] py-[3px] flex flex-col justify-between gap-[2px] overflow-hidden">
              {(activeMidi || activeSong) ? (
                <>
                  {/* Mode switcher if both MIDI and Song uploaded */}
                  <div className="flex items-center justify-between gap-[4px] min-w-0">
                    <div className="flex items-center gap-[3px] min-w-0">
                      {activeMidi && (
                        <button
                          type="button"
                          onClick={() => setPlayerMode('MIDI')}
                          className={`text-[6.8px] font-extrabold px-[4px] py-[0.5px] rounded-[2px] border cursor-pointer shrink-0 ${
                            playerMode === 'MIDI'
                              ? 'bg-[#0284c7] border-[#7dd3fc] text-white'
                              : 'bg-[#1e293b] border-[#334155] text-[#94a3b8]'
                          }`}
                        >
                          MIDI
                        </button>
                      )}
                      {activeSong && (
                        <button
                          type="button"
                          onClick={() => setPlayerMode('SONG')}
                          className={`text-[6.8px] font-extrabold px-[4px] py-[0.5px] rounded-[2px] border cursor-pointer shrink-0 ${
                            playerMode === 'SONG'
                              ? 'bg-[#059669] border-[#6ee7b7] text-white'
                              : 'bg-[#1e293b] border-[#334155] text-[#94a3b8]'
                          }`}
                        >
                          SONG
                        </button>
                      )}
                      <span className="text-[7.8px] font-extrabold text-[#fde047] truncate">
                        {playerMode === 'MIDI' && activeMidi
                          ? `${activeMidi.name} (${activeMidi.bpm} BPM)`
                          : activeSong?.name || activeMidi?.name}
                      </span>
                    </div>

                    <div className="flex items-center gap-[2px] shrink-0">
                      {playerMode === 'MIDI' && activeMidi ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onChangeMidiTempoScale(midiTempoScale - 0.05)}
                            title="Perlambat Tempo MIDI"
                            className="bg-[#1e293b] hover:bg-[#334155] border border-[#475569] text-[#cbd5e1] text-[7px] font-extrabold px-[3px] h-[16px] rounded-[2px] cursor-pointer"
                          >
                            −
                          </button>
                          <button
                            type="button"
                            onClick={() => onChangeMidiTempoScale(1.0)}
                            title="Reset Tempo MIDI ke 100%"
                            className="bg-[#0b111e] border border-[#334155] text-[#7dd3fc] text-[6.5px] font-extrabold px-[3px] h-[16px] rounded-[2px] cursor-pointer tabular-nums"
                          >
                            {Math.round(midiTempoScale * 100)}%
                          </button>
                          <button
                            type="button"
                            onClick={() => onChangeMidiTempoScale(midiTempoScale + 0.05)}
                            title="Percepat Tempo MIDI"
                            className="bg-[#1e293b] hover:bg-[#334155] border border-[#475569] text-[#cbd5e1] text-[7px] font-extrabold px-[3px] h-[16px] rounded-[2px] cursor-pointer"
                          >
                            +
                          </button>
                          <button
                            type="button"
                            onClick={onToggleMidiMuteMelody}
                            title="Mode Minus-One: Bisukan suara Melodi/Vokal MIDI agar bisa main solo atau karaoke"
                            className={`text-[6.5px] font-extrabold px-[3.5px] h-[16px] rounded-[2px] cursor-pointer border ${
                              midiMuteMelody
                                ? 'bg-[#d97706] border-[#fde68a] text-white'
                                : 'bg-[#1e293b] border-[#475569] text-[#cbd5e1] hover:border-[#fbbf24]'
                            }`}
                          >
                            {midiMuteMelody ? '🎤-1' : '🎤ON'}
                          </button>
                          <button
                            type="button"
                            onClick={onTogglePlayMidi}
                            className="bg-[#0284c7] hover:bg-[#0ea5e9] border border-[#7dd3fc] text-white text-[7px] font-extrabold px-[5px] h-[16px] rounded-[3px] cursor-pointer"
                          >
                            {midiPlaying ? '⏸' : '▶'}
                          </button>
                          <button
                            type="button"
                            onClick={onStopMidi}
                            className="bg-[#334155] hover:bg-[#475569] border border-[#64748b] text-white text-[7px] font-extrabold px-[4px] h-[16px] rounded-[3px] cursor-pointer"
                          >
                            ⏹
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteMidi(activeMidi.id)}
                            title="Hapus MIDI ini"
                            className="bg-[#7f1d1d] hover:bg-[#991b1b] border border-[#fca5a5] text-white text-[6.8px] font-extrabold px-[3.5px] h-[16px] rounded-[3px] cursor-pointer"
                          >
                            ✕
                          </button>
                        </>
                      ) : activeSong ? (
                        <>
                          <button
                            type="button"
                            onClick={handleToggleSongPlay}
                            className="bg-[#059669] hover:bg-[#10b981] border border-[#6ee7b7] text-white text-[7px] font-extrabold px-[5px] h-[16px] rounded-[3px] cursor-pointer"
                          >
                            {songPlaying ? '⏸' : '▶'}
                          </button>
                          <button
                            type="button"
                            onClick={handleStopSong}
                            className="bg-[#334155] hover:bg-[#475569] border border-[#64748b] text-white text-[7px] font-extrabold px-[4px] h-[16px] rounded-[3px] cursor-pointer"
                          >
                            ⏹
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteSong(activeSong.id)}
                            title="Hapus Lagu ini"
                            className="bg-[#7f1d1d] hover:bg-[#991b1b] border border-[#fca5a5] text-white text-[6.8px] font-extrabold px-[3.5px] h-[16px] rounded-[3px] cursor-pointer"
                          >
                            ✕
                          </button>
                        </>
                      ) : null}
                    </div>
                  </div>

                  {/* Seek Bar + Elapsed / Total Time */}
                  <div className="flex items-center gap-[4px]">
                    <span className="text-[7px] text-[#94a3b8] font-bold tabular-nums shrink-0">
                      {formatTime(playerMode === 'MIDI' && activeMidi ? midiPositionSec : songTime)}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={
                        playerMode === 'MIDI' && activeMidi
                          ? Math.max(1, midiDurationSec)
                          : Math.max(1, songDuration)
                      }
                      step={0.1}
                      value={playerMode === 'MIDI' && activeMidi ? midiPositionSec : songTime}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        if (playerMode === 'MIDI' && activeMidi) onSeekMidi(val);
                        else handleSeekSong(val);
                      }}
                      className="flex-1 h-[4px] accent-[#38bdf8] cursor-pointer"
                    />
                    <span className="text-[7px] text-[#94a3b8] font-bold tabular-nums shrink-0">
                      {formatTime(playerMode === 'MIDI' && activeMidi ? midiDurationSec : songDuration)}
                    </span>
                  </div>

                  {/* Quick Per-Instrument Mute Strip for Active MIDI */}
                  {playerMode === 'MIDI' && activeMidi && (
                    <div className="flex items-center gap-[2px] overflow-x-auto touch-pan-x">
                      <span className="text-[6.4px] font-extrabold text-[#94a3b8] shrink-0 mr-[1px]">
                        MUTE:
                      </span>
                      {(
                        [
                          { key: 'drums', label: '🥁DRM', tip: 'Bisukan Kendang / Drum MIDI (Ch 10)' },
                          { key: 'bass', label: '🎸BAS', tip: 'Bisukan Bass MIDI' },
                          { key: 'chord', label: '🎹CHD', tip: 'Bisukan Gitar / Piano / Chord MIDI' },
                          { key: 'pad', label: '🎻PAD', tip: 'Bisukan Strings / Pad MIDI' },
                          { key: 'lead', label: '🎺LED', tip: 'Bisukan Lead / Brass / Suling MIDI' },
                        ] as const
                      ).map((item) => {
                        const muted = midiPartMutes[item.key];
                        return (
                          <button
                            key={item.key}
                            type="button"
                            title={item.tip}
                            onClick={() => onToggleMidiPartMute(item.key)}
                            className={`text-[6.3px] font-extrabold px-[3.5px] py-[0.5px] rounded-[2px] border cursor-pointer shrink-0 leading-tight ${
                              muted
                                ? 'bg-[#7f1d1d] border-[#f87171] text-[#fecaca] line-through'
                                : 'bg-[#1e293b] border-[#334155] text-[#cbd5e1] hover:border-[#38bdf8]'
                            }`}
                          >
                            {item.label}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Quick Selector for multiple uploaded files */}
                  {(midiList.length > 1 || songList.length > 1) && (
                    <div className="flex gap-[2px] overflow-x-auto touch-pan-x pb-[1px]">
                      {playerMode === 'MIDI'
                        ? midiList.map((m) => (
                            <div
                              key={m.id}
                              className={`inline-flex items-center rounded-[2px] border shrink-0 overflow-hidden ${
                                m.id === activeMidiId
                                  ? 'bg-[#0369a1] border-[#7dd3fc] text-white'
                                  : 'bg-[#1e293b] border-[#334155] text-[#cbd5e1]'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => onSelectMidi(m)}
                                className="text-[6.8px] font-bold px-[4px] py-[0.5px] truncate max-w-[82px] cursor-pointer bg-transparent text-inherit"
                              >
                                🎼 {m.name}
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteMidi(m.id)}
                                title="Hapus MIDI"
                                className="text-[6.5px] font-black px-[3px] py-[0.5px] hover:bg-[#991b1b] hover:text-white cursor-pointer border-l border-white/20"
                              >
                                ✕
                              </button>
                            </div>
                          ))
                        : songList.map((sg) => (
                            <div
                              key={sg.id}
                              className={`inline-flex items-center rounded-[2px] border shrink-0 overflow-hidden ${
                                sg.id === activeSongId
                                  ? 'bg-[#047857] border-[#6ee7b7] text-white'
                                  : 'bg-[#1e293b] border-[#334155] text-[#cbd5e1]'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => onSelectSong(sg.id)}
                                className="text-[6.8px] font-bold px-[4px] py-[0.5px] truncate max-w-[82px] cursor-pointer bg-transparent text-inherit"
                              >
                                🎵 {sg.name}
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteSong(sg.id)}
                                title="Hapus Lagu"
                                className="text-[6.5px] font-black px-[3px] py-[0.5px] hover:bg-[#991b1b] hover:text-white cursor-pointer border-l border-white/20"
                              >
                                ✕
                              </button>
                            </div>
                          ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-center px-[4px] gap-[2px]">
                  <div className="text-[7.5px] font-bold text-[#e2e8f0]">
                    {uploadNotice || 'Unggah Style (.sty/.json), MIDI (.mid), atau Lagu (.mp3/.wav)'}
                  </div>
                  <div className="text-[6.8px] text-[#7dd3fc]">
                    Style otomatis masuk daftar LCD &bull; MIDI diputar dengan Kendang Jawa/Dangdut!
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: YOUTUBE KARAOKE */}
        {activeTab === 'YOUTUBE' && (
          <div className="dock-body-area px-[5px] py-[3px] flex flex-col gap-[3px] overflow-hidden bg-[#0b111e]">
            <div className="flex gap-[2.5px] items-center h-[18px] shrink-0 min-w-0">
              <input
                type="text"
                value={ytInput}
                onChange={(e) => setYtInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleLoadYoutube();
                    e.stopPropagation();
                  }
                }}
                placeholder="Tempel Link YouTube (watch?v= / youtu.be / shorts) atau ID..."
                className="allow-select flex-1 min-w-[55px] h-[17px] bg-[#1e293b] border border-[#475569] focus:border-[#f87171] text-white text-[7.5px] px-[4px] rounded-[3px] outline-none"
              />
              <button
                type="button"
                onClick={handleLoadYoutube}
                className="bg-[#dc2626] hover:bg-[#ef4444] border border-[#f87171] text-white text-[7px] font-extrabold px-[4px] h-[17px] rounded-[3px] cursor-pointer whitespace-nowrap shrink-0"
              >
                ▶ PUTAR
              </button>
              <a
                href={externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Buka langsung di YouTube"
                className="inline-flex items-center justify-center bg-[#0369a1] hover:bg-[#0284c7] border border-[#38bdf8] text-white text-[7px] font-extrabold px-[4px] h-[17px] rounded-[3px] cursor-pointer whitespace-nowrap shrink-0 no-underline"
              >
                ↗ YT
              </a>
              <button
                type="button"
                onClick={handleStopYoutube}
                title="Hentikan video"
                className="bg-[#334155] hover:bg-[#475569] border border-[#64748b] text-white text-[7px] font-extrabold px-[4px] h-[17px] rounded-[3px] cursor-pointer whitespace-nowrap shrink-0"
              >
                ⏹
              </button>
            </div>

            <div className="yt-player-area relative bg-black rounded-[3px] overflow-hidden border border-[#334155]">
              {hasActiveMedia && !expanded ? (
                <iframe
                  key={`dock-${embedUrl}`}
                  src={embedUrl}
                  title="YouTube Karaoke Player"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                  className="w-full h-full border-0 block"
                />
              ) : hasActiveMedia && expanded ? (
                <div className="flex flex-col items-center justify-center h-full bg-[#0f172a] text-[#e2e8f0] text-[7.5px] text-center px-[6px] gap-[3px]">
                  <div className="text-[#4ade80] font-bold">▶ Video sedang diputar di layar mengambang</div>
                  <div className="flex items-center gap-[4px]">
                    <button
                      type="button"
                      onClick={() => setExpanded(false)}
                      className="bg-[#1e293b] hover:bg-[#334155] border border-[#475569] text-[#f8fafc] px-[5px] py-[1px] rounded-[3px] text-[7px] font-bold cursor-pointer"
                    >
                      ↙ Kembalikan ke Dock
                    </button>
                    <button
                      type="button"
                      onClick={handleStopYoutube}
                      className="bg-[#991b1b] hover:bg-[#b91c1c] border border-[#ef4444] text-white px-[5px] py-[1px] rounded-[3px] text-[7px] font-bold cursor-pointer"
                    >
                      ⏹ Stop
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-[#cbd5e1] text-[7.5px] text-center px-[6px] py-[2px] leading-[1.25] gap-[2px]">
                  {notice ? (
                    <>
                      <div className="text-[#fde047] font-semibold">{notice}</div>
                      {searchQueryForLink && (
                        <a
                          href={externalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-block bg-[#dc2626] hover:bg-[#ef4444] text-white px-[6px] py-[1px] rounded-[3px] text-[7px] font-extrabold no-underline"
                        >
                          Cari &quot;{searchQueryForLink}&quot; di YouTube ↗
                        </a>
                      )}
                    </>
                  ) : (
                    <>
                      <div>
                        Tempel <b>Link YouTube Karaoke</b> di atas lalu klik <b>▶ PUTAR</b>.
                      </div>
                      <div className="text-[#fbbf24]">
                        Video otomatis tampil 16:9 agar lirik &amp; tombol play mudah diakses sambil bermain orgen.
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: BUKU CHORD & LIRIK POP / JAWA */}
        {activeTab === 'CHORDBOOK' && (
          <ChordBookPanel
            transpose={transpose}
            expanded={chordBookExpanded}
            onToggleExpand={() => setChordBookExpanded((v) => !v)}
            onLoadSongSetup={onLoadChordBookSong}
            onTriggerChord={onTriggerChordFromBook}
          />
        )}
      </div>

      {/* Expandable & Draggable 16:9 Floating Mini-Theatre Player */}
      {hasActiveMedia && expanded && (
        <div
          ref={floatBoxRef}
          style={
            floatPos
              ? { left: `${floatPos.x}px`, top: `${floatPos.y}px` }
              : { top: '28px', right: '10px' }
          }
          className="fixed z-[950] w-[320px] sm:w-[400px] bg-[#0b111e] border-2 border-[#ef4444] rounded-[8px] overflow-hidden shadow-[0_14px_34px_rgba(0,0,0,0.85)] flex flex-col"
        >
          <div
            onPointerDown={handleStartDragFloat}
            title="Seret bagian ini untuk memindahkan layar YouTube"
            className="flex items-center justify-between px-[8px] py-[4px] bg-gradient-to-r from-[#991b1b] to-[#dc2626] text-white text-[10px] font-extrabold gap-[6px] cursor-move touch-none"
          >
            <span className="truncate">✥ YOUTUBE KARAOKE PLAYER</span>
            <div className="flex items-center gap-[4px] shrink-0">
              <a
                href={externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-[#0f172a]/85 hover:bg-[#0f172a] border border-[#7dd3fc] text-[#bae6fd] px-[5px] py-[1px] rounded-[3px] text-[9px] font-bold no-underline"
              >
                ↗ YT
              </a>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="bg-[#0f172a]/85 hover:bg-[#0f172a] border border-[#cbd5e1] text-white px-[5px] py-[1px] rounded-[3px] text-[9px] font-bold cursor-pointer"
              >
                ↙ KECILKAN
              </button>
              <button
                type="button"
                onClick={handleStopYoutube}
                className="bg-[#0f172a]/85 hover:bg-[#7f1d1d] border border-[#fca5a5] text-white px-[5px] py-[1px] rounded-[3px] text-[9px] font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
          </div>

          <div className="relative w-full aspect-video bg-black">
            <iframe
              key={`float-${embedUrl}`}
              src={embedUrl}
              title="YouTube Karaoke Floating Player"
              referrerPolicy="strict-origin-when-cross-origin"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              className="w-full h-full border-0 block"
            />
          </div>

          <div className="px-[8px] py-[3px] bg-[#0f172a] border-t border-[#1e293b] text-[9px] text-[#cbd5e1] flex items-center justify-between gap-[6px]">
            <span className="truncate">Video tidak bisa di-embed pemilik?</span>
            <a
              href={externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#38bdf8] hover:underline font-bold whitespace-nowrap"
            >
              Putar di YouTube ↗
            </a>
          </div>
        </div>
      )}
    </>
  );
};
