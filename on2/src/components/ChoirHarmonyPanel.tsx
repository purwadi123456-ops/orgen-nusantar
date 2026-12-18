import React, { useEffect, useRef, useState } from 'react';
import { audioEngine, ChoirTelemetry } from '../audio/AudioEngine';
import {
  CHOIR_PRESETS,
  CHOIR_SYNC_MODES,
  CHOIR_VOICINGS,
  CHOIR_VOWELS,
  ChoirState,
  ChoirSyncMode,
  ChoirVoicingId,
  ChoirVowelId,
  DEFAULT_CHOIR_STATE,
} from '../audio/choirEngine';
import { ChordType, formatMidiName, NOTE_NAMES } from '../data/workstationData';

interface ChoirHarmonyPanelProps {
  open: boolean;
  choirState: ChoirState;
  tempo: number;
  transpose: number;
  chordLabel: string;
  midiChordLabel: string;
  onChangeChoir: (next: ChoirState) => void;
  onClose: () => void;
}

function formatChordShort(root: number, type: ChordType, transpose: number): string {
  const pc = (((root + transpose) % 12) + 12) % 12;
  const name = NOTE_NAMES[pc];
  switch (type) {
    case 'Minor':
      return `${name}m`;
    case '7th':
      return `${name}7`;
    case 'Maj7':
      return `${name}Maj7`;
    case 'Min7':
      return `${name}m7`;
    case 'Sus4':
      return `${name}sus4`;
    case 'Dim':
      return `${name}dim`;
    case 'Aug':
      return `${name}aug`;
    default:
      return name;
  }
}

const VowelFormantIcon: React.FC<{ vowel: ChoirVowelId; active: boolean }> = ({ vowel, active }) => {
  const stroke = active ? '#e879f9' : '#94a3b8';
  const fill = active ? 'rgba(217,70,239,0.2)' : 'rgba(148,163,184,0.08)';
  const pathMap: Record<ChoirVowelId, string> = {
    aah: 'M2 16 Q8 3 14 14 Q20 5 26 15 Q32 8 38 16',
    ooh: 'M2 16 Q7 2 13 15 Q19 9 25 15 Q32 13 38 16',
    eeh: 'M2 16 Q7 6 13 15 Q23 2 30 14 Q34 8 38 16',
    mmm: 'M2 16 Q7 4 14 15 Q21 12 28 15 Q33 14 38 16',
    morph: 'M2 15 C8 3, 14 17, 20 7 C26 17, 32 3, 38 15',
  };
  return (
    <svg width="40" height="19" viewBox="0 0 40 19" className="shrink-0" aria-hidden="true">
      <path d={`${pathMap[vowel]} L38 18 L2 18 Z`} fill={fill} />
      <path
        d={pathMap[vowel]}
        fill="none"
        stroke={stroke}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

export const ChoirHarmonyPanel: React.FC<ChoirHarmonyPanelProps> = ({
  open,
  choirState,
  tempo,
  transpose,
  chordLabel,
  midiChordLabel,
  onChangeChoir,
  onClose,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const dragOffsetRef = useRef<{ dx: number; dy: number } | null>(null);

  const [telemetry, setTelemetry] = useState<ChoirTelemetry>(() => audioEngine.getChoirTelemetry());

  useEffect(() => {
    if (!open) {
      if (audioEngine.getChoirTelemetry().auditioning) {
        audioEngine.triggerChoirAudition(false);
      }
      return;
    }
    let rafId = 0;
    let prevSig = '';

    const tick = () => {
      const snap = audioEngine.getChoirTelemetry();
      const sig = `${snap.active}:${snap.auditioning}:${snap.source}:${snap.chordRoot}:${snap.chordType}:${snap.assignments
        .map((a) => `${a.part}${a.midi}`)
        .join(',')}`;
      if (sig !== prevSig) {
        prevSig = sig;
        setTelemetry(snap);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [open]);

  const updateField = <K extends keyof ChoirState>(key: K, val: ChoirState[K]) => {
    onChangeChoir({ ...choirState, [key]: val });
  };

  const handleToggleAudition = () => {
    if (telemetry.auditioning) {
      audioEngine.triggerChoirAudition(false);
    } else {
      if (!choirState.enabled) {
        onChangeChoir({ ...choirState, enabled: true });
      }
      audioEngine.triggerChoirAudition(true);
    }
  };

  const handleClose = () => {
    if (telemetry.auditioning) {
      audioEngine.triggerChoirAudition(false);
    }
    onClose();
  };

  const handleStartDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, select, input')) return;
    const rect = panelRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragOffsetRef.current = { dx: e.clientX - rect.left, dy: e.clientY - rect.top };

    const onMove = (ev: PointerEvent) => {
      if (!dragOffsetRef.current || !panelRef.current) return;
      const bw = panelRef.current.offsetWidth || 740;
      const bh = panelRef.current.offsetHeight || 430;
      const nx = Math.max(6, Math.min(window.innerWidth - bw - 6, ev.clientX - dragOffsetRef.current.dx));
      const ny = Math.max(
        24,
        Math.min(window.innerHeight - Math.min(bh, 120) - 6, ev.clientY - dragOffsetRef.current.dy),
      );
      setPos({ x: nx, y: ny });
    };
    const onUp = () => {
      dragOffsetRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  if (!open) return null;

  const activeChordDisplay =
    telemetry.source === 'MIDI' && midiChordLabel
      ? midiChordLabel
      : telemetry.active
        ? formatChordShort(telemetry.chordRoot, telemetry.chordType, transpose)
        : chordLabel;

  const activeVowelSpec = CHOIR_VOWELS.find((v) => v.id === choirState.vowel) || CHOIR_VOWELS[1];
  const activeVoicingSpec =
    CHOIR_VOICINGS.find((v) => v.id === choirState.voicing) || CHOIR_VOICINGS[0];
  const activeSyncSpec =
    CHOIR_SYNC_MODES.find((m) => m.id === choirState.syncMode) || CHOIR_SYNC_MODES[1];

  const widthScale = choirState.stereoWidth / 100;

  return (
    <div
      ref={panelRef}
      style={
        pos
          ? { left: `${pos.x}px`, top: `${pos.y}px` }
          : { left: '50%', top: '28px', transform: 'translateX(-50%)' }
      }
      className="fixed z-[949] w-[min(96vw,750px)] max-h-[calc(100dvh-155px)] bg-[#0b0f18] border border-[#334155] rounded-[8px] shadow-[0_20px_50px_rgba(0,0,0,0.92)] flex flex-col overflow-hidden"
    >
      {/* Draggable Studio Rack Header */}
      <div
        onPointerDown={handleStartDrag}
        className="flex items-center justify-between gap-2 px-[12px] py-[7px] bg-[#111827] border-b border-[#1e293b] cursor-grab active:cursor-grabbing shrink-0 select-none flex-wrap"
      >
        <div className="flex items-center gap-[10px] min-w-0">
          <h2 className="text-[12px] font-bold tracking-[0.2px] text-[#f1f5f9] whitespace-nowrap">
            Harmony Backing Choir
          </h2>
          <div className="hidden sm:flex items-center gap-[6px] text-[10px] font-mono tabular-nums text-[#94a3b8]">
            <span className="text-[#f0abfc] font-semibold">{activeChordDisplay}</span>
            <span aria-hidden="true">·</span>
            <span>{activeVoicingSpec.label}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#c084fc] font-semibold">{activeVowelSpec.short}</span>
            <span aria-hidden="true">·</span>
            <span>{tempo} BPM</span>
          </div>
        </div>

        <div className="flex items-center gap-[5px] shrink-0">
          <button
            type="button"
            onClick={() => updateField('enabled', !choirState.enabled)}
            className={`text-[10px] font-bold px-[9px] py-[3px] rounded-[4px] border cursor-pointer whitespace-nowrap transition-colors ${
              choirState.enabled
                ? 'bg-[#9333ea] border-[#e879f9] text-white'
                : 'bg-[#1e293b] border-[#334155] text-[#cbd5e1] hover:text-white'
            }`}
          >
            {choirState.enabled ? 'CHOIR: ON' : 'CHOIR: OFF'}
          </button>

          <button
            type="button"
            onClick={handleToggleAudition}
            title="Pratinjau suara harmoni backing choir pada chord aktif"
            className={`text-[10px] font-bold px-[9px] py-[3px] rounded-[4px] border cursor-pointer whitespace-nowrap transition-colors ${
              telemetry.auditioning
                ? 'bg-[#dc2626] border-[#fca5a5] text-white'
                : 'bg-[#059669] hover:bg-[#10b981] border-[#6ee7b7] text-white'
            }`}
          >
            {telemetry.auditioning ? '⏹ Stop Hold' : '▶ Audition'}
          </button>

          <button
            type="button"
            onClick={() => onChangeChoir({ ...DEFAULT_CHOIR_STATE, enabled: choirState.enabled })}
            title="Kembalikan parameter Backing Choir ke setelan default"
            className="bg-[#1e293b] hover:bg-[#334155] border border-[#334155] text-[#fde047] text-[9.5px] font-semibold px-[7px] py-[3px] rounded-[4px] cursor-pointer whitespace-nowrap"
          >
            Reset
          </button>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Tutup Harmony Backing Choir"
            className="bg-[#1e293b] hover:bg-[#991b1b] border border-[#334155] text-[#e2e8f0] hover:text-white text-[10px] font-bold px-[8px] py-[3px] rounded-[4px] cursor-pointer whitespace-nowrap"
          >
            Tutup ✕
          </button>
        </div>
      </div>

      {/* Scrollable Studio Rack Body */}
      <div className="flex flex-col gap-[10px] p-[12px] overflow-y-auto bg-[#0a0e16]">
        {/* Live Voice-Led SATB Harmony Monitor */}
        <div className="bg-[#070a10] border border-[#1e293b] rounded-[5px] px-[10px] py-[8px] flex flex-col gap-[7px]">
          <div className="flex items-center justify-between gap-2 text-[10px] flex-wrap">
            <span className="font-semibold text-[#cbd5e1] flex items-center gap-[8px]">
              <span>SATB Harmony Voicing</span>
              <span
                className={`font-mono text-[9px] font-bold px-[6px] py-[1px] rounded-[3px] border ${
                  telemetry.active
                    ? telemetry.source === 'MIDI'
                      ? 'bg-[#083344] border-[#22d3ee] text-[#67e8f9]'
                      : 'bg-[#3b0764] border-[#d946ef] text-[#f5d0fe]'
                    : 'bg-[#111827] border-[#263248] text-[#64748b]'
                }`}
              >
                {telemetry.active
                  ? telemetry.auditioning
                    ? 'AUDITION HOLD'
                    : telemetry.source === 'MIDI'
                      ? 'SYNC MIDI CHORD'
                      : 'SYNC LIVE CHORD'
                  : 'STANDBY'}
              </span>
            </span>
            <span className="font-mono tabular-nums text-[9.5px] text-[#94a3b8]">
              Chord: <strong className="text-[#4ade80]">{activeChordDisplay}</strong> ·{' '}
              {telemetry.assignments.length} Vocal Parts
            </span>
          </div>

          <div
            className={`grid gap-[5px] ${
              telemetry.assignments.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'
            }`}
          >
            {telemetry.assignments.map((assign, idx) => {
              const transposedMidi = assign.midi + transpose;
              const panVal = Math.max(-1, Math.min(1, assign.pan * widthScale));
              const panPct = Math.round(((panVal + 1) / 2) * 100);
              return (
                <div
                  key={`${assign.part}-${idx}`}
                  className={`rounded-[4px] border px-[8px] py-[6px] flex flex-col gap-[4px] transition-colors ${
                    telemetry.active
                      ? 'bg-[#1a102b] border-[#a855f7]/70 shadow-[inset_0_0_12px_rgba(168,85,247,0.16)]'
                      : 'bg-[#0e1420] border-[#1e293b]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-[5px] min-w-0">
                      <span
                        className={`w-[18px] h-[18px] rounded-[3px] font-mono text-[9.5px] font-bold flex items-center justify-center shrink-0 ${
                          telemetry.active
                            ? 'bg-[#9333ea] text-white'
                            : 'bg-[#1e293b] text-[#94a3b8]'
                        }`}
                      >
                        {assign.part}
                      </span>
                      <span className="text-[10px] font-semibold text-[#e2e8f0] truncate">
                        {assign.label}
                      </span>
                    </div>
                    <span
                      className={`font-mono tabular-nums text-[11px] font-bold ${
                        telemetry.active ? 'text-[#f0abfc]' : 'text-[#94a3b8]'
                      }`}
                    >
                      {formatMidiName(transposedMidi)}
                    </span>
                  </div>

                  {/* Stereo Pan Position Bar */}
                  <div className="flex items-center gap-[4px] text-[8px] font-mono text-[#64748b]">
                    <span>L</span>
                    <div className="relative flex-1 h-[4px] rounded-[2px] bg-[#1e293b] overflow-hidden">
                      <div className="absolute left-1/2 top-0 bottom-0 w-[1px] bg-[#334155]" />
                      <div
                        style={{ left: `calc(${panPct}% - 4px)` }}
                        className={`absolute top-0 bottom-0 w-[8px] rounded-[2px] transition-all ${
                          telemetry.active ? 'bg-[#e879f9]' : 'bg-[#64748b]'
                        }`}
                      />
                    </div>
                    <span>R</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Vocal Tract Formant (Vowel) Selector */}
        <div className="flex flex-col gap-[6px]">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-semibold text-[#e2e8f0]">
              Vocal Formant Character
            </span>
            <span className="text-[9.5px] text-[#94a3b8]">{activeVowelSpec.label}</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-[5px]">
            {CHOIR_VOWELS.map((v) => {
              const selected = choirState.vowel === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => updateField('vowel', v.id)}
                  className={`flex items-center justify-between gap-[5px] px-[8px] py-[6px] rounded-[5px] border text-left cursor-pointer transition-colors ${
                    selected
                      ? 'bg-[#26113a] border-[#c084fc] text-[#faf5ff]'
                      : 'bg-[#111827]/75 hover:bg-[#1e293b] border-[#1e293b] text-[#cbd5e1]'
                  }`}
                >
                  <div className="flex flex-col min-w-0">
                    <span className="text-[10.5px] font-bold truncate">{v.short}</span>
                    <span className="text-[8.5px] text-[#94a3b8] truncate">
                      {v.id === 'morph' ? 'Ooh↔Aah' : v.label.split(' ')[0]}
                    </span>
                  </div>
                  <VowelFormantIcon vowel={v.id} active={selected} />
                </button>
              );
            })}
          </div>
        </div>

        {/* Voicing + Sync Mode & Acoustic Mix Sliders */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-[8px]">
          {/* Left Column: Voicing & Sync Mode */}
          <div className="bg-[#111827]/70 border border-[#1e293b] rounded-[5px] p-[9px] flex flex-col gap-[8px]">
            <div className="flex flex-col gap-[4px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold text-[#e2e8f0]">Harmony Voicing</span>
                <span className="text-[9px] text-[#94a3b8] truncate">{activeVoicingSpec.desc}</span>
              </div>
              <div className="grid grid-cols-5 gap-[3px]">
                {CHOIR_VOICINGS.map((vc) => {
                  const active = choirState.voicing === vc.id;
                  return (
                    <button
                      key={vc.id}
                      type="button"
                      title={vc.desc}
                      onClick={() => updateField('voicing', vc.id as ChoirVoicingId)}
                      className={`h-[26px] rounded-[4px] border text-[9px] font-bold cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#7e22ce] border-[#d8b4fe] text-white'
                          : 'bg-[#0b0f18] hover:bg-[#1e293b] border-[#263248] text-[#cbd5e1]'
                      }`}
                    >
                      {vc.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-[4px] pt-[5px] border-t border-[#1e293b]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold text-[#e2e8f0]">Sync Dynamics</span>
                <span className="text-[9px] text-[#94a3b8] truncate">{activeSyncSpec.desc}</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-[3px]">
                {CHOIR_SYNC_MODES.map((m) => {
                  const active = choirState.syncMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      title={m.desc}
                      onClick={() => updateField('syncMode', m.id as ChoirSyncMode)}
                      className={`h-[25px] rounded-[4px] border text-[8.5px] font-bold cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#0e7490] border-[#67e8f9] text-white'
                          : 'bg-[#0b0f18] hover:bg-[#1e293b] border-[#263248] text-[#cbd5e1]'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-[5px] border-t border-[#1e293b]">
              <span className="text-[9.5px] text-[#cbd5e1]">
                Sinkron ke chord lagu MIDI saat diputar
              </span>
              <button
                type="button"
                onClick={() => updateField('followMidiChords', !choirState.followMidiChords)}
                className={`px-[9px] h-[22px] rounded-[3px] border text-[9px] font-bold cursor-pointer whitespace-nowrap transition-colors ${
                  choirState.followMidiChords
                    ? 'bg-[#064e3b] border-[#34d399] text-[#a7f3d0]'
                    : 'bg-[#0b0f18] border-[#263248] text-[#94a3b8] hover:text-white'
                }`}
              >
                Follow MIDI: {choirState.followMidiChords ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>

          {/* Right Column: Vocal Expression & Mix Sliders */}
          <div className="bg-[#111827]/70 border border-[#1e293b] rounded-[5px] p-[9px] flex flex-col justify-between gap-[6px]">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-[#e2e8f0]">
                Vocal Expression &amp; Stereo Mix
              </span>
              <span className="font-mono text-[9px] text-[#c084fc]">3-Formant Engine</span>
            </div>

            <div className="flex flex-col gap-[5px]">
              {[
                {
                  id: 'choirVol',
                  label: 'Choir Level',
                  min: 0,
                  max: 100,
                  value: choirState.volume,
                  unit: '%',
                  onChange: (v: number) => updateField('volume', v),
                },
                {
                  id: 'choirAttack',
                  label: 'Attack Swell',
                  min: 60,
                  max: 900,
                  value: choirState.attackMs,
                  unit: 'ms',
                  onChange: (v: number) => updateField('attackMs', v),
                },
                {
                  id: 'choirVib',
                  label: 'Vibrato',
                  min: 0,
                  max: 100,
                  value: choirState.vibrato,
                  unit: '%',
                  onChange: (v: number) => updateField('vibrato', v),
                },
                {
                  id: 'choirBreath',
                  label: 'Breath Air',
                  min: 0,
                  max: 100,
                  value: choirState.breath,
                  unit: '%',
                  onChange: (v: number) => updateField('breath', v),
                },
                {
                  id: 'choirWidth',
                  label: 'Stereo Width',
                  min: 0,
                  max: 100,
                  value: choirState.stereoWidth,
                  unit: '%',
                  onChange: (v: number) => updateField('stereoWidth', v),
                },
              ].map((s) => (
                <div key={s.id} className="flex items-center gap-[8px] text-[9.5px]">
                  <label htmlFor={s.id} className="w-[70px] text-[#94a3b8] font-semibold shrink-0">
                    {s.label}
                  </label>
                  <input
                    id={s.id}
                    type="range"
                    min={s.min}
                    max={s.max}
                    value={s.value}
                    onChange={(e) => s.onChange(parseInt(e.target.value, 10))}
                    className="flex-1 h-[4px] accent-[#c084fc] cursor-pointer"
                  />
                  <span className="w-[38px] text-right font-mono tabular-nums text-[#e2e8f0] font-semibold shrink-0">
                    {s.value}
                    {s.unit}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* One-Click Backing Choir Presets */}
        <div className="flex flex-col gap-[5px] pt-[4px] border-t border-[#1e293b]">
          <span className="text-[10px] font-semibold text-[#94a3b8]">
            Quick Backing Choir Presets
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-[4px]">
            {CHOIR_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                title={preset.desc}
                onClick={() =>
                  onChangeChoir({
                    ...choirState,
                    ...preset.state,
                    enabled: true,
                  })
                }
                className="bg-[#111827] hover:bg-[#1e293b] border border-[#263248] hover:border-[#c084fc] rounded-[4px] px-[7px] py-[5px] text-left cursor-pointer transition-colors flex flex-col gap-[1px]"
              >
                <span className="text-[9.5px] font-bold text-[#f1f5f9] truncate">
                  {preset.label}
                </span>
                <span className="font-mono text-[8px] text-[#94a3b8] truncate">
                  {(preset.state.voicing || 'satb').toUpperCase()} ·{' '}
                  {(preset.state.vowel || 'ooh').toUpperCase()}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
