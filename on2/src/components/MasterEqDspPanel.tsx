import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { audioEngine } from '../audio/AudioEngine';
import {
  DEFAULT_DSP_STATE,
  DSP_SCENE_PRESETS,
  DspProcessorState,
  DspTargetBus,
  EQ_BAND_SPECS,
  EQ_PRESETS,
  ReverbRoomMode,
} from '../audio/dspPresets';

interface MasterEqDspPanelProps {
  open: boolean;
  dspState: DspProcessorState;
  tempo: number;
  onChangeDsp: (next: DspProcessorState) => void;
  onClose: () => void;
}

const MIN_FREQ = 35;
const MAX_FREQ = 16500;

function freqToNormX(freq: number): number {
  return Math.log(freq / MIN_FREQ) / Math.log(MAX_FREQ / MIN_FREQ);
}

function normXToFreq(x: number): number {
  return MIN_FREQ * Math.pow(MAX_FREQ / MIN_FREQ, x);
}

// Analytical preview curve when AudioContext is not yet started
function estimateEqCurveDb(freqs: Float32Array<ArrayBuffer>, bands: readonly number[]): Float32Array<ArrayBuffer> {
  const out = new Float32Array(new ArrayBuffer(freqs.length * 4));
  for (let i = 0; i < freqs.length; i++) {
    const f = freqs[i];
    const logF = Math.log2(f);
    let total = 0;
    for (let b = 0; b < EQ_BAND_SPECS.length; b++) {
      const gain = bands[b] ?? 0;
      if (Math.abs(gain) < 0.05) continue;
      const spec = EQ_BAND_SPECS[b];
      const logC = Math.log2(spec.freq);
      if (spec.type === 'lowshelf') {
        total += gain / (1 + Math.exp((logF - logC) * 2.2));
      } else if (spec.type === 'highshelf') {
        total += gain / (1 + Math.exp((logC - logF) * 2.2));
      } else {
        const dist = logF - logC;
        total += gain * Math.exp(-(dist * dist) / 0.52);
      }
    }
    out[i] = Math.max(-14, Math.min(14, total));
  }
  return out;
}

interface VerticalEqFaderProps {
  label: string;
  value: number;
  disabled: boolean;
  onChange: (db: number) => void;
}

const VerticalEqFader: React.FC<VerticalEqFaderProps> = ({ label, value, disabled, onChange }) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const updateFromClientY = useCallback(
    (clientY: number) => {
      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const ratio = 1 - Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
      const rawDb = -12 + ratio * 24;
      const snapped = Math.round(rawDb * 2) / 2;
      onChange(Math.max(-12, Math.min(12, snapped)));
    },
    [onChange],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    draggingRef.current = true;
    (e.currentTarget as HTMLDivElement).setPointerCapture?.(e.pointerId);
    updateFromClientY(e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    updateFromClientY(e.clientY);
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      e.preventDefault();
      onChange(Math.min(12, Math.round((value + 0.5) * 2) / 2));
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      e.preventDefault();
      onChange(Math.max(-12, Math.round((value - 0.5) * 2) / 2));
    } else if (e.key === 'Home') {
      e.preventDefault();
      onChange(0);
    }
  };

  const pct = ((value + 12) / 24) * 100;
  const fillBottom = value >= 0 ? 50 : pct;
  const fillHeight = Math.abs(pct - 50);

  return (
    <div className="flex flex-col items-center gap-[4px] select-none min-w-0">
      <span
        className={`font-mono tabular-nums text-[9px] font-bold leading-none ${
          disabled
            ? 'text-[#64748b]'
            : value > 0
              ? 'text-[#22d3ee]'
              : value < 0
                ? 'text-[#fbbf24]'
                : 'text-[#cbd5e1]'
        }`}
      >
        {value > 0 ? `+${value.toFixed(1)}` : value.toFixed(1)}
      </span>

      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label={`EQ ${label} Hz`}
        aria-valuemin={-12}
        aria-valuemax={12}
        aria-valuenow={value}
        title={`Geser untuk atur ${label} Hz (klik ganda untuk reset 0 dB)`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={() => onChange(0)}
        onKeyDown={handleKeyDown}
        className="relative w-[26px] h-[108px] flex items-center justify-center cursor-ns-resize touch-none focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#22d3ee] rounded-[3px]"
      >
        {/* Rail background */}
        <div className="relative w-[5px] h-full bg-[#090d14] border border-[#1e293b] rounded-full overflow-hidden">
          {/* Center zero line */}
          <div className="absolute left-0 right-0 top-1/2 h-[1px] bg-[#475569]" />
          {/* Active boost/cut bar */}
          <div
            style={{
              bottom: `${fillBottom}%`,
              height: `${fillHeight}%`,
            }}
            className={`absolute left-0 right-0 ${
              disabled ? 'bg-[#475569]' : value >= 0 ? 'bg-[#06b6d4]' : 'bg-[#f59e0b]'
            }`}
          />
        </div>

        {/* Center notch ticks */}
        <div className="pointer-events-none absolute left-[2px] right-[2px] top-1/2 -translate-y-1/2 flex justify-between">
          <span className="w-[4px] h-[1px] bg-[#475569]" />
          <span className="w-[4px] h-[1px] bg-[#475569]" />
        </div>

        {/* Metallic Fader Cap */}
        <div
          style={{ bottom: `calc(${pct}% - 7px)` }}
          className={`pointer-events-none absolute left-1/2 -translate-x-1/2 w-[20px] h-[14px] rounded-[2px] border flex items-center justify-center shadow-[0_2px_5px_rgba(0,0,0,0.75)] ${
            disabled
              ? 'bg-[#1e293b] border-[#334155]'
              : 'bg-gradient-to-b from-[#475569] via-[#1e293b] to-[#0f172a] border-[#94a3b8]'
          }`}
        >
          <span
            className={`w-[12px] h-[2px] rounded-full ${
              disabled
                ? 'bg-[#64748b]'
                : value > 0
                  ? 'bg-[#22d3ee]'
                  : value < 0
                    ? 'bg-[#fbbf24]'
                    : 'bg-[#e2e8f0]'
            }`}
          />
        </div>
      </div>

      <span className="font-mono text-[8.5px] font-bold text-[#94a3b8] leading-none">{label}</span>
    </div>
  );
};

interface ParamSliderProps {
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  disabled?: boolean;
  accent?: 'cyan' | 'amber';
  onChange: (val: number) => void;
}

const ParamSlider: React.FC<ParamSliderProps> = ({
  label,
  valueLabel,
  min,
  max,
  step = 1,
  value,
  disabled = false,
  accent = 'cyan',
  onChange,
}) => (
  <div className="flex items-center gap-[6px]">
    <span className="text-[9px] font-semibold text-[#94a3b8] w-[54px] shrink-0">{label}</span>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className={`flex-1 h-[4px] cursor-pointer disabled:opacity-40 ${
        accent === 'amber' ? 'accent-[#f59e0b]' : 'accent-[#06b6d4]'
      }`}
    />
    <span className="font-mono tabular-nums text-[9px] font-bold text-[#e2e8f0] w-[42px] text-right shrink-0">
      {valueLabel}
    </span>
  </div>
);

export const MasterEqDspPanel: React.FC<MasterEqDspPanelProps> = ({
  open,
  dspState,
  tempo,
  onChangeDsp,
  onClose,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const peakHoldRef = useRef(0);
  const [vuLevel, setVuLevel] = useState(0);
  const [vuPeak, setVuPeak] = useState(0);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const dragOffsetRef = useRef<{ dx: number; dy: number } | null>(null);

  const sampleFreqs = useMemo(() => {
    const n = 96;
    const arr = new Float32Array(new ArrayBuffer(n * 4));
    for (let i = 0; i < n; i++) {
      arr[i] = normXToFreq(i / (n - 1));
    }
    return arr;
  }, []);

  const dspStateRef = useRef(dspState);
  dspStateRef.current = dspState;

  // Real-time 60fps Canvas Spectrum Analyzer + Calibrated EQ Response Curve
  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    const freqBins = new Uint8Array(new ArrayBuffer(128));
    let frameCounter = 0;

    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          const st = dspStateRef.current;

          // Deep calibrated obsidian oscilloscope background
          ctx.fillStyle = '#070a10';
          ctx.fillRect(0, 0, w, h);

          // Horizontal dB gridlines (-12, -6, 0, +6, +12 dB)
          ctx.lineWidth = 1;
          for (const db of [-12, -6, 0, 6, 12]) {
            const y = Math.round(h / 2 - (db / 14) * (h / 2)) + 0.5;
            ctx.strokeStyle = db === 0 ? 'rgba(148, 163, 184, 0.36)' : 'rgba(51, 65, 85, 0.45)';
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
          }

          // Vertical band frequency markers
          ctx.strokeStyle = 'rgba(51, 65, 85, 0.45)';
          for (const spec of EQ_BAND_SPECS) {
            const x = Math.round(freqToNormX(spec.freq) * w) + 0.5;
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, h);
            ctx.stroke();
          }

          // Live FFT Spectrum bars
          const peak = audioEngine.getSpectrumData(freqBins);
          const barCount = 42;
          const barGap = 2;
          const barW = Math.max(2, (w - barGap * (barCount - 1)) / barCount);

          for (let i = 0; i < barCount; i++) {
            const fStart = normXToFreq(i / barCount);
            const fEnd = normXToFreq((i + 1) / barCount);
            const nyquist = 22050;
            const b0 = Math.max(0, Math.min(freqBins.length - 1, Math.floor((fStart / nyquist) * freqBins.length)));
            const b1 = Math.max(b0, Math.min(freqBins.length - 1, Math.ceil((fEnd / nyquist) * freqBins.length)));
            let sum = 0;
            for (let b = b0; b <= b1; b++) sum += freqBins[b];
            const val = sum / ((b1 - b0 + 1) * 255);
            const barH = Math.max(1, val * (h - 6));
            const x = i * (barW + barGap);
            const grad = ctx.createLinearGradient(0, h, 0, h - barH);
            grad.addColorStop(0, 'rgba(6, 182, 212, 0.25)');
            grad.addColorStop(0.65, 'rgba(34, 211, 238, 0.52)');
            grad.addColorStop(1, val > 0.78 ? 'rgba(245, 158, 11, 0.85)' : 'rgba(103, 232, 249, 0.75)');
            ctx.fillStyle = grad;
            ctx.fillRect(x, h - barH, barW, barH);
          }

          // EQ Frequency Response Curve (Web Audio Biquad response with pre-init analytical fallback)
          let curveDb = audioEngine.getEqFrequencyResponse(sampleFreqs);
          const hasAnyBand = st.eqBands.some((g) => Math.abs(g) > 0.05);
          if (st.eqEnabled && hasAnyBand) {
            let maxResp = 0;
            for (let i = 0; i < curveDb.length; i++) {
              const a = Math.abs(curveDb[i]);
              if (a > maxResp) maxResp = a;
            }
            if (maxResp < 0.01) {
              curveDb = estimateEqCurveDb(sampleFreqs, st.eqBands);
            }
          }

          ctx.save();
          ctx.beginPath();
          for (let i = 0; i < sampleFreqs.length; i++) {
            const x = (i / (sampleFreqs.length - 1)) * w;
            const db = st.eqEnabled ? Math.max(-14, Math.min(14, curveDb[i])) : 0;
            const y = h / 2 - (db / 14) * (h / 2 - 4);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = st.eqEnabled ? '#22d3ee' : '#64748b';
          ctx.lineWidth = st.eqEnabled ? 2 : 1.25;
          if (!st.eqEnabled) ctx.setLineDash([4, 4]);
          ctx.stroke();

          // Subtle area fill relative to 0 dB center line
          if (st.eqEnabled) {
            ctx.lineTo(w, h / 2);
            ctx.lineTo(0, h / 2);
            ctx.closePath();
            ctx.fillStyle = 'rgba(6, 182, 212, 0.14)';
            ctx.fill();
          }
          ctx.restore();

          // Band anchor dots
          for (let b = 0; b < EQ_BAND_SPECS.length; b++) {
            const spec = EQ_BAND_SPECS[b];
            const x = freqToNormX(spec.freq) * w;
            const db = st.eqEnabled ? st.eqBands[b] : 0;
            const y = h / 2 - (db / 14) * (h / 2 - 4);
            ctx.fillStyle = !st.eqEnabled ? '#64748b' : db >= 0 ? '#22d3ee' : '#fbbf24';
            ctx.beginPath();
            ctx.arc(x, y, 2.5, 0, Math.PI * 2);
            ctx.fill();
          }

          // Update VU meter at ~20fps to keep React updates ultra-light
          frameCounter++;
          peakHoldRef.current = Math.max(peak, peakHoldRef.current * 0.965);
          if (frameCounter % 3 === 0) {
            setVuLevel(peak);
            setVuPeak(peakHoldRef.current);
          }
        }
      }
      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [open, sampleFreqs]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const handleStartDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, select, input')) return;
    const rect = panelRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragOffsetRef.current = { dx: e.clientX - rect.left, dy: e.clientY - rect.top };

    const onMove = (ev: PointerEvent) => {
      if (!dragOffsetRef.current || !panelRef.current) return;
      const bw = panelRef.current.offsetWidth || 760;
      const bh = panelRef.current.offsetHeight || 340;
      const nx = Math.max(6, Math.min(window.innerWidth - bw - 6, ev.clientX - dragOffsetRef.current.dx));
      const ny = Math.max(24, Math.min(window.innerHeight - Math.min(bh, 120) - 6, ev.clientY - dragOffsetRef.current.dy));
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

  const setBandGain = (bandIdx: number, db: number) => {
    const nextBands = [...dspState.eqBands] as DspProcessorState['eqBands'];
    nextBands[bandIdx] = db;
    onChangeDsp({
      ...dspState,
      eqEnabled: true,
      eqPresetId: 'custom',
      eqBands: nextBands,
    });
  };

  const applyEqPreset = (presetId: string) => {
    const found = EQ_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    onChangeDsp({
      ...dspState,
      eqEnabled: true,
      eqPresetId: found.id,
      eqBands: [...found.gains] as DspProcessorState['eqBands'],
    });
  };

  const applyDspScene = (sceneId: string) => {
    const found = DSP_SCENE_PRESETS.find((s) => s.id === sceneId);
    if (!found) return;
    onChangeDsp({
      ...dspState,
      ...found.patch,
      reverb: found.patch.reverb ? { ...found.patch.reverb } : dspState.reverb,
      delay: found.patch.delay ? { ...found.patch.delay } : dspState.delay,
      chorus: found.patch.chorus ? { ...found.patch.chorus } : dspState.chorus,
      drive: found.patch.drive ? { ...found.patch.drive } : dspState.drive,
      compressor: found.patch.compressor ? { ...found.patch.compressor } : dspState.compressor,
    });
  };

  const handleSyncDelayToBpm = () => {
    // Dotted-8th echo synced to arranger tempo (clamped 80..650 ms)
    const dottedEighthMs = Math.round((60000 / Math.max(50, tempo)) * 0.75);
    const clamped = Math.max(80, Math.min(650, dottedEighthMs));
    onChangeDsp({
      ...dspState,
      dspEnabled: true,
      delay: { ...dspState.delay, enabled: true, timeMs: clamped },
    });
  };

  const handleResetAll = () => {
    onChangeDsp({
      ...DEFAULT_DSP_STATE,
      eqBands: [...DEFAULT_DSP_STATE.eqBands] as DspProcessorState['eqBands'],
      reverb: { ...DEFAULT_DSP_STATE.reverb },
      delay: { ...DEFAULT_DSP_STATE.delay },
      chorus: { ...DEFAULT_DSP_STATE.chorus },
      drive: { ...DEFAULT_DSP_STATE.drive },
      compressor: { ...DEFAULT_DSP_STATE.compressor },
    });
  };

  const setDspTarget = (target: DspTargetBus) => {
    onChangeDsp({ ...dspState, dspTarget: target });
  };

  const setReverbMode = (mode: ReverbRoomMode) => {
    const defaultDecays: Record<ReverbRoomMode, number> = {
      room: 0.7,
      stage: 1.2,
      hall: 1.6,
      cathedral: 2.7,
    };
    onChangeDsp({
      ...dspState,
      dspEnabled: true,
      reverb: { ...dspState.reverb, enabled: true, mode, decay: defaultDecays[mode] },
    });
  };

  const vuPct = Math.round(Math.min(100, vuLevel * 100));
  const vuPeakPct = Math.round(Math.min(100, vuPeak * 100));

  return (
    <div
      ref={panelRef}
      style={
        pos
          ? { left: `${pos.x}px`, top: `${pos.y}px` }
          : { left: '50%', top: '28px', transform: 'translateX(-50%)' }
      }
      className="fixed z-[940] w-[min(96vw,840px)] max-h-[calc(100dvh-165px)] bg-[#0b0f18] border border-[#334155] rounded-[8px] shadow-[0_18px_46px_rgba(0,0,0,0.88)] flex flex-col overflow-hidden"
    >
      {/* Draggable Rack Header */}
      <div
        onPointerDown={handleStartDrag}
        className="flex items-center justify-between gap-3 px-[12px] py-[7px] bg-[#111827] border-b border-[#1e293b] cursor-grab active:cursor-grabbing shrink-0 select-none"
      >
        <div className="flex items-center gap-3 min-w-0">
          <h2 className="text-[12px] font-bold tracking-[0.2px] text-[#f1f5f9] whitespace-nowrap">
            Master Graphic EQ &amp; DSP Processor
          </h2>
          <span className="hidden sm:inline text-[10px] text-[#94a3b8] whitespace-nowrap">
            7-Band Equalizer · Reverb · Echo · Chorus · Dynamics
          </span>
        </div>

        <div className="flex items-center gap-[6px] shrink-0">
          <button
            type="button"
            onClick={handleResetAll}
            className="bg-[#1e293b] hover:bg-[#334155] border border-[#334155] text-[#cbd5e1] hover:text-white text-[10px] font-semibold px-[8px] py-[3px] rounded-[4px] cursor-pointer whitespace-nowrap transition-colors"
          >
            Reset All
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Panel EQ dan DSP"
            className="bg-[#1e293b] hover:bg-[#991b1b] border border-[#334155] text-[#e2e8f0] hover:text-white text-[10px] font-bold px-[8px] py-[3px] rounded-[4px] cursor-pointer whitespace-nowrap transition-colors"
          >
            Tutup ✕
          </button>
        </div>
      </div>

      {/* Main 2-Zone Console Body */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.06fr_1fr] divide-y lg:divide-y-0 lg:divide-x divide-[#1e293b] overflow-y-auto">
        {/* LEFT ZONE: 7-Band Master Graphic Equalizer + Live Spectrum */}
        <section className="p-[12px] flex flex-col gap-[10px] bg-[#0a0e16]">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-[#e2e8f0] whitespace-nowrap">
                Master 7-Band EQ
              </span>
              <select
                aria-label="Preset Graphic EQ"
                value={dspState.eqPresetId}
                onChange={(e) => applyEqPreset(e.target.value)}
                className="bg-[#111827] border border-[#334155] rounded-[4px] text-[10px] font-semibold text-[#e2e8f0] px-[6px] py-[2px] outline-none cursor-pointer"
              >
                {EQ_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
                {dspState.eqPresetId === 'custom' && <option value="custom">Custom EQ</option>}
              </select>
            </div>

            <div className="flex items-center gap-[5px]">
              <button
                type="button"
                onClick={() => applyEqPreset('flat')}
                className="bg-[#111827] hover:bg-[#1e293b] border border-[#334155] text-[#cbd5e1] text-[9.5px] font-semibold px-[7px] py-[2px] rounded-[4px] cursor-pointer whitespace-nowrap"
              >
                Flat
              </button>
              <button
                type="button"
                onClick={() => onChangeDsp({ ...dspState, eqEnabled: !dspState.eqEnabled })}
                className={`text-[9.5px] font-bold px-[8px] py-[2px] rounded-[4px] border cursor-pointer whitespace-nowrap transition-colors ${
                  dspState.eqEnabled
                    ? 'bg-[#083344] border-[#06b6d4] text-[#67e8f9]'
                    : 'bg-[#111827] border-[#334155] text-[#94a3b8]'
                }`}
              >
                {dspState.eqEnabled ? 'EQ Active' : 'EQ Bypass'}
              </button>
            </div>
          </div>

          {/* Spectrum Analyzer + EQ Curve Canvas */}
          <div className="bg-[#070a10] border border-[#1e293b] rounded-[5px] p-[6px] flex flex-col gap-[5px]">
            <div className="relative w-full h-[84px]">
              <canvas
                ref={canvasRef}
                width={380}
                height={84}
                className="w-full h-full block rounded-[3px]"
              />
              <span className="pointer-events-none absolute top-[2px] left-[4px] font-mono text-[8px] text-[#64748b]">
                +12 dB
              </span>
              <span className="pointer-events-none absolute top-1/2 -translate-y-1/2 left-[4px] font-mono text-[8px] text-[#64748b]">
                0 dB
              </span>
              <span className="pointer-events-none absolute bottom-[2px] left-[4px] font-mono text-[8px] text-[#64748b]">
                -12 dB
              </span>
              <span className="pointer-events-none absolute top-[2px] right-[4px] font-mono text-[8px] text-[#64748b]">
                RTA · 60 Hz – 12 kHz
              </span>
            </div>

            {/* Real-Time Master Output Peak VU Strip */}
            <div className="flex items-center gap-[6px]">
              <span className="font-mono text-[8.5px] font-semibold text-[#94a3b8] shrink-0">OUT</span>
              <div className="relative flex-1 h-[6px] bg-[#111827] rounded-full overflow-hidden border border-[#1e293b]">
                <div
                  style={{ width: `${vuPct}%` }}
                  className="h-full bg-gradient-to-r from-[#10b981] via-[#22d3ee] via-75% to-[#f59e0b] transition-[width] duration-75"
                />
                {vuPeakPct > 2 && (
                  <div
                    style={{ left: `calc(${vuPeakPct}% - 2px)` }}
                    className={`absolute top-0 bottom-0 w-[2px] ${
                      vuPeakPct > 88 ? 'bg-[#ef4444]' : 'bg-[#e2e8f0]'
                    }`}
                  />
                )}
              </div>
              <span className="font-mono tabular-nums text-[8.5px] text-[#94a3b8] w-[30px] text-right shrink-0">
                {vuPct}%
              </span>
            </div>
          </div>

          {/* 7 Vertical Precision Faders */}
          <div className="bg-[#111827]/70 border border-[#1e293b] rounded-[5px] px-[8px] py-[8px]">
            <div className="grid grid-cols-7 gap-[4px]">
              {EQ_BAND_SPECS.map((spec, idx) => (
                <VerticalEqFader
                  key={spec.id}
                  label={spec.label}
                  value={dspState.eqBands[idx] ?? 0}
                  disabled={!dspState.eqEnabled}
                  onChange={(db) => setBandGain(idx, db)}
                />
              ))}
            </div>
            <div className="flex items-center justify-between mt-[6px] pt-[5px] border-t border-[#1e293b] text-[8.5px] text-[#64748b]">
              <span>Double-click fader to center (0.0 dB)</span>
              <span className="font-mono">Range: ±12.0 dB</span>
            </div>
          </div>
        </section>

        {/* RIGHT ZONE: Digital Sound Effects (DSP) Processor */}
        <section className="p-[12px] flex flex-col gap-[10px] bg-[#0b0f18]">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-[#e2e8f0] whitespace-nowrap">DSP Effects</span>
              <select
                aria-label="Pilih Scene DSP"
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) applyDspScene(e.target.value);
                  e.target.value = '';
                }}
                className="bg-[#111827] border border-[#334155] rounded-[4px] text-[10px] font-semibold text-[#e2e8f0] px-[6px] py-[2px] outline-none cursor-pointer"
              >
                <option value="" disabled>
                  Load Scene...
                </option>
                {DSP_SCENE_PRESETS.map((scene) => (
                  <option key={scene.id} value={scene.id}>
                    {scene.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-[5px]">
              {/* Bus Routing Segmented Control */}
              <div
                className="flex items-center bg-[#111827] border border-[#334155] rounded-[4px] p-[1px]"
                title="Pilih jalur efek DSP: hanya Melodi atau seluruh Master Mix"
              >
                <button
                  type="button"
                  onClick={() => setDspTarget('melody')}
                  className={`text-[9px] font-bold px-[6px] py-[1.5px] rounded-[3px] cursor-pointer whitespace-nowrap transition-colors ${
                    dspState.dspTarget === 'melody'
                      ? 'bg-[#1e293b] text-[#38bdf8]'
                      : 'text-[#64748b] hover:text-[#cbd5e1]'
                  }`}
                >
                  Melodi
                </button>
                <button
                  type="button"
                  onClick={() => setDspTarget('master')}
                  className={`text-[9px] font-bold px-[6px] py-[1.5px] rounded-[3px] cursor-pointer whitespace-nowrap transition-colors ${
                    dspState.dspTarget === 'master'
                      ? 'bg-[#1e293b] text-[#fbbf24]'
                      : 'text-[#64748b] hover:text-[#cbd5e1]'
                  }`}
                >
                  Master
                </button>
              </div>

              <button
                type="button"
                onClick={() => onChangeDsp({ ...dspState, dspEnabled: !dspState.dspEnabled })}
                className={`text-[9.5px] font-bold px-[8px] py-[2px] rounded-[4px] border cursor-pointer whitespace-nowrap transition-colors ${
                  dspState.dspEnabled
                    ? 'bg-[#451a03] border-[#f59e0b] text-[#fde68a]'
                    : 'bg-[#111827] border-[#334155] text-[#94a3b8]'
                }`}
              >
                {dspState.dspEnabled ? 'DSP On' : 'DSP Bypass'}
              </button>
            </div>
          </div>

          {/* 4 Hardware DSP Modules (2x2 Grid) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-[8px]">
            {/* Module 1: Reverb */}
            <div className="bg-[#111827]/80 border border-[#1e293b] rounded-[5px] p-[8px] flex flex-col gap-[7px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold text-[#e2e8f0]">Reverb</span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeDsp({
                      ...dspState,
                      reverb: { ...dspState.reverb, enabled: !dspState.reverb.enabled },
                    })
                  }
                  className={`text-[9px] font-bold px-[7px] py-[1.5px] rounded-[3px] border cursor-pointer whitespace-nowrap ${
                    dspState.dspEnabled && dspState.reverb.enabled
                      ? 'bg-[#083344] border-[#06b6d4] text-[#67e8f9]'
                      : 'bg-[#0b0f18] border-[#334155] text-[#64748b]'
                  }`}
                >
                  {dspState.reverb.enabled ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="grid grid-cols-4 gap-[2px] bg-[#0b0f18] p-[2px] rounded-[4px] border border-[#1e293b]">
                {(['room', 'stage', 'hall', 'cathedral'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setReverbMode(m)}
                    className={`text-[8.5px] font-semibold py-[2px] rounded-[3px] capitalize cursor-pointer whitespace-nowrap transition-colors ${
                      dspState.reverb.mode === m
                        ? 'bg-[#1e293b] text-[#22d3ee]'
                        : 'text-[#64748b] hover:text-[#cbd5e1]'
                    }`}
                  >
                    {m === 'cathedral' ? 'Cath' : m}
                  </button>
                ))}
              </div>

              <ParamSlider
                label="Mix"
                valueLabel={`${dspState.reverb.mix}%`}
                min={0}
                max={100}
                value={dspState.reverb.mix}
                disabled={!dspState.dspEnabled || !dspState.reverb.enabled}
                onChange={(mix) =>
                  onChangeDsp({ ...dspState, reverb: { ...dspState.reverb, mix } })
                }
              />
              <ParamSlider
                label="Decay"
                valueLabel={`${dspState.reverb.decay.toFixed(1)} s`}
                min={0.4}
                max={3.2}
                step={0.1}
                value={dspState.reverb.decay}
                disabled={!dspState.dspEnabled || !dspState.reverb.enabled}
                onChange={(decay) =>
                  onChangeDsp({ ...dspState, reverb: { ...dspState.reverb, decay } })
                }
              />
            </div>

            {/* Module 2: Echo / Delay */}
            <div className="bg-[#111827]/80 border border-[#1e293b] rounded-[5px] p-[8px] flex flex-col gap-[7px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold text-[#e2e8f0]">Echo / Delay</span>
                <div className="flex items-center gap-[4px]">
                  <button
                    type="button"
                    onClick={handleSyncDelayToBpm}
                    title={`Sinkronkan waktu Echo ke tempo saat ini (${tempo} BPM)`}
                    className="bg-[#0b0f18] hover:bg-[#1e293b] border border-[#334155] text-[#fbbf24] text-[8.5px] font-bold px-[5px] py-[1.5px] rounded-[3px] cursor-pointer whitespace-nowrap"
                  >
                    Sync BPM
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChangeDsp({
                        ...dspState,
                        delay: { ...dspState.delay, enabled: !dspState.delay.enabled },
                      })
                    }
                    className={`text-[9px] font-bold px-[7px] py-[1.5px] rounded-[3px] border cursor-pointer whitespace-nowrap ${
                      dspState.dspEnabled && dspState.delay.enabled
                        ? 'bg-[#083344] border-[#06b6d4] text-[#67e8f9]'
                        : 'bg-[#0b0f18] border-[#334155] text-[#64748b]'
                    }`}
                  >
                    {dspState.delay.enabled ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>

              <ParamSlider
                label="Time"
                valueLabel={`${dspState.delay.timeMs} ms`}
                min={80}
                max={650}
                step={5}
                value={dspState.delay.timeMs}
                disabled={!dspState.dspEnabled || !dspState.delay.enabled}
                onChange={(timeMs) =>
                  onChangeDsp({ ...dspState, delay: { ...dspState.delay, timeMs } })
                }
              />
              <ParamSlider
                label="Feedback"
                valueLabel={`${dspState.delay.feedback}%`}
                min={0}
                max={70}
                value={dspState.delay.feedback}
                disabled={!dspState.dspEnabled || !dspState.delay.enabled}
                onChange={(feedback) =>
                  onChangeDsp({ ...dspState, delay: { ...dspState.delay, feedback } })
                }
              />
              <ParamSlider
                label="Mix"
                valueLabel={`${dspState.delay.mix}%`}
                min={0}
                max={100}
                value={dspState.delay.mix}
                disabled={!dspState.dspEnabled || !dspState.delay.enabled}
                onChange={(mix) =>
                  onChangeDsp({ ...dspState, delay: { ...dspState.delay, mix } })
                }
              />
            </div>

            {/* Module 3: Chorus / Ensemble */}
            <div className="bg-[#111827]/80 border border-[#1e293b] rounded-[5px] p-[8px] flex flex-col gap-[7px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold text-[#e2e8f0]">Chorus / Ensemble</span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeDsp({
                      ...dspState,
                      chorus: { ...dspState.chorus, enabled: !dspState.chorus.enabled },
                    })
                  }
                  className={`text-[9px] font-bold px-[7px] py-[1.5px] rounded-[3px] border cursor-pointer whitespace-nowrap ${
                    dspState.dspEnabled && dspState.chorus.enabled
                      ? 'bg-[#083344] border-[#06b6d4] text-[#67e8f9]'
                      : 'bg-[#0b0f18] border-[#334155] text-[#64748b]'
                  }`}
                >
                  {dspState.chorus.enabled ? 'ON' : 'OFF'}
                </button>
              </div>

              <ParamSlider
                label="Rate"
                valueLabel={`${dspState.chorus.rateHz.toFixed(1)} Hz`}
                min={0.3}
                max={5.0}
                step={0.1}
                value={dspState.chorus.rateHz}
                disabled={!dspState.dspEnabled || !dspState.chorus.enabled}
                onChange={(rateHz) =>
                  onChangeDsp({ ...dspState, chorus: { ...dspState.chorus, rateHz } })
                }
              />
              <ParamSlider
                label="Depth"
                valueLabel={`${dspState.chorus.depth}%`}
                min={0}
                max={100}
                value={dspState.chorus.depth}
                disabled={!dspState.dspEnabled || !dspState.chorus.enabled}
                onChange={(depth) =>
                  onChangeDsp({ ...dspState, chorus: { ...dspState.chorus, depth } })
                }
              />
              <ParamSlider
                label="Mix"
                valueLabel={`${dspState.chorus.mix}%`}
                min={0}
                max={100}
                value={dspState.chorus.mix}
                disabled={!dspState.dspEnabled || !dspState.chorus.enabled}
                onChange={(mix) =>
                  onChangeDsp({ ...dspState, chorus: { ...dspState.chorus, mix } })
                }
              />
            </div>

            {/* Module 4: Tube Warmth & Master Dynamics Limiter */}
            <div className="bg-[#111827]/80 border border-[#1e293b] rounded-[5px] p-[8px] flex flex-col gap-[7px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold text-[#e2e8f0]">Warmth &amp; Compressor</span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeDsp({
                      ...dspState,
                      drive: { ...dspState.drive, enabled: !dspState.drive.enabled },
                    })
                  }
                  className={`text-[9px] font-bold px-[7px] py-[1.5px] rounded-[3px] border cursor-pointer whitespace-nowrap ${
                    dspState.dspEnabled && dspState.drive.enabled
                      ? 'bg-[#451a03] border-[#f59e0b] text-[#fde68a]'
                      : 'bg-[#0b0f18] border-[#334155] text-[#64748b]'
                  }`}
                >
                  {dspState.drive.enabled ? 'DRIVE ON' : 'DRIVE OFF'}
                </button>
              </div>

              <ParamSlider
                label="Warmth"
                valueLabel={`${dspState.drive.amount}%`}
                min={0}
                max={100}
                value={dspState.drive.amount}
                disabled={!dspState.dspEnabled || !dspState.drive.enabled}
                accent="amber"
                onChange={(amount) =>
                  onChangeDsp({ ...dspState, drive: { ...dspState.drive, amount } })
                }
              />
              <ParamSlider
                label="Comp Thr"
                valueLabel={`${dspState.compressor.threshold} dB`}
                min={-24}
                max={-4}
                value={dspState.compressor.threshold}
                accent="amber"
                onChange={(threshold) =>
                  onChangeDsp({ ...dspState, compressor: { ...dspState.compressor, threshold } })
                }
              />
              <ParamSlider
                label="Ratio"
                valueLabel={`${dspState.compressor.ratio.toFixed(1)}:1`}
                min={2}
                max={10}
                step={0.5}
                value={dspState.compressor.ratio}
                accent="amber"
                onChange={(ratio) =>
                  onChangeDsp({ ...dspState, compressor: { ...dspState.compressor, ratio } })
                }
              />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
