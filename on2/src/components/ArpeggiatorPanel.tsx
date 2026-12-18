import React, { useEffect, useMemo, useRef, useState } from 'react';
import { audioEngine } from '../audio/AudioEngine';
import {
  ARP_PATTERNS,
  ARP_QUICK_PRESETS,
  ARP_RATES,
  ArpPatternId,
  ArpRateId,
  ArpSourceMode,
  ArpeggiatorState,
  buildArpSequence,
  DEFAULT_ARP_STATE,
  getRateStepsPerBeat,
} from '../audio/arpeggiator';
import { getChordIntervals } from '../audio/parsers';
import { formatMidiName, VOICES } from '../data/workstationData';

interface ArpeggiatorPanelProps {
  open: boolean;
  arpState: ArpeggiatorState;
  tempo: number;
  chordLabel: string;
  activeVoiceIdx: number;
  onChangeArp: (next: ArpeggiatorState) => void;
  onClose: () => void;
}

const PatternGlyph: React.FC<{ pattern: ArpPatternId; active: boolean }> = ({ pattern, active }) => {
  const stroke = active ? '#22d3ee' : '#94a3b8';
  const dot = active ? '#fde047' : '#64748b';

  const pointsMap: Record<ArpPatternId, Array<[number, number]>> = {
    up: [
      [4, 18],
      [12, 14],
      [20, 10],
      [28, 6],
      [36, 3],
    ],
    down: [
      [4, 3],
      [12, 7],
      [20, 11],
      [28, 15],
      [36, 18],
    ],
    upDown: [
      [4, 18],
      [12, 10],
      [20, 3],
      [28, 10],
      [36, 18],
    ],
    downUp: [
      [4, 3],
      [12, 11],
      [20, 18],
      [28, 11],
      [36, 3],
    ],
    converge: [
      [4, 18],
      [12, 3],
      [20, 14],
      [28, 7],
      [36, 11],
    ],
    alberti: [
      [4, 18],
      [12, 5],
      [20, 11],
      [28, 5],
      [36, 18],
    ],
    harp: [
      [4, 18],
      [11, 13],
      [18, 8],
      [25, 3],
      [31, 6],
      [37, 2],
    ],
    random: [
      [4, 13],
      [12, 4],
      [20, 17],
      [28, 7],
      [36, 12],
    ],
  };

  const pts = pointsMap[pattern];
  const polyline = pts.map(([x, y]) => `${x},${y}`).join(' ');

  return (
    <svg width="40" height="21" viewBox="0 0 40 21" className="shrink-0" aria-hidden="true">
      <polyline
        points={polyline}
        fill="none"
        stroke={stroke}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {pts.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="1.7" fill={dot} />
      ))}
    </svg>
  );
};

export const ArpeggiatorPanel: React.FC<ArpeggiatorPanelProps> = ({
  open,
  arpState,
  tempo,
  chordLabel,
  activeVoiceIdx,
  onChangeArp,
  onClose,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const dragOffsetRef = useRef<{ dx: number; dy: number } | null>(null);

  const [telemetry, setTelemetry] = useState<{
    running: boolean;
    activeStep: number;
    sequence: number[];
    lastMidi: number | null;
  }>({
    running: false,
    activeStep: -1,
    sequence: [],
    lastMidi: null,
  });

  // 60fps step playhead monitor while panel is open
  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    let prevStep = -2;
    let prevRunning = false;
    let prevLen = -1;
    let prevLast: number | null = -1;

    const tick = () => {
      const snap = audioEngine.getArpTelemetry();
      if (
        snap.activeStep !== prevStep ||
        snap.running !== prevRunning ||
        snap.sequence.length !== prevLen ||
        snap.lastMidi !== prevLast
      ) {
        prevStep = snap.activeStep;
        prevRunning = snap.running;
        prevLen = snap.sequence.length;
        prevLast = snap.lastMidi;
        setTelemetry(snap);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [open]);

  // Preview sequence from current chord when arpeggiator is idle so user always sees the contour
  const previewSequence = useMemo(() => {
    if (telemetry.sequence.length > 0) return telemetry.sequence;
    const ivs = getChordIntervals(audioEngine.chordType);
    const base = ivs.map((iv) => 60 + audioEngine.chordRoot + iv);
    return buildArpSequence(base, arpState.pattern, arpState.octaveRange);
  }, [arpState.octaveRange, arpState.pattern, chordLabel, telemetry.sequence]);

  const stepMetrics = useMemo(() => {
    const spb = getRateStepsPerBeat(arpState.rate);
    const stepMs = Math.round(60000 / Math.max(50, Math.min(240, tempo)) / spb);
    const hz = (1000 / Math.max(1, stepMs)).toFixed(1);
    return { stepMs, hz };
  }, [arpState.rate, tempo]);

  const updateField = <K extends keyof ArpeggiatorState>(key: K, val: ArpeggiatorState[K]) => {
    onChangeArp({ ...arpState, [key]: val });
  };

  const handleToggleAudition = () => {
    if (!arpState.enabled) {
      onChangeArp({ ...arpState, enabled: true, latch: true });
      audioEngine.triggerArpAudition(true);
    } else if (telemetry.running) {
      audioEngine.triggerArpAudition(false);
      audioEngine.stopArpeggiator();
    } else {
      onChangeArp({ ...arpState, latch: true });
      audioEngine.triggerArpAudition(true);
    }
  };

  const handleStartDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, select, input')) return;
    const rect = panelRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragOffsetRef.current = { dx: e.clientX - rect.left, dy: e.clientY - rect.top };

    const onMove = (ev: PointerEvent) => {
      if (!dragOffsetRef.current || !panelRef.current) return;
      const bw = panelRef.current.offsetWidth || 720;
      const bh = panelRef.current.offsetHeight || 410;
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

  const activeR1Name = VOICES[activeVoiceIdx]?.short ?? 'Voice R1';

  return (
    <div
      ref={panelRef}
      style={
        pos
          ? { left: `${pos.x}px`, top: `${pos.y}px` }
          : { left: '50%', top: '28px', transform: 'translateX(-50%)' }
      }
      className="fixed z-[948] w-[min(96vw,740px)] max-h-[calc(100dvh-155px)] bg-[#0b0f18] border border-[#334155] rounded-[8px] shadow-[0_20px_50px_rgba(0,0,0,0.9)] flex flex-col overflow-hidden"
    >
      {/* Draggable Studio Rack Header */}
      <div
        onPointerDown={handleStartDrag}
        className="flex items-center justify-between gap-2 px-[12px] py-[7px] bg-[#111827] border-b border-[#1e293b] cursor-grab active:cursor-grabbing shrink-0 select-none flex-wrap"
      >
        <div className="flex items-center gap-[10px] min-w-0">
          <h2 className="text-[12px] font-bold tracking-[0.2px] text-[#f1f5f9] whitespace-nowrap">
            Arpeggiator
          </h2>
          <div className="hidden sm:flex items-center gap-[6px] text-[10px] font-mono tabular-nums text-[#94a3b8]">
            <span className="text-[#4ade80] font-semibold">{chordLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{tempo} BPM</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#22d3ee] font-semibold">{arpState.rate}</span>
            <span aria-hidden="true">·</span>
            <span>{stepMetrics.stepMs} ms</span>
          </div>
        </div>

        <div className="flex items-center gap-[5px] shrink-0">
          <button
            type="button"
            onClick={() => updateField('enabled', !arpState.enabled)}
            className={`text-[10px] font-bold px-[9px] py-[3px] rounded-[4px] border cursor-pointer whitespace-nowrap transition-colors ${
              arpState.enabled
                ? 'bg-[#0891b2] border-[#67e8f9] text-white'
                : 'bg-[#1e293b] border-[#334155] text-[#cbd5e1] hover:text-white'
            }`}
          >
            {arpState.enabled ? 'ARP: ON' : 'ARP: OFF'}
          </button>

          <button
            type="button"
            onClick={handleToggleAudition}
            title="Putar / Hentikan pratinjau Arpeggiator pada akor saat ini"
            className={`text-[10px] font-bold px-[9px] py-[3px] rounded-[4px] border cursor-pointer whitespace-nowrap transition-colors ${
              telemetry.running
                ? 'bg-[#dc2626] border-[#fca5a5] text-white'
                : 'bg-[#059669] hover:bg-[#10b981] border-[#6ee7b7] text-white'
            }`}
          >
            {telemetry.running ? '⏹ Stop' : '▶ Audition'}
          </button>

          <button
            type="button"
            onClick={() => onChangeArp({ ...DEFAULT_ARP_STATE, enabled: arpState.enabled })}
            title="Kembalikan parameter Arpeggiator ke pengaturan default"
            className="bg-[#1e293b] hover:bg-[#334155] border border-[#334155] text-[#fde047] text-[9.5px] font-semibold px-[7px] py-[3px] rounded-[4px] cursor-pointer whitespace-nowrap"
          >
            Reset
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Arpeggiator"
            className="bg-[#1e293b] hover:bg-[#991b1b] border border-[#334155] text-[#e2e8f0] hover:text-white text-[10px] font-bold px-[8px] py-[3px] rounded-[4px] cursor-pointer whitespace-nowrap"
          >
            Tutup ✕
          </button>
        </div>
      </div>

      {/* Main Scrollable Body */}
      <div className="flex flex-col gap-[10px] p-[12px] overflow-y-auto bg-[#0a0e16]">
        {/* Live Sequence Visualizer */}
        <div className="bg-[#070a10] border border-[#1e293b] rounded-[5px] px-[10px] py-[8px] flex flex-col gap-[6px]">
          <div className="flex items-center justify-between gap-2 text-[10px]">
            <span className="font-semibold text-[#cbd5e1]">
              Melodic Sequence
              <span className="font-normal text-[#64748b] ml-2">
                {telemetry.running
                  ? `Playing · ${telemetry.lastMidi !== null ? formatMidiName(telemetry.lastMidi) : ''}`
                  : 'Standby · tekan akor, klik Audition, atau nyalakan Style'}
              </span>
            </span>
            <span className="font-mono tabular-nums text-[9.5px] text-[#94a3b8]">
              {previewSequence.length} steps · {stepMetrics.hz} Hz
            </span>
          </div>

          <div className="flex items-center gap-[3px] overflow-x-auto pb-[1px]">
            {previewSequence.slice(0, 16).map((midi, idx) => {
              const isLit = telemetry.running && telemetry.activeStep === idx;
              return (
                <div
                  key={`${midi}-${idx}`}
                  className={`min-w-[36px] flex-1 h-[24px] rounded-[3px] border font-mono tabular-nums text-[9.5px] font-bold flex items-center justify-center transition-colors ${
                    isLit
                      ? 'bg-[#06b6d4] border-[#a5f3fc] text-[#041019] shadow-[0_0_8px_rgba(6,182,212,0.75)]'
                      : idx === 0
                        ? 'bg-[#131b2b] border-[#334155] text-[#fde047]'
                        : 'bg-[#0e1420] border-[#1e293b] text-[#94a3b8]'
                  }`}
                >
                  {formatMidiName(midi)}
                </div>
              );
            })}
          </div>
        </div>

        {/* Pattern Selector Grid (8 Melodic Patterns) */}
        <div className="flex flex-col gap-[6px]">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-semibold text-[#e2e8f0]">Pattern Selector</span>
            <span className="text-[9.5px] text-[#94a3b8]">
              {ARP_PATTERNS.find((p) => p.id === arpState.pattern)?.desc}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-[5px]">
            {ARP_PATTERNS.map((pat) => {
              const isSelected = arpState.pattern === pat.id;
              return (
                <button
                  key={pat.id}
                  type="button"
                  onClick={() => updateField('pattern', pat.id)}
                  className={`flex items-center justify-between gap-[6px] px-[8px] py-[6px] rounded-[5px] border text-left cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#0e2236] border-[#06b6d4] text-[#f8fafc]'
                      : 'bg-[#111827]/75 hover:bg-[#1e293b] border-[#1e293b] text-[#cbd5e1]'
                  }`}
                >
                  <div className="flex flex-col min-w-0">
                    <span className="text-[10.5px] font-bold truncate">{pat.name}</span>
                    <span className="font-mono text-[8.5px] text-[#64748b]">{pat.short}</span>
                  </div>
                  <PatternGlyph pattern={pat.id} active={isSelected} />
                </button>
              );
            })}
          </div>
        </div>

        {/* Rate Control & Performance Routing */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-[8px]">
          {/* Rate Division + Octave Span */}
          <div className="bg-[#111827]/70 border border-[#1e293b] rounded-[5px] p-[9px] flex flex-col gap-[8px]">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-semibold text-[#e2e8f0]">Rate Control (Sync BPM)</span>
              <span className="font-mono tabular-nums text-[9.5px] text-[#22d3ee]">
                {stepMetrics.stepMs} ms / step
              </span>
            </div>

            <div className="grid grid-cols-6 gap-[3px]">
              {ARP_RATES.map((r) => {
                const active = arpState.rate === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    title={r.desc}
                    onClick={() => updateField('rate', r.id as ArpRateId)}
                    className={`h-[26px] rounded-[4px] border font-mono tabular-nums text-[10px] font-bold cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#0891b2] border-[#67e8f9] text-white'
                        : 'bg-[#0b0f18] hover:bg-[#1e293b] border-[#263248] text-[#cbd5e1]'
                    }`}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-[8px] pt-[4px] border-t border-[#1e293b]">
              <div className="flex items-center gap-[4px]">
                <span className="text-[9.5px] font-semibold text-[#94a3b8]">Octave</span>
                {([1, 2, 3] as const).map((oct) => (
                  <button
                    key={oct}
                    type="button"
                    onClick={() => updateField('octaveRange', oct)}
                    className={`px-[7px] h-[22px] rounded-[3px] border font-mono text-[9.5px] font-bold cursor-pointer ${
                      arpState.octaveRange === oct
                        ? 'bg-[#1e3a5f] border-[#38bdf8] text-white'
                        : 'bg-[#0b0f18] border-[#263248] text-[#94a3b8] hover:text-white'
                    }`}
                  >
                    {oct}x
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => updateField('latch', !arpState.latch)}
                title="Latch menahan arpeggio tetap mengalir saat jari dilepas dari tuts"
                className={`px-[9px] h-[22px] rounded-[3px] border text-[9.5px] font-bold cursor-pointer whitespace-nowrap ${
                  arpState.latch
                    ? 'bg-[#064e3b] border-[#34d399] text-[#a7f3d0]'
                    : 'bg-[#0b0f18] border-[#263248] text-[#94a3b8] hover:text-white'
                }`}
              >
                Latch: {arpState.latch ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>

          {/* Source, Voice & Groove Dynamics */}
          <div className="bg-[#111827]/70 border border-[#1e293b] rounded-[5px] p-[9px] flex flex-col gap-[7px]">
            <div className="flex items-center justify-between gap-[6px]">
              <span className="text-[9.5px] font-semibold text-[#94a3b8] shrink-0">Trigger Source</span>
              <div className="flex items-center gap-[2px] bg-[#0b0f18] border border-[#263248] rounded-[4px] p-[1.5px]">
                {(
                  [
                    { id: 'CHORD', label: 'Chord' },
                    { id: 'MELODY', label: 'Melody' },
                    { id: 'BOTH', label: 'Both' },
                  ] as Array<{ id: ArpSourceMode; label: string }>
                ).map((src) => (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => updateField('source', src.id)}
                    className={`px-[7px] py-[2px] rounded-[3px] text-[9px] font-bold cursor-pointer transition-colors ${
                      arpState.source === src.id
                        ? 'bg-[#1e293b] text-[#fde047]'
                        : 'text-[#64748b] hover:text-[#cbd5e1]'
                    }`}
                  >
                    {src.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-[8px]">
              <label htmlFor="arpVoiceSelect" className="text-[9.5px] font-semibold text-[#94a3b8] shrink-0">
                Arp Voice
              </label>
              <select
                id="arpVoiceSelect"
                value={arpState.arpVoiceIdx === null ? 'follow' : String(arpState.arpVoiceIdx)}
                onChange={(e) => {
                  const v = e.target.value;
                  updateField('arpVoiceIdx', v === 'follow' ? null : parseInt(v, 10));
                }}
                className="flex-1 max-w-[195px] h-[22px] bg-[#0b0f18] border border-[#334155] rounded-[4px] text-[9.5px] font-semibold text-[#e2e8f0] px-[6px] outline-none cursor-pointer"
              >
                <option value="follow">Ikuti Voice R1 ({activeR1Name})</option>
                {VOICES.map((v, idx) => (
                  <option key={v.id} value={idx}>
                    {v.name} ({v.cat})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-[4px] pt-[2px]">
              {[
                {
                  id: 'arpSwing',
                  label: 'Swing',
                  min: 0,
                  max: 50,
                  value: arpState.swing,
                  unit: '%',
                  onChange: (v: number) => updateField('swing', v),
                },
                {
                  id: 'arpAccent',
                  label: 'Dynamics',
                  min: 40,
                  max: 100,
                  value: arpState.accent,
                  unit: '%',
                  onChange: (v: number) => updateField('accent', v),
                },
                {
                  id: 'arpVol',
                  label: 'Arp Level',
                  min: 0,
                  max: 100,
                  value: arpState.volume,
                  unit: '%',
                  onChange: (v: number) => updateField('volume', v),
                },
              ].map((s) => (
                <div key={s.id} className="flex items-center gap-[8px] text-[9.5px]">
                  <label htmlFor={s.id} className="w-[54px] text-[#94a3b8] font-semibold shrink-0">
                    {s.label}
                  </label>
                  <input
                    id={s.id}
                    type="range"
                    min={s.min}
                    max={s.max}
                    value={s.value}
                    onChange={(e) => s.onChange(parseInt(e.target.value, 10))}
                    className="flex-1 h-[4px] accent-[#06b6d4] cursor-pointer"
                  />
                  <span className="w-[32px] text-right font-mono tabular-nums text-[#e2e8f0] font-semibold shrink-0">
                    {s.value}
                    {s.unit}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* One-Click Musical Accompaniment Presets */}
        <div className="flex flex-col gap-[5px] pt-[4px] border-t border-[#1e293b]">
          <span className="text-[10px] font-semibold text-[#94a3b8]">Quick Accompaniment Presets</span>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-[4px]">
            {ARP_QUICK_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  onChangeArp({
                    ...arpState,
                    ...preset.state,
                    enabled: true,
                  })
                }
                className="bg-[#111827] hover:bg-[#1e293b] border border-[#263248] hover:border-[#06b6d4] rounded-[4px] px-[7px] py-[5px] text-left cursor-pointer transition-colors flex flex-col gap-[1px]"
              >
                <span className="text-[9.5px] font-bold text-[#f1f5f9] truncate">{preset.name}</span>
                <span className="font-mono text-[8px] text-[#94a3b8] truncate">{preset.detail}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
