import React, { useEffect, useRef, useState } from 'react';
import { audioEngine } from '../audio/AudioEngine';
import { MidiDeviceStatus } from '../audio/webMidi';
import { DockTab } from './YoutubePlayerDock';

interface TopBarProps {
  dockVisible: boolean;
  dockTab: DockTab;
  audioReady: boolean;
  isPlaying: boolean;
  beat: number;
  tempo: number;
  isRecording: boolean;
  eqDspOpen: boolean;
  eqDspActive: boolean;
  rhythmEditorOpen: boolean;
  arpOpen: boolean;
  arpEnabled: boolean;
  choirOpen: boolean;
  choirEnabled: boolean;
  manualOpen: boolean;
  midiStatus: MidiDeviceStatus;
  onRequestLandscape: () => void;
  onSelectDockTab: (tab: DockTab) => void;
  onConnectWebMidi: () => void;
  onToggleEqDsp: () => void;
  onToggleRhythmEditor: () => void;
  onToggleArpPanel: () => void;
  onToggleChoirPanel: () => void;
  onToggleManual: () => void;
  onToggleRecord: () => void;
  onInitAudio: () => void;
  onPanic: () => void;
  onRequestFactoryReset: () => void;
}

const StereoPeakMeter: React.FC<{ audioReady: boolean }> = ({ audioReady }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let smoothL = 0;
    let smoothR = 0;
    let peakL = 0;
    let peakR = 0;
    let holdFramesL = 0;
    let holdFramesR = 0;
    let clipFramesL = 0;
    let clipFramesR = 0;

    const segments = 14;
    const drawChannel = (
      y: number,
      barH: number,
      level: number,
      peak: number,
      isClipping: boolean,
      w: number,
    ) => {
      const gap = 1.5;
      const segW = (w - gap * (segments - 1)) / segments;
      const activeFloat = level * segments;
      const peakIdx = peak > 0.02 ? Math.min(segments - 1, Math.floor(peak * segments)) : -1;

      for (let i = 0; i < segments; i++) {
        const x = i * (segW + gap);
        const isRed = i >= 12;
        const isAmber = i >= 9 && i < 12;

        // Unlit base LED segment
        ctx.fillStyle = isRed ? '#2a1216' : isAmber ? '#291e0d' : '#112224';
        ctx.fillRect(x, y, segW, barH);

        // Smooth sub-segment illumination
        const segFill = Math.max(0, Math.min(1, activeFloat - i));
        if (segFill > 0.03) {
          if (isRed) {
            ctx.fillStyle = `rgba(239, 68, 68, ${0.35 + segFill * 0.65})`;
          } else if (isAmber) {
            ctx.fillStyle = `rgba(245, 158, 11, ${0.35 + segFill * 0.65})`;
          } else {
            ctx.fillStyle = `rgba(16, 185, 129, ${0.35 + segFill * 0.65})`;
          }
          ctx.fillRect(x, y, segW, barH);
        }

        // Peak hold floating LED indicator
        if (i === peakIdx) {
          ctx.fillStyle = isClipping || isRed ? '#ff4d4f' : isAmber ? '#fde047' : '#67e8f9';
          ctx.fillRect(x, y, segW, barH);
        }
      }
    };

    const renderFrame = () => {
      const { left, right, leftClip, rightClip } = audioReady
        ? audioEngine.getStereoLevels()
        : { left: 0, right: 0, leftClip: false, rightClip: false };

      // Smooth studio VU ballistics: fast attack, fluid logarithmic-feeling decay
      smoothL = left > smoothL ? smoothL + (left - smoothL) * 0.62 : smoothL * 0.85;
      smoothR = right > smoothR ? smoothR + (right - smoothR) * 0.62 : smoothR * 0.85;
      if (smoothL < 0.004) smoothL = 0;
      if (smoothR < 0.004) smoothR = 0;

      // Peak hold with smooth release
      if (smoothL >= peakL) {
        peakL = smoothL;
        holdFramesL = 24;
      } else if (holdFramesL > 0) {
        holdFramesL--;
      } else {
        peakL = Math.max(0, peakL - 0.018);
      }

      if (smoothR >= peakR) {
        peakR = smoothR;
        holdFramesR = 24;
      } else if (holdFramesR > 0) {
        holdFramesR--;
      } else {
        peakR = Math.max(0, peakR - 0.018);
      }

      if (leftClip) clipFramesL = 18;
      else if (clipFramesL > 0) clipFramesL--;

      if (rightClip) clipFramesR = 18;
      else if (clipFramesR > 0) clipFramesR--;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      drawChannel(1, 5, smoothL, peakL, clipFramesL > 0, w);
      drawChannel(8, 5, smoothR, peakR, clipFramesR > 0, w);

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [audioReady]);

  return (
    <div
      title="Stereo Master Output Level Meter (L / R) dengan Peak Hold"
      className="hidden sm:flex items-center gap-[4px] bg-[#070a10] border border-[#2d3748] rounded-[4px] px-[5px] py-[1.5px] h-[17px] shrink-0"
    >
      <div className="flex flex-col justify-between h-[13px] font-mono text-[6.5px] font-bold leading-none text-[#64748b] select-none">
        <span>L</span>
        <span>R</span>
      </div>
      <canvas
        ref={canvasRef}
        width={156}
        height={14}
        className="w-[78px] h-[14px] block"
        aria-label="Stereo Master Peak Level Meter"
      />
    </div>
  );
};

export const TopBar: React.FC<TopBarProps> = ({
  dockVisible,
  dockTab,
  audioReady,
  isPlaying,
  beat,
  tempo,
  isRecording,
  eqDspOpen,
  eqDspActive,
  rhythmEditorOpen,
  arpOpen,
  arpEnabled,
  choirOpen,
  choirEnabled,
  manualOpen,
  midiStatus,
  onRequestLandscape,
  onSelectDockTab,
  onConnectWebMidi,
  onToggleEqDsp,
  onToggleRhythmEditor,
  onToggleArpPanel,
  onToggleChoirPanel,
  onToggleManual,
  onToggleRecord,
  onInitAudio,
  onPanic,
  onRequestFactoryReset,
}) => {
  // Subtle standby tempo beat preview when arranger is stopped (just like Yamaha PSR-SX LEDs)
  const [idleBeat, setIdleBeat] = useState(1);
  const [idleFlash, setIdleFlash] = useState(false);

  useEffect(() => {
    if (isPlaying) {
      setIdleFlash(false);
      return;
    }
    const intervalMs = Math.max(220, Math.round(60000 / Math.max(50, Math.min(240, tempo))));
    let pulseTimeout = 0;
    const tick = () => {
      setIdleBeat((prev) => (prev % 4) + 1);
      setIdleFlash(true);
      window.clearTimeout(pulseTimeout);
      pulseTimeout = window.setTimeout(() => setIdleFlash(false), Math.min(130, intervalMs * 0.32));
    };
    const id = window.setInterval(tick, intervalMs);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(pulseTimeout);
    };
  }, [isPlaying, tempo]);

  // Crisp flash envelope for live arranger beats (beat is 0..3 from AudioEngine)
  const [liveFlash, setLiveFlash] = useState(false);
  useEffect(() => {
    if (!isPlaying || beat < 0) {
      setLiveFlash(false);
      return;
    }
    setLiveFlash(true);
    const ms = Math.min(140, Math.round((60000 / Math.max(50, tempo)) * 0.38));
    const t = window.setTimeout(() => setLiveFlash(false), ms);
    return () => window.clearTimeout(t);
  }, [isPlaying, beat, tempo]);

  const midiTooltip = midiStatus.connected
    ? `USB/BT MIDI Aktif: ${midiStatus.deviceNames.join(', ')}`
    : midiStatus.error || 'Hubungkan Keyboard USB / OTG / Bluetooth MIDI';

  return (
    <>
      <header className="flex items-center justify-between h-[24px] max-[960px]:h-[21px] px-[10px] max-[960px]:px-[6px] bg-gradient-to-r from-[#0f172a] via-[#1e293b] to-[#0f172a] border-b border-[#334155] text-[11px] max-[960px]:text-[9.5px] shrink-0 gap-[6px]">
        <div className="flex items-center gap-[7px] font-extrabold tracking-[0.5px] text-white whitespace-nowrap min-w-0">
          <span className="truncate">ORGEN NUSANTARA PWD SX600</span>
          <span className="hidden xl:inline text-[#fbbf24] font-bold text-[10px] whitespace-nowrap">
            · Pengembang: Purwadi
          </span>
        </div>

        {/* Live Tempo Beat LEDs + Real-Time Stereo L/R Peak Meter */}
        <div className="flex items-center gap-[5px] shrink-0">
          <div
            title={isPlaying ? `Tempo Beat Aktif (${tempo} BPM)` : `Indikator Tempo Standby (${tempo} BPM)`}
            className="flex items-center gap-[4px] bg-[#070a10] border border-[#2d3748] rounded-[4px] px-[5px] h-[17px] shrink-0"
          >
            <div className="flex items-center gap-[3px]">
              {[1, 2, 3, 4].map((ledNum) => {
                const isDownbeat = ledNum === 1;
                const isLiveLit = isPlaying && beat + 1 === ledNum;
                const isIdleLit = !isPlaying && idleBeat === ledNum && idleFlash;

                let ledStyle = 'bg-[#1e293b] border-[#334155]';
                if (isLiveLit) {
                  ledStyle = isDownbeat
                    ? liveFlash
                      ? 'bg-[#ef4444] border-[#fca5a5] shadow-[0_0_7px_rgba(239,68,68,0.95)] scale-110'
                      : 'bg-[#dc2626] border-[#f87171] shadow-[0_0_4px_rgba(239,68,68,0.7)]'
                    : liveFlash
                      ? 'bg-[#10b981] border-[#6ee7b7] shadow-[0_0_7px_rgba(16,185,129,0.95)] scale-110'
                      : 'bg-[#059669] border-[#34d399] shadow-[0_0_4px_rgba(16,185,129,0.65)]';
                } else if (isIdleLit) {
                  ledStyle = isDownbeat
                    ? 'bg-[#ef4444]/70 border-[#f87171]/80 shadow-[0_0_4px_rgba(239,68,68,0.5)]'
                    : 'bg-[#10b981]/60 border-[#34d399]/70 shadow-[0_0_4px_rgba(16,185,129,0.45)]';
                }

                return (
                  <span
                    key={ledNum}
                    className={`w-[6px] h-[6px] rounded-full border transition-[background-color,box-shadow,transform] duration-75 ${ledStyle}`}
                  />
                );
              })}
            </div>
            <span className="font-mono tabular-nums text-[8.5px] font-bold text-[#94a3b8] leading-none">
              {tempo}
            </span>
          </div>

          <StereoPeakMeter audioReady={audioReady} />
        </div>

        <div className="flex items-center gap-[4px] shrink-0">
          <button
            type="button"
            onClick={onRequestLandscape}
            className="bg-[#1e293b] border border-[#475569] hover:border-[#00d2ff] text-[#e2e8f0] hover:text-white px-[6px] py-[1px] rounded-[4px] text-[9.5px] cursor-pointer font-bold whitespace-nowrap transition-colors"
          >
            🔄 LANSKAP
          </button>

          <button
            type="button"
            onClick={() => onSelectDockTab('UPLOAD')}
            className={`px-[6px] py-[1px] rounded-[4px] text-[9.5px] cursor-pointer font-bold whitespace-nowrap border transition-colors ${
              dockVisible && dockTab === 'UPLOAD'
                ? 'bg-gradient-to-b from-[#0284c7] to-[#0369a1] border-[#7dd3fc] text-white'
                : 'bg-[#1e293b] border-[#475569] hover:border-[#38bdf8] text-[#e2e8f0] hover:text-white'
            }`}
          >
            📂 UNGGAH
          </button>

          <button
            type="button"
            onClick={() => onSelectDockTab('YOUTUBE')}
            className={`px-[6px] py-[1px] rounded-[4px] text-[9.5px] cursor-pointer font-bold whitespace-nowrap border transition-colors ${
              dockVisible && dockTab === 'YOUTUBE'
                ? 'bg-gradient-to-b from-[#dc2626] to-[#991b1b] border-[#fca5a5] text-white'
                : 'bg-[#1e293b] border-[#475569] hover:border-[#f87171] text-[#e2e8f0] hover:text-white'
            }`}
          >
            🎬 YOUTUBE
          </button>

          <button
            type="button"
            onClick={() => onSelectDockTab('CHORDBOOK')}
            title="Buka Buku Chord & Lirik Lagu Pop Indonesia dan Lagu Jawa (bergantian di panel Dock)"
            className={`px-[6px] py-[1px] rounded-[4px] text-[9.5px] cursor-pointer font-bold whitespace-nowrap border transition-colors ${
              dockVisible && dockTab === 'CHORDBOOK'
                ? 'bg-gradient-to-b from-[#d97706] to-[#92400e] border-[#fde68a] text-white'
                : 'bg-[#1e293b] border-[#475569] hover:border-[#fbbf24] text-[#fde68a] hover:text-white'
            }`}
          >
            📖 CHORD
          </button>

          <button
            type="button"
            onClick={onConnectWebMidi}
            title={midiTooltip}
            className={`border px-[6px] py-[1px] rounded-[4px] text-[9.5px] cursor-pointer font-bold whitespace-nowrap transition-colors ${
              midiStatus.connected
                ? 'bg-[#064e3b] border-[#34d399] text-[#a7f3d0] shadow-[0_0_6px_rgba(16,185,129,0.5)]'
                : 'bg-[#1e293b] border-[#475569] hover:border-[#38bdf8] text-[#e2e8f0] hover:text-white'
            }`}
          >
            {midiStatus.connected ? `🎹 MIDI (${midiStatus.deviceNames.length})` : '🎹 MIDI'}
          </button>

          <button
            type="button"
            onClick={onToggleEqDsp}
            title="Buka Master 7-Band Graphic Equalizer & DSP Effects Processor"
            className={`border px-[6px] py-[1px] rounded-[4px] text-[9.5px] cursor-pointer font-bold whitespace-nowrap transition-colors ${
              eqDspOpen
                ? 'bg-gradient-to-b from-[#0891b2] to-[#0e7490] border-[#67e8f9] text-white'
                : eqDspActive
                  ? 'bg-[#083344] border-[#06b6d4] text-[#67e8f9] hover:text-white'
                  : 'bg-[#1e293b] border-[#475569] hover:border-[#22d3ee] text-[#e2e8f0] hover:text-white'
            }`}
          >
            🎛 EQ/DSP
          </button>

          <button
            type="button"
            onClick={onToggleRhythmEditor}
            title="Buka Rhythm Pattern Editor & Preset Selector untuk Custom Style"
            className={`border px-[6px] py-[1px] rounded-[4px] text-[9.5px] cursor-pointer font-bold whitespace-nowrap transition-colors ${
              rhythmEditorOpen
                ? 'bg-gradient-to-b from-[#d97706] to-[#b45309] border-[#fde68a] text-white'
                : 'bg-[#1e293b] border-[#475569] hover:border-[#fbbf24] text-[#fde68a] hover:text-white'
            }`}
          >
            🥁 RHYTHM
          </button>

          <button
            type="button"
            onClick={onToggleArpPanel}
            title="Buka Arpeggiator Pattern Selector & Rate Control untuk iringan melodi"
            className={`border px-[6px] py-[1px] rounded-[4px] text-[9.5px] cursor-pointer font-bold whitespace-nowrap transition-colors ${
              arpOpen
                ? 'bg-gradient-to-b from-[#0891b2] to-[#0e7490] border-[#67e8f9] text-white'
                : arpEnabled
                  ? 'bg-[#083344] border-[#06b6d4] text-[#67e8f9] hover:text-white'
                  : 'bg-[#1e293b] border-[#475569] hover:border-[#22d3ee] text-[#e2e8f0] hover:text-white'
            }`}
          >
            ARP{arpEnabled ? ' ON' : ''}
          </button>

          <button
            type="button"
            onClick={onToggleChoirPanel}
            title="Buka Harmony Backing Choir Generator sinkron progresi chord"
            className={`border px-[6px] py-[1px] rounded-[4px] text-[9.5px] cursor-pointer font-bold whitespace-nowrap transition-colors ${
              choirOpen
                ? 'bg-gradient-to-b from-[#9333ea] to-[#7e22ce] border-[#e879f9] text-white'
                : choirEnabled
                  ? 'bg-[#3b0764] border-[#c084fc] text-[#f0abfc] hover:text-white'
                  : 'bg-[#1e293b] border-[#475569] hover:border-[#c084fc] text-[#e2e8f0] hover:text-white'
            }`}
          >
            CHOIR{choirEnabled ? ' ON' : ''}
          </button>

          <button
            type="button"
            onClick={onToggleRecord}
            title={isRecording ? 'Hentikan rekaman & unduh file audio' : 'Rekam permainan live menjadi file audio'}
            className={`border px-[6px] py-[1px] rounded-[4px] text-[9.5px] cursor-pointer font-bold whitespace-nowrap transition-colors ${
              isRecording
                ? 'bg-[#dc2626] border-[#fca5a5] text-white animate-pulse shadow-[0_0_8px_rgba(239,68,68,0.8)]'
                : 'bg-[#1e293b] border-[#475569] hover:border-[#ef4444] text-[#fca5a5] hover:text-white'
            }`}
          >
            {isRecording ? '⏹ STOP REC' : '● REC'}
          </button>

          <button
            type="button"
            onClick={onInitAudio}
            className={`bg-[#1e293b] border px-[7px] py-[1px] rounded-[4px] text-[10px] cursor-pointer font-bold whitespace-nowrap transition-colors ${
              audioReady
                ? 'border-[#10b981] text-[#6ee7b7]'
                : 'border-[#475569] hover:border-[#00d2ff] text-[#e2e8f0] hover:text-white'
            }`}
          >
            {audioReady ? '🔊 AUDIO AKTIF' : '🔊 AKTIFKAN AUDIO'}
          </button>

          <button
            type="button"
            onClick={onPanic}
            className="bg-[#1e293b] border border-[#475569] hover:border-[#ef4444] text-[#e2e8f0] hover:text-white px-[7px] py-[1px] rounded-[4px] text-[10px] cursor-pointer font-bold whitespace-nowrap transition-colors"
          >
            ⏹ PANIC
          </button>

          <button
            type="button"
            onClick={onRequestFactoryReset}
            title="Reset pengaturan pengguna ke awal/bawaan (Style bawaan & custom tidak akan terhapus)"
            className="bg-[#1e293b] border border-[#475569] hover:border-[#fbbf24] text-[#fde68a] hover:text-white px-[6px] py-[1px] rounded-[4px] text-[9.5px] cursor-pointer font-bold whitespace-nowrap transition-colors"
          >
            ↺ RESET
          </button>

          <button
            type="button"
            onClick={onToggleManual}
            title="Buka Buku Panduan Manual Bergambar (penjelasan lengkap semua menu & fitur)"
            className={`border px-[6px] py-[1px] rounded-[4px] text-[9.5px] cursor-pointer font-bold whitespace-nowrap transition-colors ${
              manualOpen
                ? 'bg-gradient-to-b from-[#1d4ed8] to-[#1e40af] border-[#93c5fd] text-white'
                : 'bg-[#1e293b] border-[#475569] hover:border-[#93c5fd] text-[#bfdbfe] hover:text-white'
            }`}
          >
            📖 PANDUAN
          </button>
        </div>
      </header>

      <div className="portrait-rotate-banner items-center justify-between bg-gradient-to-r from-[#92400e] to-[#b45309] text-[#fef3c7] px-[8px] py-[3px] text-[9px] font-extrabold border-b border-[#fbbf24] shrink-0 gap-[6px]">
        <span>📱 Miringkan HP ke LANSKAP atau aktifkan Rotasi Otomatis HP untuk tuts lebih luas.</span>
        <button
          type="button"
          onClick={onRequestLandscape}
          className="bg-[#0f172a] border border-[#475569] text-[#fde047] px-[7px] py-[1px] rounded-[4px] text-[10px] font-bold whitespace-nowrap cursor-pointer shrink-0"
        >
          LANSKAP
        </button>
      </div>
    </>
  );
};
