import React, { useEffect, useMemo, useRef, useState } from 'react';
import { KendangPadType, MidiPartMutes, StylePartMutes } from '../audio/AudioEngine';
import {
  FingeringMode,
  formatMidiName,
  getShortcutLabelForMidi,
  isBlackMidi,
  KeyboardMode,
  KeyZone,
  NOTE_NAMES,
  RegistrationSlot,
  VOICES,
} from '../data/workstationData';

interface KeyboardStageProps {
  kbMode: KeyboardMode;
  fingerMode: FingeringMode;
  sustainMode: boolean;
  reverbOn: boolean;
  leftVoiceOn: boolean;
  dualVoiceOn: boolean;
  voice2Idx: number;
  splitPointMidi: number;
  melodyOctave: number;
  registrations: Array<RegistrationSlot | null>;
  activeRegIdx: number | null;
  masterVol: number;
  styleVol: number;
  melodyVol: number;
  songVol: number;
  voiceIdx: number;
  chordLabel: string;
  melodyStatus: string;
  pressedKeys: Set<string>;
  guideMidis?: Set<number>;
  onSetKbMode: (mode: KeyboardMode) => void;
  onSetFingerMode: (mode: FingeringMode) => void;
  onToggleSustain: () => void;
  onToggleReverb: () => void;
  onToggleLeftVoice: () => void;
  onToggleDualVoice: () => void;
  onSelectVoice2: (idx: number) => void;
  onCycleSplitPoint: () => void;
  onPitchBend: (semitones: number) => void;
  onChangeMelodyOctave: (delta: number) => void;
  onRecallRegistration: (slotIdx: number) => void;
  onSaveRegistration: (slotIdx: number) => void;
  onChangeMasterVol: (vol: number) => void;
  onChangeStyleVol: (vol: number) => void;
  onChangeMelodyVol: (vol: number) => void;
  onChangeSongVol: (vol: number) => void;
  onQuickSelectVoice: (idx: number) => void;
  onStepVoice: (delta: number) => void;
  onTriggerKendangPad: (pad: KendangPadType) => void;
  eqDspOpen: boolean;
  eqDspActive: boolean;
  rhythmEditorOpen: boolean;
  arpOpen: boolean;
  arpEnabled: boolean;
  arpRate: string;
  choirOpen: boolean;
  choirEnabled: boolean;
  stylePartMutes: StylePartMutes;
  midiPartMutes: MidiPartMutes;
  onToggleStylePartMute: (part: keyof StylePartMutes) => void;
  onToggleMidiPartMute: (part: keyof MidiPartMutes) => void;
  onResetPartMutes: () => void;
  onToggleEqDsp: () => void;
  onToggleRhythmEditor: () => void;
  onToggleArpPanel: () => void;
  onToggleChoirPanel: () => void;
  onQuickToggleArp: () => void;
  onNoteOn: (midi: number, zone: KeyZone) => void;
  onNoteOff: (midi: number, zone: KeyZone) => void;
}

const KENDANG_PADS: Array<{ id: KendangPadType; label: string; accent: string }> = [
  { id: 'tak', label: 'TAK', accent: 'from-[#dc2626] to-[#991b1b] border-[#fca5a5] text-white' },
  { id: 'dut', label: 'DUT', accent: 'from-[#d97706] to-[#92400e] border-[#fde68a] text-white' },
  { id: 'dang', label: 'DANG', accent: 'from-[#ea580c] to-[#9a3412] border-[#fdba74] text-white' },
  { id: 'thung', label: 'THUNG', accent: 'from-[#0284c7] to-[#075985] border-[#7dd3fc] text-white' },
  { id: 'ket', label: 'KET', accent: 'from-[#7c3aed] to-[#5b21b6] border-[#c4b5fd] text-white' },
  { id: 'gong', label: 'GONG', accent: 'from-[#059669] to-[#065f46] border-[#6ee7b7] text-white' },
];

interface PianoBedProps {
  startMidi: number;
  endMidi: number;
  defaultZone: KeyZone;
  splitPointMidi: number | null;
  pressedKeys: Set<string>;
  guideMidis?: Set<number>;
}

const PianoBed: React.FC<PianoBedProps> = ({
  startMidi,
  endMidi,
  defaultZone,
  splitPointMidi,
  pressedKeys,
  guideMidis,
}) => {
  const { whites, blacks } = useMemo(() => {
    const w: number[] = [];
    const b: number[] = [];
    for (let m = startMidi; m <= endMidi; m++) {
      if (isBlackMidi(m)) b.push(m);
      else w.push(m);
    }
    return { whites: w, blacks: b };
  }, [startMidi, endMidi]);

  const totalWhites = whites.length;
  const whiteWidthPct = 100 / totalWhites;
  const blackWidthPct = whiteWidthPct * 0.62;

  return (
    <div className="relative flex-1 flex w-full min-h-0 bg-[#090b0f] rounded-[3px] overflow-hidden touch-none">
      {whites.map((midi) => {
        const zone: KeyZone = splitPointMidi !== null ? (midi < splitPointMidi ? 'CHORD' : 'MELODY') : defaultZone;
        const isChord = zone === 'CHORD';
        const isSplitDivider = splitPointMidi !== null && midi === splitPointMidi;
        const isPressed = pressedKeys.has(`${zone}:${midi}`);
        const isGuided = isChord && Boolean(guideMidis?.has(midi));
        const sc = getShortcutLabelForMidi(midi, zone);

        return (
          <div
            key={`w-${zone}-${midi}`}
            data-piano-key="true"
            data-midi={midi}
            data-zone={zone}
            className={`relative flex-1 h-full border border-[#64748b] border-t-2 border-t-[#94a3b8] rounded-b-[4px] flex flex-col justify-end items-center pb-[4px] cursor-pointer z-[1] transition-[background,transform] duration-[40ms] ${
              isSplitDivider ? '!border-l-[3px] !border-l-[#ef4444]' : ''
            } ${
              isPressed
                ? isChord
                  ? 'bg-gradient-to-b from-[#f59e0b] to-[#d97706] translate-y-[2px] shadow-[inset_0_3px_6px_rgba(0,0,0,0.4)]'
                  : 'bg-gradient-to-b from-[#38bdf8] to-[#0284c7] translate-y-[2px] shadow-[inset_0_3px_6px_rgba(0,0,0,0.4)]'
                : isGuided
                  ? 'bg-gradient-to-b from-[#d1fae5] via-[#6ee7b7] to-[#10b981] ring-2 ring-inset ring-[#059669]'
                  : isChord
                    ? 'bg-gradient-to-b from-[#fefce8] via-[#fef9c3] to-[#fde047]'
                    : 'bg-gradient-to-b from-[#f8fafc] via-white to-[#e2e8f0]'
            }`}
          >
            {isGuided && !isPressed && (
              <span className="text-[7px] font-black text-[#064e3b] bg-[#ecfdf5]/90 px-[3px] rounded-[2px] mb-auto mt-[3px] pointer-events-none leading-tight">
                ●
              </span>
            )}
            {sc && (
              <span className="text-[9px] font-black text-[#0f172a] bg-[rgba(148,163,184,0.35)] px-[3px] rounded-[2px] mb-[1px] pointer-events-none leading-tight">
                {sc}
              </span>
            )}
            <span className="text-[8px] font-bold text-[#475569] pointer-events-none leading-tight">
              {formatMidiName(midi)}
            </span>
          </div>
        );
      })}

      {blacks.map((midi) => {
        const zone: KeyZone = splitPointMidi !== null ? (midi < splitPointMidi ? 'CHORD' : 'MELODY') : defaultZone;
        const isChord = zone === 'CHORD';
        const leftWhiteIdx = whites.indexOf(midi - 1);
        if (leftWhiteIdx === -1) return null;
        const isPressed = pressedKeys.has(`${zone}:${midi}`);
        const isGuided = isChord && Boolean(guideMidis?.has(midi));
        const sc = getShortcutLabelForMidi(midi, zone);

        return (
          <div
            key={`b-${zone}-${midi}`}
            data-piano-key="true"
            data-midi={midi}
            data-zone={zone}
            style={{
              left: `${(leftWhiteIdx + 1) * whiteWidthPct - blackWidthPct / 2}%`,
              width: `${blackWidthPct}%`,
            }}
            className={`absolute top-0 h-[61%] border border-black rounded-b-[3px] z-[3] flex flex-col justify-end items-center pb-[4px] cursor-pointer shadow-[0_3px_5px_rgba(0,0,0,0.65)] transition-[background,transform] duration-[40ms] ${
              isPressed
                ? isChord
                  ? 'bg-gradient-to-b from-[#d97706] to-[#b45309] border-b border-b-[#475569] translate-y-[2px]'
                  : 'bg-gradient-to-b from-[#0284c7] to-[#0369a1] border-b border-b-[#475569] translate-y-[2px]'
                : isGuided
                  ? 'bg-gradient-to-b from-[#10b981] via-[#059669] to-[#047857] border-b-[3px] border-b-[#a7f3d0] ring-1 ring-[#6ee7b7]'
                  : 'bg-gradient-to-b from-[#334155] via-[#0f172a] to-[#020617] border-b-[3px] border-b-[#475569]'
            }`}
          >
            {isGuided && !isPressed && (
              <span className="text-[7px] font-black text-[#ecfdf5] mb-auto mt-[2px] pointer-events-none leading-none">
                ●
              </span>
            )}
            {sc && (
              <span className="text-[8.5px] font-black text-[#fde047] bg-[rgba(255,255,255,0.14)] px-[2px] rounded-[2px] mb-[1px] pointer-events-none leading-tight">
                {sc}
              </span>
            )}
            <span className="text-[7px] font-bold text-[#cbd5e1] pointer-events-none leading-tight">
              {NOTE_NAMES[midi % 12]}
            </span>
          </div>
        );
      })}
    </div>
  );
};

function findKeyFromPoint(x: number, y: number): { midi: number; zone: KeyZone } | null {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-piano-key="true"]');
  if (!el || !el.dataset.midi || !el.dataset.zone) return null;
  return {
    midi: parseInt(el.dataset.midi, 10),
    zone: el.dataset.zone as KeyZone,
  };
}

export const KeyboardStage: React.FC<KeyboardStageProps> = ({
  kbMode,
  fingerMode,
  sustainMode,
  reverbOn,
  leftVoiceOn,
  dualVoiceOn,
  voice2Idx,
  splitPointMidi,
  melodyOctave,
  registrations,
  activeRegIdx,
  masterVol,
  styleVol,
  melodyVol,
  songVol,
  voiceIdx,
  chordLabel,
  melodyStatus,
  pressedKeys,
  guideMidis,
  onSetKbMode,
  onSetFingerMode,
  onToggleSustain,
  onToggleReverb,
  onToggleLeftVoice,
  onToggleDualVoice,
  onSelectVoice2,
  onCycleSplitPoint,
  onPitchBend,
  onChangeMelodyOctave,
  onRecallRegistration,
  onSaveRegistration,
  onChangeMasterVol,
  onChangeStyleVol,
  onChangeMelodyVol,
  onChangeSongVol,
  onQuickSelectVoice,
  onStepVoice,
  onTriggerKendangPad,
  eqDspOpen,
  eqDspActive,
  rhythmEditorOpen,
  arpOpen,
  arpEnabled,
  arpRate,
  choirOpen,
  choirEnabled,
  stylePartMutes,
  midiPartMutes,
  onToggleStylePartMute,
  onToggleMidiPartMute,
  onResetPartMutes,
  onToggleEqDsp,
  onToggleRhythmEditor,
  onToggleArpPanel,
  onToggleChoirPanel,
  onQuickToggleArp,
  onNoteOn,
  onNoteOff,
}) => {
  const activePointersRef = useRef<Map<number, { midi: number; zone: KeyZone }>>(new Map());
  const activeChipRef = useRef<HTMLButtonElement | null>(null);
  const mixerRef = useRef<HTMLDivElement | null>(null);
  const [flashedPad, setFlashedPad] = useState<KendangPadType | null>(null);
  const [mixerOpen, setMixerOpen] = useState(false);
  const [regSaveArmed, setRegSaveArmed] = useState(false);
  const noteOnRef = useRef(onNoteOn);
  const noteOffRef = useRef(onNoteOff);
  noteOnRef.current = onNoteOn;
  noteOffRef.current = onNoteOff;

  useEffect(() => {
    if (!mixerOpen) return;
    const onDocDown = (e: MouseEvent) => {
      if (mixerRef.current && !mixerRef.current.contains(e.target as Node)) {
        setMixerOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMixerOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [mixerOpen]);

  const handlePadHit = (pad: KendangPadType) => {
    onTriggerKendangPad(pad);
    setFlashedPad(pad);
    window.setTimeout(() => {
      setFlashedPad((prev) => (prev === pad ? null : prev));
    }, 110);
  };

  useEffect(() => {
    activeChipRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [voiceIdx]);

  useEffect(() => {
    const handlePointerEnd = (e: PointerEvent) => {
      const prev = activePointersRef.current.get(e.pointerId);
      if (!prev) return;
      noteOffRef.current(prev.midi, prev.zone);
      activePointersRef.current.delete(e.pointerId);
    };

    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);
    return () => {
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
    };
  }, []);

  // Clear pointer map when keyboard mode switches
  useEffect(() => {
    activePointersRef.current.clear();
  }, [kbMode]);

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const targetKey = findKeyFromPoint(e.clientX, e.clientY);
    if (!targetKey) return;
    e.preventDefault();
    const targetEl = e.target as HTMLElement;
    try {
      targetEl.releasePointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
    activePointersRef.current.set(e.pointerId, targetKey);
    onNoteOn(targetKey.midi, targetKey.zone);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const prev = activePointersRef.current.get(e.pointerId);
    if (!prev) return;
    const curr = findKeyFromPoint(e.clientX, e.clientY);
    if (!curr) {
      onNoteOff(prev.midi, prev.zone);
      activePointersRef.current.delete(e.pointerId);
      return;
    }
    if (prev.midi !== curr.midi || prev.zone !== curr.zone) {
      onNoteOff(prev.midi, prev.zone);
      activePointersRef.current.set(e.pointerId, curr);
      onNoteOn(curr.midi, curr.zone);
    }
  };

  const activeVoiceName = dualVoiceOn && voice2Idx !== voiceIdx && VOICES[voice2Idx]
    ? `${VOICES[voiceIdx].name} + ${VOICES[voice2Idx].short}`
    : VOICES[voiceIdx].name;

  return (
    <>
      {/* Keyboard Toolbar + Direct Live Kendang Pads (TAK / DUT / DANG / THUNG / KET / GONG) */}
      <div className="flex items-center justify-between min-h-[24px] max-[960px]:min-h-[21px] px-[8px] max-[960px]:px-[5px] py-[2px] bg-[#151922] border-b border-[#2c3545] shrink-0 gap-[5px] flex-wrap sm:flex-nowrap">
        <div className="flex items-center gap-[3px] flex-wrap">
          <button
            type="button"
            onClick={() => onSetKbMode('DUAL')}
            className={`text-[8px] max-[960px]:text-[7px] font-extrabold px-[5px] py-[2px] rounded-[4px] cursor-pointer whitespace-nowrap border ${
              kbMode === 'DUAL'
                ? 'bg-gradient-to-b from-[#f59e0b] to-[#d97706] border-[#fde68a] text-[#0f172a]'
                : 'bg-[#1e293b] border-[#475569] text-[#cbd5e1]'
            }`}
          >
            2 SPLIT
          </button>
          <button
            type="button"
            onClick={() => onSetKbMode('SPLIT')}
            className={`text-[8px] max-[960px]:text-[7px] font-extrabold px-[5px] py-[2px] rounded-[4px] cursor-pointer whitespace-nowrap border ${
              kbMode === 'SPLIT'
                ? 'bg-gradient-to-b from-[#f59e0b] to-[#d97706] border-[#fde68a] text-[#0f172a]'
                : 'bg-[#1e293b] border-[#475569] text-[#cbd5e1]'
            }`}
          >
            1 SPLIT
          </button>
          {kbMode === 'SPLIT' && (
            <button
              type="button"
              onClick={onCycleSplitPoint}
              title="Ubah titik pisah tuts Chord & Melodi (F#3 / C4 / F4)"
              className="bg-[#0f172a] hover:bg-[#1e293b] border border-[#f59e0b] text-[#fde047] text-[8px] max-[960px]:text-[7px] font-extrabold px-[5px] py-[2px] rounded-[4px] cursor-pointer whitespace-nowrap"
            >
              TITIK: {formatMidiName(splitPointMidi)}
            </button>
          )}
          <button
            type="button"
            onClick={onToggleSustain}
            className={`text-[8px] max-[960px]:text-[7px] font-extrabold px-[5px] py-[2px] rounded-[4px] cursor-pointer whitespace-nowrap border ${
              sustainMode
                ? 'bg-gradient-to-b from-[#10b981] to-[#047857] border-[#6ee7b7] text-[#ecfdf5]'
                : 'bg-[#1e293b] border-[#475569] text-[#cbd5e1]'
            }`}
          >
            {sustainMode ? 'HOLD: ON' : 'HOLD: OFF'}
          </button>
          <button
            type="button"
            onClick={onToggleLeftVoice}
            title={
              leftVoiceOn
                ? 'Tekan Chord disertai suara Left Strings/Pad + pindah nada iringan. Klik untuk mode diam (hanya pindah nada).'
                : 'Tekan Chord hanya memindahkan tinggi-rendah nada iringan (tanpa suara chord kiri). Klik untuk menyertakan suara chord.'
            }
            className={`text-[8px] max-[960px]:text-[7px] font-extrabold px-[5px] py-[2px] rounded-[4px] cursor-pointer whitespace-nowrap border ${
              leftVoiceOn
                ? 'bg-gradient-to-b from-[#d97706] to-[#b45309] border-[#fde047] text-white'
                : 'bg-[#1e293b] border-[#475569] text-[#cbd5e1]'
            }`}
          >
            {leftVoiceOn ? 'CHORD: SUARA' : 'CHORD: DIAM'}
          </button>
          <button
            type="button"
            onClick={onToggleReverb}
            title="Aktifkan/Matikan Efek Gema Panggung (Hall Reverb) untuk suara Melodi"
            className={`text-[8px] max-[960px]:text-[7px] font-extrabold px-[5px] py-[2px] rounded-[4px] cursor-pointer whitespace-nowrap border ${
              reverbOn
                ? 'bg-gradient-to-b from-[#8b5cf6] to-[#6d28d9] border-[#c4b5fd] text-white'
                : 'bg-[#1e293b] border-[#475569] text-[#cbd5e1]'
            }`}
          >
            {reverbOn ? 'REV: ON' : 'REV: OFF'}
          </button>
          <button
            type="button"
            onClick={onQuickToggleArp}
            title="Aktifkan/Matikan Arpeggiator iringan melodi secara langsung"
            className={`text-[8px] max-[960px]:text-[7px] font-extrabold px-[5px] py-[2px] rounded-[4px] cursor-pointer whitespace-nowrap border ${
              arpEnabled
                ? 'bg-gradient-to-b from-[#0891b2] to-[#0e7490] border-[#67e8f9] text-white'
                : 'bg-[#1e293b] border-[#475569] text-[#cbd5e1]'
            }`}
          >
            {arpEnabled ? `ARP: ${arpRate}` : 'ARP: OFF'}
          </button>
          <div
            className="flex items-center gap-[2px] bg-[#0f172a] border border-[#334155] rounded-[4px] px-[3px] py-[1px] text-[7.5px] font-extrabold shrink-0"
            title="Geser Oktaf Melodi (-2 sampai +2)"
          >
            <span className="text-[#94a3b8]">OCT</span>
            <button
              type="button"
              onClick={() => onChangeMelodyOctave(-1)}
              className="bg-[#334155] hover:bg-[#475569] text-white w-[12px] h-[13px] rounded-[2px] font-black cursor-pointer text-[9px] leading-none flex items-center justify-center"
            >
              -
            </button>
            <span className="text-[#38bdf8] min-w-[14px] text-center tabular-nums">
              {melodyOctave > 0 ? `+${melodyOctave}` : melodyOctave}
            </span>
            <button
              type="button"
              onClick={() => onChangeMelodyOctave(1)}
              className="bg-[#334155] hover:bg-[#475569] text-white w-[12px] h-[13px] rounded-[2px] font-black cursor-pointer text-[9px] leading-none flex items-center justify-center"
            >
              +
            </button>
          </div>
          <button
            type="button"
            onClick={() => onSetFingerMode(fingerMode === 'SINGLE' ? 'MULTI' : 'SINGLE')}
            className="bg-gradient-to-b from-[#0284c7] to-[#0369a1] border border-[#7dd3fc] text-white text-[8px] max-[960px]:text-[7px] font-extrabold px-[5px] py-[2px] rounded-[4px] cursor-pointer whitespace-nowrap"
            title="Klik untuk ganti Single Finger / Multi Finger Chord"
          >
            {fingerMode === 'SINGLE' ? 'SINGLE' : 'MULTI'}
          </button>
          <div
            className="flex items-center gap-[2px] bg-[#0f172a] border border-[#334155] rounded-[4px] px-[3px] py-[1px] text-[7.5px] font-extrabold shrink-0 select-none"
            title="Pitch Bend / Cengkok Melodi (tahan − atau + saat memainkan nada)"
          >
            <span className="text-[#94a3b8]">BEND</span>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                onPitchBend(-1.5);
              }}
              onPointerUp={() => onPitchBend(0)}
              onPointerLeave={() => onPitchBend(0)}
              onPointerCancel={() => onPitchBend(0)}
              className="bg-[#334155] active:bg-[#0284c7] text-white px-[4px] h-[13px] rounded-[2px] font-black cursor-pointer text-[8.5px] leading-none flex items-center justify-center"
            >
              −
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                onPitchBend(1.5);
              }}
              onPointerUp={() => onPitchBend(0)}
              onPointerLeave={() => onPitchBend(0)}
              onPointerCancel={() => onPitchBend(0)}
              className="bg-[#334155] active:bg-[#0284c7] text-white px-[4px] h-[13px] rounded-[2px] font-black cursor-pointer text-[8.5px] leading-none flex items-center justify-center"
            >
              +
            </button>
          </div>
        </div>

        {/* Live Kendang Jawa & Dangdut Hardware Pads */}
        <div className="flex items-center gap-[3px] overflow-x-auto touch-pan-x">
          <span className="text-[7.5px] font-black text-[#fbbf24] tracking-[0.4px] shrink-0">
            KENDANG:
          </span>
          {KENDANG_PADS.map((pad) => {
            const isFlashed = flashedPad === pad.id;
            return (
              <button
                key={pad.id}
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  handlePadHit(pad.id);
                }}
                className={`bg-gradient-to-b ${pad.accent} text-[8px] max-[960px]:text-[7px] font-black px-[6px] py-[1.5px] rounded-[3px] border cursor-pointer whitespace-nowrap shrink-0 select-none transition-transform ${
                  isFlashed ? 'scale-95 brightness-125 shadow-[0_0_8px_rgba(251,191,36,0.85)]' : ''
                }`}
              >
                {pad.label}
              </button>
            );
          })}
        </div>

        <div ref={mixerRef} className="relative flex items-center gap-[4px] shrink-0">
          <div className="flex items-center gap-[3px] bg-[#111620] border border-[#2d3748] rounded-[4px] px-[4px] py-[2px] text-[8px]">
            <label htmlFor="masterVolSlider" className="text-[#94a3b8] font-bold">
              VOL
            </label>
            <input
              id="masterVolSlider"
              type="range"
              min={0}
              max={100}
              value={masterVol}
              onChange={(e) => onChangeMasterVol(parseInt(e.target.value, 10))}
              className="w-[44px] h-[4px] accent-[#00d2ff] cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={onToggleArpPanel}
            title="Buka Arpeggiator Pattern Selector & Rate Control"
            className={`text-[8px] max-[960px]:text-[7px] font-extrabold px-[5px] py-[2px] rounded-[4px] cursor-pointer whitespace-nowrap border ${
              arpOpen
                ? 'bg-gradient-to-b from-[#0891b2] to-[#0e7490] border-[#67e8f9] text-white'
                : arpEnabled
                  ? 'bg-[#083344] border-[#06b6d4] text-[#67e8f9]'
                  : 'bg-[#1e293b] border-[#475569] hover:border-[#22d3ee] text-[#cbd5e1]'
            }`}
          >
            ARP
          </button>

          <button
            type="button"
            onClick={onToggleChoirPanel}
            title="Buka Harmony Backing Choir Generator sinkron progresi chord"
            className={`text-[8px] max-[960px]:text-[7px] font-extrabold px-[5px] py-[2px] rounded-[4px] cursor-pointer whitespace-nowrap border ${
              choirOpen
                ? 'bg-gradient-to-b from-[#9333ea] to-[#7e22ce] border-[#e879f9] text-white'
                : choirEnabled
                  ? 'bg-[#3b0764] border-[#c084fc] text-[#f0abfc]'
                  : 'bg-[#1e293b] border-[#475569] hover:border-[#c084fc] text-[#cbd5e1]'
            }`}
          >
            CHOIR
          </button>

          <button
            type="button"
            onClick={onToggleRhythmEditor}
            title="Rhythm Pattern Editor & Preset Selector untuk Custom Style"
            className={`text-[8px] max-[960px]:text-[7px] font-extrabold px-[5px] py-[2px] rounded-[4px] cursor-pointer whitespace-nowrap border ${
              rhythmEditorOpen
                ? 'bg-gradient-to-b from-[#d97706] to-[#b45309] border-[#fde68a] text-white'
                : 'bg-[#1e293b] border-[#475569] hover:border-[#fbbf24] text-[#fde68a]'
            }`}
          >
            🥁 RHYTHM
          </button>

          <button
            type="button"
            onClick={onToggleEqDsp}
            title="Master 7-Band Graphic EQ & DSP Effects Processor"
            className={`text-[8px] max-[960px]:text-[7px] font-extrabold px-[5px] py-[2px] rounded-[4px] cursor-pointer whitespace-nowrap border ${
              eqDspOpen
                ? 'bg-gradient-to-b from-[#0891b2] to-[#0e7490] border-[#67e8f9] text-white'
                : eqDspActive
                  ? 'bg-[#083344] border-[#06b6d4] text-[#67e8f9]'
                  : 'bg-[#1e293b] border-[#475569] hover:border-[#22d3ee] text-[#cbd5e1]'
            }`}
          >
            🎛 EQ/DSP
          </button>

          {(() => {
            const anyMuted =
              Object.values(stylePartMutes).some(Boolean) ||
              Object.values(midiPartMutes).some(Boolean);
            return (
              <button
                type="button"
                onClick={() => setMixerOpen((v) => !v)}
                title="Mixer Balance & Mute Instrumen (Kendang/Drum, Bass, Chord, Gamelan, MIDI)"
                className={`text-[8px] max-[960px]:text-[7px] font-extrabold px-[5px] py-[2px] rounded-[4px] cursor-pointer whitespace-nowrap border ${
                  mixerOpen
                    ? 'bg-gradient-to-b from-[#0284c7] to-[#0369a1] border-[#7dd3fc] text-white'
                    : anyMuted
                      ? 'bg-[#7f1d1d] border-[#fca5a5] text-[#fef2f2]'
                      : 'bg-[#1e293b] border-[#475569] hover:border-[#38bdf8] text-[#cbd5e1]'
                }`}
              >
                {anyMuted ? '🎚 MIX•M' : '🎚 MIX'}
              </button>
            );
          })()}

          {mixerOpen && (
            <div className="absolute right-0 top-[calc(100%+4px)] z-[920] w-[252px] bg-[#0b111e] border-2 border-[#38bdf8] rounded-[6px] p-[8px] shadow-[0_12px_28px_rgba(0,0,0,0.85)] flex flex-col gap-[6px]">
              <div className="flex items-center justify-between border-b border-[#1e293b] pb-[4px]">
                <span className="text-[9px] font-extrabold text-[#38bdf8] tracking-[0.4px]">
                  🎚 MIXER &amp; MUTE INSTRUMEN
                </span>
                <div className="flex items-center gap-[4px]">
                  <button
                    type="button"
                    onClick={() => {
                      onChangeMasterVol(85);
                      onChangeStyleVol(90);
                      onChangeMelodyVol(100);
                      onChangeSongVol(85);
                      onResetPartMutes();
                    }}
                    className="bg-[#1e293b] hover:bg-[#334155] border border-[#475569] text-[#fde047] text-[7.5px] font-bold px-[4px] py-[1px] rounded-[3px] cursor-pointer"
                  >
                    RESET
                  </button>
                  <button
                    type="button"
                    onClick={() => setMixerOpen(false)}
                    className="bg-[#1e293b] hover:bg-[#991b1b] border border-[#475569] text-white text-[8px] font-bold px-[4px] py-[0.5px] rounded-[3px] cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              </div>

              {[
                { label: 'MASTER', val: masterVol, onChange: onChangeMasterVol, accent: 'accent-[#00d2ff]' },
                { label: 'STYLE', val: styleVol, onChange: onChangeStyleVol, accent: 'accent-[#f59e0b]' },
                { label: 'MELODI', val: melodyVol, onChange: onChangeMelodyVol, accent: 'accent-[#38bdf8]' },
                { label: 'SONG/MIDI', val: songVol, onChange: onChangeSongVol, accent: 'accent-[#10b981]' },
              ].map((ch) => (
                <div key={ch.label} className="flex items-center gap-[6px] text-[8px]">
                  <span className="w-[54px] text-[#cbd5e1] font-extrabold shrink-0">{ch.label}</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={ch.val}
                    onChange={(e) => ch.onChange(parseInt(e.target.value, 10))}
                    className={`flex-1 h-[4px] ${ch.accent} cursor-pointer`}
                  />
                  <span className="w-[26px] text-right text-[#fde047] font-bold tabular-nums shrink-0">
                    {ch.val}%
                  </span>
                </div>
              ))}

              {/* Per-Instrument Mute on Style Arranger */}
              <div className="border-t border-[#1e293b] pt-[5px] flex flex-col gap-[3px]">
                <div className="flex items-center justify-between">
                  <span className="text-[7.5px] font-extrabold text-[#fbbf24] tracking-[0.3px]">
                    MUTE PART STYLE (IRINGAN)
                  </span>
                  <span className="text-[6.8px] text-[#94a3b8]">Pad Kendang tetap bunyi</span>
                </div>
                <div className="grid grid-cols-2 gap-[3px]">
                  {(
                    [
                      { key: 'drums', label: '🥁 KDG / DRUM' },
                      { key: 'bass', label: '🎸 BASS' },
                      { key: 'chord', label: '🎹 CHORD / GITAR' },
                      { key: 'melody', label: '🎵 GAMELAN / SULING' },
                    ] as const
                  ).map((item) => {
                    const muted = stylePartMutes[item.key];
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => onToggleStylePartMute(item.key)}
                        className={`text-[7.2px] font-extrabold px-[4px] py-[2.5px] rounded-[3px] border cursor-pointer text-left flex items-center justify-between gap-[3px] ${
                          muted
                            ? 'bg-[#7f1d1d] border-[#f87171] text-[#fecaca]'
                            : 'bg-[#111827] border-[#334155] text-[#e2e8f0] hover:border-[#fbbf24]'
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        <span className={`text-[6.5px] font-black shrink-0 ${muted ? 'text-[#fca5a5]' : 'text-[#4ade80]'}`}>
                          {muted ? 'OFF' : 'ON'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Per-Instrument Mute on MIDI Player */}
              <div className="border-t border-[#1e293b] pt-[5px] flex flex-col gap-[3px]">
                <span className="text-[7.5px] font-extrabold text-[#38bdf8] tracking-[0.3px]">
                  MUTE PART MIDI PLAYER
                </span>
                <div className="grid grid-cols-5 gap-[2.5px]">
                  {(
                    [
                      { key: 'drums', label: 'DRM', tip: 'Bisukan Drum / Kendang MIDI (Ch 10)' },
                      { key: 'bass', label: 'BAS', tip: 'Bisukan Bass MIDI' },
                      { key: 'chord', label: 'CHD', tip: 'Bisukan Piano / Gitar / Chord MIDI' },
                      { key: 'pad', label: 'PAD', tip: 'Bisukan Strings / Pad MIDI' },
                      { key: 'lead', label: 'LED', tip: 'Bisukan Lead / Brass / Suling MIDI' },
                    ] as const
                  ).map((item) => {
                    const muted = midiPartMutes[item.key];
                    return (
                      <button
                        key={item.key}
                        type="button"
                        title={item.tip}
                        onClick={() => onToggleMidiPartMute(item.key)}
                        className={`text-[7px] font-black py-[2.5px] rounded-[3px] border cursor-pointer text-center ${
                          muted
                            ? 'bg-[#7f1d1d] border-[#f87171] text-[#fecaca] line-through'
                            : 'bg-[#111827] border-[#334155] text-[#bae6fd] hover:border-[#38bdf8]'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Voice Quick Strip */}
      <div className="flex items-center gap-[5px] h-[28px] max-[960px]:h-[24px] px-[6px] max-[960px]:px-[4px] bg-[#11151d] border-b border-[#262f40] shrink-0 overflow-x-auto touch-pan-x">
        <span className="text-[9px] font-black text-[#38bdf8] tracking-[0.4px] shrink-0">VOICE:</span>
        <button
          type="button"
          onClick={() => onStepVoice(-1)}
          className="bg-[#1e293b] border border-[#475569] hover:border-[#38bdf8] text-[#f8fafc] w-[20px] h-[20px] max-[960px]:h-[18px] rounded-[3px] text-[9px] font-black cursor-pointer shrink-0 flex items-center justify-center"
        >
          ◀
        </button>

        <div className="flex gap-[4px] items-center">
          {VOICES.map((v, idx) => {
            const isSax = v.type === 'saxophone';
            const isActive = idx === voiceIdx;
            return (
              <button
                key={v.id}
                ref={isActive ? activeChipRef : null}
                type="button"
                title={v.name}
                onClick={() => onQuickSelectVoice(idx)}
                className={`text-[9px] max-[960px]:text-[8px] font-extrabold px-[7px] py-[1px] h-[21px] max-[960px]:h-[18px] rounded-[3px] cursor-pointer whitespace-nowrap shrink-0 border leading-none flex items-center ${
                  isSax
                    ? isActive
                      ? 'bg-gradient-to-b from-[#d97706] to-[#b45309] border-[#fde047] text-white'
                      : 'bg-[#1e293b] border-[#f59e0b] text-[#fde68a]'
                    : isActive
                      ? 'bg-gradient-to-b from-[#0284c7] to-[#0369a1] border-[#7dd3fc] text-white'
                      : 'bg-[#1e293b] border-[#334155] text-[#e2e8f0] hover:border-[#475569]'
                }`}
              >
                {v.short}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => onStepVoice(1)}
          className="bg-[#1e293b] border border-[#475569] hover:border-[#38bdf8] text-[#f8fafc] w-[20px] h-[20px] max-[960px]:h-[18px] rounded-[3px] text-[9px] font-black cursor-pointer shrink-0 flex items-center justify-center"
        >
          ▶
        </button>

        {/* Dual Voice Layer (Right 1 + Right 2) */}
        <div className="flex items-center gap-[2.5px] pl-[5px] border-l border-[#262f40] shrink-0">
          <button
            type="button"
            onClick={onToggleDualVoice}
            title="Aktifkan/Matikan Dual Voice (Gabungkan Suara Utama R1 + Lapisan R2)"
            className={`text-[7.5px] font-black px-[5px] h-[17px] rounded-[3px] border cursor-pointer whitespace-nowrap ${
              dualVoiceOn
                ? 'bg-gradient-to-b from-[#0ea5e9] to-[#0284c7] border-[#7dd3fc] text-white'
                : 'bg-[#1e293b] border-[#475569] text-[#cbd5e1] hover:border-[#38bdf8]'
            }`}
          >
            {dualVoiceOn ? 'DUAL: ON' : 'DUAL'}
          </button>
          <select
            aria-label="Pilih Voice Lapisan R2"
            value={voice2Idx}
            onChange={(e) => onSelectVoice2(parseInt(e.target.value, 10))}
            title="Pilih suara lapisan kedua (Right 2)"
            className={`h-[17px] max-w-[82px] bg-[#0f172a] border rounded-[3px] text-[7.5px] font-bold px-[3px] outline-none cursor-pointer ${
              dualVoiceOn ? 'border-[#38bdf8] text-[#e0f2fe]' : 'border-[#334155] text-[#94a3b8]'
            }`}
          >
            {VOICES.map((v, idx) => (
              <option key={v.id} value={idx}>
                R2: {v.short}
              </option>
            ))}
          </select>
        </div>

        {/* Registration Memory Bank (REG 1–4 + MEM SAVE) */}
        <div className="flex items-center gap-[2.5px] ml-auto pl-[6px] border-l border-[#262f40] shrink-0">
          <button
            type="button"
            onClick={() => setRegSaveArmed((v) => !v)}
            title="Klik MEM lalu klik 1–4 untuk menyimpan preset Style, Voice, Tempo, Transpose, Reverb & Oktaf"
            className={`text-[7.5px] font-black px-[5px] h-[17px] rounded-[3px] border cursor-pointer whitespace-nowrap ${
              regSaveArmed
                ? 'bg-[#dc2626] border-[#fca5a5] text-white animate-pulse'
                : 'bg-[#1e293b] border-[#475569] text-[#fbbf24] hover:border-[#fbbf24]'
            }`}
          >
            {regSaveArmed ? 'SIMPAN→' : 'MEM'}
          </button>
          {[0, 1, 2, 3].map((slotIdx) => {
            const hasSaved = Boolean(registrations[slotIdx]);
            const isSelected = activeRegIdx === slotIdx && !regSaveArmed;
            return (
              <button
                key={slotIdx}
                type="button"
                title={
                  regSaveArmed
                    ? `Simpan pengaturan sekarang ke REG ${slotIdx + 1}`
                    : hasSaved
                      ? `Panggil Registration Memory ${slotIdx + 1}`
                      : `Slot REG ${slotIdx + 1} kosong (klik MEM lalu ${slotIdx + 1} untuk simpan)`
                }
                onClick={() => {
                  if (regSaveArmed) {
                    onSaveRegistration(slotIdx);
                    setRegSaveArmed(false);
                  } else {
                    onRecallRegistration(slotIdx);
                  }
                }}
                className={`w-[19px] h-[17px] rounded-[3px] text-[8px] font-black cursor-pointer border flex items-center justify-center ${
                  regSaveArmed
                    ? 'bg-[#7f1d1d] border-[#fca5a5] text-white hover:bg-[#dc2626]'
                    : isSelected
                      ? 'bg-gradient-to-b from-[#10b981] to-[#047857] border-[#6ee7b7] text-white'
                      : hasSaved
                        ? 'bg-[#1e293b] border-[#38bdf8] text-[#e0f2fe]'
                        : 'bg-[#0f172a] border-[#334155] text-[#64748b]'
                }`}
              >
                {slotIdx + 1}
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Piano Stage */}
      <div
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        className={`flex-1 flex flex-col px-[6px] pt-[4px] pb-[6px] bg-[#0d1015] gap-[4px] min-h-0 ${
          kbMode === 'SPLIT' ? 'justify-center' : 'justify-stretch'
        }`}
      >
        {kbMode === 'DUAL' && (
          <div className="flex flex-col flex-1 min-h-0 bg-[#171b24] border border-[#2e3748] rounded-[5px] px-[4px] pt-[2px] pb-[3px]">
            <div className="flex justify-between items-center h-[14px] text-[8px] font-extrabold px-[4px] text-[#94a3b8] shrink-0">
              <span className="text-[#fbbf24] truncate">
                DECK ATAS: CHORD (C2–B3) — {leftVoiceOn ? 'SUARA PAD AKTIF' : 'PINDAH NADA SAJA'}
              </span>
              <span className="text-[#fde047] shrink-0 ml-2">CHORD: {chordLabel}</span>
            </div>
            <PianoBed
              startMidi={36}
              endMidi={59}
              defaultZone="CHORD"
              splitPointMidi={null}
              pressedKeys={pressedKeys}
              guideMidis={guideMidis}
            />
          </div>
        )}

        <div
          className={`flex flex-col min-h-0 bg-[#171b24] border border-[#2e3748] rounded-[5px] px-[4px] pt-[2px] pb-[3px] ${
            kbMode === 'SPLIT' ? 'flex-none h-[clamp(150px,26vh,205px)]' : 'flex-1'
          }`}
        >
          <div className="flex justify-between items-center h-[14px] text-[8px] font-extrabold px-[4px] text-[#94a3b8] shrink-0">
            <span className="text-[#38bdf8] truncate">
              {kbMode === 'DUAL'
                ? `DECK BAWAH: MELODI (C${4 + melodyOctave}–C${6 + melodyOctave} / 25 TUTS) — ${activeVoiceName}`
                : `1 BARIS SPLIT: KIRI CHORD (C2–${formatMidiName(splitPointMidi - 1)} ${leftVoiceOn ? '• SUARA' : '• DIAM'}) | KANAN MELODI (${formatMidiName(splitPointMidi)}–C6) — ${activeVoiceName}`}
            </span>
            <span className="text-[#38bdf8] shrink-0 ml-2">{melodyStatus}</span>
          </div>
          {kbMode === 'DUAL' ? (
            <PianoBed
              startMidi={60}
              endMidi={84}
              defaultZone="MELODY"
              splitPointMidi={null}
              pressedKeys={pressedKeys}
            />
          ) : (
            <PianoBed
              startMidi={36}
              endMidi={84}
              defaultZone="MELODY"
              splitPointMidi={splitPointMidi}
              pressedKeys={pressedKeys}
              guideMidis={guideMidis}
            />
          )}
        </div>
      </div>
    </>
  );
};
