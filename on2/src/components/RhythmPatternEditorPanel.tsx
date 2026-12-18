import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { audioEngine } from '../audio/AudioEngine';
import { CustomStepDrum, CustomStylePattern, UploadedStyleDefinition } from '../audio/midiParser';
import {
  cloneCustomPattern,
  createCustomStyleFromPreset,
  DRUM_TRACK_SPECS,
  DrumKitGroup,
  ensureFourVariations,
  RHYTHM_PRESETS,
  RhythmPreset,
} from '../audio/rhythmPresets';

interface RhythmPatternEditorPanelProps {
  open: boolean;
  customStyles: UploadedStyleDefinition[];
  activeCustomStyleId: string | null;
  isPlaying: boolean;
  activeMainVar: number;
  onSelectCustomStyle: (id: string) => void;
  onCreateCustomStyle: (def: UploadedStyleDefinition) => void;
  onUpdateCustomStyle: (def: UploadedStyleDefinition) => void;
  onDeleteCustomStyle: (id: string) => void;
  onSelectVariation: (varIdx: number) => void;
  onTogglePlayCustomStyle: (id: string) => void;
  onClose: () => void;
}

type KitFilter = 'core' | DrumKitGroup | 'all';

const VAR_LABELS = ['Main A', 'Main B', 'Main C', 'Main D'] as const;
const BASS_LABELS = ['·', 'R', '5', '8'] as const;
const CHORD_LABELS = ['·', 'S', 'A', 'C'] as const;

export const RhythmPatternEditorPanel: React.FC<RhythmPatternEditorPanelProps> = ({
  open,
  customStyles,
  activeCustomStyleId,
  isPlaying,
  activeMainVar,
  onSelectCustomStyle,
  onCreateCustomStyle,
  onUpdateCustomStyle,
  onDeleteCustomStyle,
  onSelectVariation,
  onTogglePlayCustomStyle,
  onClose,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const dragOffsetRef = useRef<{ dx: number; dy: number } | null>(null);

  const [kitFilter, setKitFilter] = useState<KitFilter>('core');
  const [presetScope, setPresetScope] = useState<'all' | 'var'>('all');
  const [editingVar, setEditingVar] = useState(0);
  const [playheadStep, setPlayheadStep] = useState(-1);
  const [flashedTrack, setFlashedTrack] = useState<CustomStepDrum | null>(null);

  // Drag-painting state for smooth step drawing
  const paintStateRef = useRef<{ hit: CustomStepDrum; targetOn: boolean } | null>(null);

  // Sync editing variation with live arranger Main A-D selection
  useEffect(() => {
    if (activeMainVar >= 0 && activeMainVar <= 3) {
      setEditingVar(activeMainVar);
    }
  }, [activeMainVar]);

  // Live 16-step playhead highlight via rAF (only runs while panel is open & playing)
  useEffect(() => {
    if (!open || !isPlaying) {
      setPlayheadStep(-1);
      return;
    }
    let rafId = 0;
    let last = -1;
    const tick = () => {
      const s = audioEngine.getCurrentStep16();
      if (s !== last) {
        last = s;
        setPlayheadStep(s);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [open, isPlaying]);

  // Stop drag painting on pointer release anywhere
  useEffect(() => {
    const clearPaint = () => {
      paintStateRef.current = null;
    };
    window.addEventListener('pointerup', clearPaint);
    window.addEventListener('pointercancel', clearPaint);
    return () => {
      window.removeEventListener('pointerup', clearPaint);
      window.removeEventListener('pointercancel', clearPaint);
    };
  }, []);

  const currentStyleRaw = useMemo(() => {
    if (customStyles.length === 0) return null;
    return customStyles.find((s) => s.id === activeCustomStyleId) || customStyles[0];
  }, [activeCustomStyleId, customStyles]);

  const currentStyle = useMemo(
    () => (currentStyleRaw ? ensureFourVariations(currentStyleRaw) : null),
    [currentStyleRaw],
  );

  const activePattern: CustomStylePattern | null = currentStyle
    ? currentStyle.variations?.[editingVar] || currentStyle.pattern
    : null;

  // Determine which drum rows to display based on Kit Filter
  const visibleTracks = useMemo(() => {
    if (kitFilter === 'all') return DRUM_TRACK_SPECS;
    if (kitFilter === 'kendang' || kitFilter === 'jaipong' || kitFilter === 'drums') {
      return DRUM_TRACK_SPECS.filter((t) => t.group === kitFilter);
    }
    // 'core': show any track used in the current variation PLUS core Kendang + Studio Kick/Snare/HH
    const usedHits = new Set<CustomStepDrum>();
    if (activePattern) {
      activePattern.drums.forEach((step) => step.forEach((h) => usedHits.add(h)));
    }
    const coreDefaults = new Set<CustomStepDrum>([
      'dut',
      'dang',
      'tak',
      'thung',
      'kick',
      'snare',
      'hihat',
    ]);
    return DRUM_TRACK_SPECS.filter((t) => usedHits.has(t.id) || coreDefaults.has(t.id));
  }, [activePattern, kitFilter]);

  const commitPattern = useCallback(
    (mutator: (pat: CustomStylePattern) => CustomStylePattern) => {
      if (!currentStyle) return;
      const vars = (currentStyle.variations || [
        currentStyle.pattern,
        currentStyle.pattern,
        currentStyle.pattern,
        currentStyle.pattern,
      ]).map((v, idx) => (idx === editingVar ? mutator(cloneCustomPattern(v)) : cloneCustomPattern(v)));
      const updated: UploadedStyleDefinition = {
        ...currentStyle,
        pattern: vars[0],
        variations: vars,
      };
      onUpdateCustomStyle(updated);
    },
    [currentStyle, editingVar, onUpdateCustomStyle],
  );

  const setDrumStep = useCallback(
    (hit: CustomStepDrum, stepIdx: number, turnOn: boolean) => {
      commitPattern((pat) => {
        const cur = pat.drums[stepIdx] || [];
        const has = cur.includes(hit);
        if (turnOn && !has) {
          pat.drums[stepIdx] = [...cur, hit];
        } else if (!turnOn && has) {
          pat.drums[stepIdx] = cur.filter((h) => h !== hit);
        }
        return pat;
      });
    },
    [commitPattern],
  );

  const handleAuditionTrack = (hit: CustomStepDrum) => {
    audioEngine.previewDrumHit(hit, 0.92);
    setFlashedTrack(hit);
    window.setTimeout(() => {
      setFlashedTrack((prev) => (prev === hit ? null : prev));
    }, 110);
  };

  const handleStepPointerDown = (hit: CustomStepDrum, stepIdx: number, isLit: boolean) => {
    const targetOn = !isLit;
    paintStateRef.current = { hit, targetOn };
    setDrumStep(hit, stepIdx, targetOn);
    if (targetOn) {
      audioEngine.previewDrumHit(hit, 0.8);
    }
  };

  const handleStepPointerEnter = (hit: CustomStepDrum, stepIdx: number) => {
    const paint = paintStateRef.current;
    if (!paint || paint.hit !== hit) return;
    setDrumStep(hit, stepIdx, paint.targetOn);
  };

  const handleClearRow = (hit: CustomStepDrum) => {
    commitPattern((pat) => {
      pat.drums = pat.drums.map((step) => step.filter((h) => h !== hit));
      return pat;
    });
  };

  const handleClearAllDrums = () => {
    commitPattern((pat) => {
      pat.drums = Array.from({ length: 16 }, () => []);
      return pat;
    });
  };

  const handleCycleBassStep = (stepIdx: number) => {
    commitPattern((pat) => {
      pat.bassSteps[stepIdx] = ((pat.bassSteps[stepIdx] || 0) + 1) % 4;
      return pat;
    });
  };

  const handleCycleChordStep = (stepIdx: number) => {
    commitPattern((pat) => {
      pat.chordSteps[stepIdx] = ((pat.chordSteps[stepIdx] || 0) + 1) % 4;
      return pat;
    });
  };

  const handleCopyActiveToAll = () => {
    if (!currentStyle || !activePattern) return;
    const cloned = [0, 1, 2, 3].map(() => cloneCustomPattern(activePattern));
    onUpdateCustomStyle({
      ...currentStyle,
      pattern: cloned[0],
      variations: cloned,
    });
  };

  const handleToggleAngklung = () => {
    if (!currentStyle || !activePattern) return;
    const nextVal = !activePattern.useAngklung;
    const vars = (currentStyle.variations || []).map((v) => ({
      ...cloneCustomPattern(v),
      useAngklung: nextVal,
    }));
    onUpdateCustomStyle({
      ...currentStyle,
      pattern: vars[0] || { ...cloneCustomPattern(activePattern), useAngklung: nextVal },
      variations: vars.length === 4 ? vars : undefined,
    });
  };

  const handleApplyPreset = (preset: RhythmPreset) => {
    if (!currentStyle) {
      const created = createCustomStyleFromPreset(preset);
      onCreateCustomStyle(created);
      setKitFilter(preset.defaultFilter);
      return;
    }
    if (presetScope === 'all') {
      const vars = preset.variations.map((v) => cloneCustomPattern(v));
      onUpdateCustomStyle({
        ...currentStyle,
        cat: preset.cat,
        tempo: preset.tempo,
        pattern: vars[0],
        variations: vars,
      });
    } else {
      const presetPat = cloneCustomPattern(preset.variations[editingVar] || preset.variations[0]);
      commitPattern(() => presetPat);
    }
    setKitFilter(preset.defaultFilter);
  };

  const handleCreateNewStyle = () => {
    const basePreset = RHYTHM_PRESETS[0];
    const nextNum = customStyles.length + 1;
    const created = createCustomStyleFromPreset(basePreset, `Custom Style ${nextNum}`);
    onCreateCustomStyle(created);
  };

  const handleExportJson = () => {
    if (!currentStyle) return;
    const json = JSON.stringify(currentStyle, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = currentStyle.name.replace(/[^a-zA-Z0-9_-]+/g, '_').toLowerCase() || 'custom_style';
    a.download = `${safeName}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  const handleStartDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, select, input')) return;
    const rect = panelRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragOffsetRef.current = { dx: e.clientX - rect.left, dy: e.clientY - rect.top };

    const onMove = (ev: PointerEvent) => {
      if (!dragOffsetRef.current || !panelRef.current) return;
      const bw = panelRef.current.offsetWidth || 860;
      const bh = panelRef.current.offsetHeight || 420;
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

  return (
    <div
      ref={panelRef}
      style={
        pos
          ? { left: `${pos.x}px`, top: `${pos.y}px` }
          : { left: '50%', top: '26px', transform: 'translateX(-50%)' }
      }
      className="fixed z-[945] w-[min(97vw,890px)] max-h-[calc(100dvh-155px)] bg-[#0b0f18] border border-[#334155] rounded-[8px] shadow-[0_20px_50px_rgba(0,0,0,0.9)] flex flex-col overflow-hidden"
    >
      {/* Draggable Studio Sequencer Header */}
      <div
        onPointerDown={handleStartDrag}
        className="flex items-center justify-between gap-2 px-[12px] py-[7px] bg-[#111827] border-b border-[#1e293b] cursor-grab active:cursor-grabbing shrink-0 select-none flex-wrap"
      >
        <div className="flex items-center gap-[8px] min-w-0 flex-wrap">
          <h2 className="text-[12px] font-bold tracking-[0.2px] text-[#f1f5f9] whitespace-nowrap">
            Rhythm Pattern Editor
          </h2>

          {/* Custom Style Picker */}
          {customStyles.length > 0 && currentStyle && (
            <select
              aria-label="Pilih Custom Style"
              value={currentStyle.id}
              onChange={(e) => onSelectCustomStyle(e.target.value)}
              className="bg-[#0b0f18] border border-[#334155] rounded-[4px] text-[10px] font-semibold text-[#fde047] px-[6px] py-[2px] max-w-[175px] outline-none cursor-pointer"
            >
              {customStyles.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name} ({st.tempo} BPM)
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={handleCreateNewStyle}
            className="bg-[#064e3b] hover:bg-[#047857] border border-[#34d399] text-[#ecfdf5] text-[9.5px] font-bold px-[7px] py-[2px] rounded-[4px] cursor-pointer whitespace-nowrap"
          >
            + New Style
          </button>

          {currentStyle && (
            <>
              <input
                type="text"
                aria-label="Nama Custom Style"
                value={currentStyle.name}
                onChange={(e) =>
                  onUpdateCustomStyle({
                    ...currentStyle,
                    name: e.target.value,
                  })
                }
                placeholder="Nama Style..."
                className="allow-select bg-[#070a10] border border-[#334155] focus:border-[#06b6d4] rounded-[4px] text-[10px] font-semibold text-[#e2e8f0] px-[6px] py-[2px] w-[135px] outline-none"
              />
              <div className="flex items-center gap-[3px] bg-[#070a10] border border-[#334155] rounded-[4px] px-[5px] py-[1.5px]">
                <span className="text-[8.5px] font-bold text-[#94a3b8]">BPM</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateCustomStyle({
                      ...currentStyle,
                      tempo: Math.max(50, currentStyle.tempo - 2),
                    })
                  }
                  className="bg-[#1e293b] hover:bg-[#334155] text-white w-[14px] h-[14px] rounded-[2px] text-[10px] font-black cursor-pointer flex items-center justify-center leading-none"
                >
                  −
                </button>
                <span className="font-mono tabular-nums text-[10px] font-bold text-[#38bdf8] min-w-[24px] text-center">
                  {currentStyle.tempo}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateCustomStyle({
                      ...currentStyle,
                      tempo: Math.min(240, currentStyle.tempo + 2),
                    })
                  }
                  className="bg-[#1e293b] hover:bg-[#334155] text-white w-[14px] h-[14px] rounded-[2px] text-[10px] font-black cursor-pointer flex items-center justify-center leading-none"
                >
                  +
                </button>
              </div>
            </>
          )}
        </div>

        <div className="flex items-center gap-[5px] shrink-0">
          {currentStyle && (
            <>
              <button
                type="button"
                onClick={() => onTogglePlayCustomStyle(currentStyle.id)}
                className={`text-[10px] font-bold px-[9px] py-[3px] rounded-[4px] border cursor-pointer whitespace-nowrap transition-colors ${
                  isPlaying
                    ? 'bg-[#dc2626] border-[#fca5a5] text-white'
                    : 'bg-[#059669] hover:bg-[#10b981] border-[#6ee7b7] text-white'
                }`}
              >
                {isPlaying ? '⏹ Stop' : '▶ Audition'}
              </button>
              <button
                type="button"
                onClick={handleExportJson}
                title="Unduh custom style sebagai file .json agar bisa disimpan atau dibagikan"
                className="bg-[#1e293b] hover:bg-[#334155] border border-[#334155] text-[#cbd5e1] hover:text-white text-[9.5px] font-semibold px-[7px] py-[3px] rounded-[4px] cursor-pointer whitespace-nowrap"
              >
                Export .json
              </button>
              {customStyles.length > 1 && (
                <button
                  type="button"
                  onClick={() => onDeleteCustomStyle(currentStyle.id)}
                  title="Hapus custom style ini"
                  className="bg-[#1e293b] hover:bg-[#7f1d1d] border border-[#334155] text-[#fca5a5] text-[9.5px] font-semibold px-[6px] py-[3px] rounded-[4px] cursor-pointer whitespace-nowrap"
                >
                  Hapus
                </button>
              )}
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Rhythm Pattern Editor"
            className="bg-[#1e293b] hover:bg-[#991b1b] border border-[#334155] text-[#e2e8f0] hover:text-white text-[10px] font-bold px-[8px] py-[3px] rounded-[4px] cursor-pointer whitespace-nowrap"
          >
            Tutup ✕
          </button>
        </div>
      </div>

      {/* Main Scrollable Sequencer Body */}
      <div className="flex flex-col gap-[8px] p-[10px] overflow-y-auto bg-[#0a0e16]">
        {/* Row 1: Rhythm Preset Selector */}
        <div className="bg-[#111827]/80 border border-[#1e293b] rounded-[5px] p-[7px] flex flex-col gap-[6px]">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[10px] font-bold text-[#e2e8f0]">
              Rhythm Preset Selector
              <span className="font-normal text-[#94a3b8] ml-2">
                Click a preset to load drum &amp; percussion groove
              </span>
            </span>

            <div className="flex items-center bg-[#0b0f18] border border-[#334155] rounded-[4px] p-[1px]">
              <button
                type="button"
                onClick={() => setPresetScope('all')}
                className={`text-[8.5px] font-bold px-[6px] py-[1.5px] rounded-[3px] cursor-pointer whitespace-nowrap ${
                  presetScope === 'all' ? 'bg-[#1e293b] text-[#22d3ee]' : 'text-[#64748b] hover:text-[#cbd5e1]'
                }`}
              >
                Load All A–D
              </button>
              <button
                type="button"
                onClick={() => setPresetScope('var')}
                className={`text-[8.5px] font-bold px-[6px] py-[1.5px] rounded-[3px] cursor-pointer whitespace-nowrap ${
                  presetScope === 'var' ? 'bg-[#1e293b] text-[#fbbf24]' : 'text-[#64748b] hover:text-[#cbd5e1]'
                }`}
              >
                Active Var Only
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-[4px]">
            {RHYTHM_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleApplyPreset(preset)}
                className="bg-[#0b0f18] hover:bg-[#1e293b] border border-[#2d3748] hover:border-[#06b6d4] rounded-[4px] px-[6px] py-[4px] text-left cursor-pointer transition-colors flex flex-col gap-[1px]"
              >
                <span className="text-[9.5px] font-bold text-[#f1f5f9] truncate">{preset.name}</span>
                <span className="font-mono text-[8px] text-[#94a3b8] truncate">
                  {preset.cat} · {preset.tempo}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Row 2: Variation Tabs + Kit Filter + Pattern Actions */}
        {currentStyle && activePattern && (
          <>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              {/* Main A - D Variation Selector */}
              <div className="flex items-center gap-[3px] bg-[#111827] border border-[#1e293b] rounded-[5px] p-[2px]">
                {VAR_LABELS.map((lbl, idx) => (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => {
                      setEditingVar(idx);
                      onSelectVariation(idx);
                    }}
                    className={`text-[9.5px] font-bold px-[9px] py-[2.5px] rounded-[3px] cursor-pointer whitespace-nowrap transition-colors ${
                      editingVar === idx
                        ? 'bg-[#0891b2] text-white'
                        : 'text-[#94a3b8] hover:text-white hover:bg-[#1e293b]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {/* Drum Kit Filter Tabs */}
              <div className="flex items-center gap-[2px] bg-[#111827] border border-[#1e293b] rounded-[5px] p-[2px]">
                {(
                  [
                    { id: 'core', label: 'Core + Active' },
                    { id: 'kendang', label: 'Kendang' },
                    { id: 'jaipong', label: 'Jaipong' },
                    { id: 'drums', label: 'Drum Kit' },
                    { id: 'all', label: 'All (15)' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setKitFilter(tab.id)}
                    className={`text-[9px] font-bold px-[7px] py-[2px] rounded-[3px] cursor-pointer whitespace-nowrap transition-colors ${
                      kitFilter === tab.id
                        ? 'bg-[#1e293b] text-[#fde047]'
                        : 'text-[#94a3b8] hover:text-[#e2e8f0]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Pattern Tools */}
              <div className="flex items-center gap-[4px]">
                <button
                  type="button"
                  onClick={handleToggleAngklung}
                  title="Gunakan suara Bass & Kocokan Bambu Angklung Sunda untuk iringan style ini"
                  className={`text-[9px] font-bold px-[7px] py-[2.5px] rounded-[4px] border cursor-pointer whitespace-nowrap ${
                    activePattern.useAngklung
                      ? 'bg-[#064e3b] border-[#34d399] text-[#a7f3d0]'
                      : 'bg-[#111827] border-[#334155] text-[#94a3b8] hover:text-white'
                  }`}
                >
                  Angklung: {activePattern.useAngklung ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={handleCopyActiveToAll}
                  title="Salin pola variasi ini ke semua variasi Main A–D"
                  className="bg-[#111827] hover:bg-[#1e293b] border border-[#334155] text-[#cbd5e1] text-[9px] font-semibold px-[7px] py-[2.5px] rounded-[4px] cursor-pointer whitespace-nowrap"
                >
                  Copy → All
                </button>
                <button
                  type="button"
                  onClick={handleClearAllDrums}
                  title="Kosongkan semua ketukan drum/perkusi pada variasi ini"
                  className="bg-[#111827] hover:bg-[#7f1d1d] border border-[#334155] text-[#fca5a5] text-[9px] font-semibold px-[7px] py-[2.5px] rounded-[4px] cursor-pointer whitespace-nowrap"
                >
                  Clear Drums
                </button>
              </div>
            </div>

            {/* Row 3: 16-Step Percussion & Drum Matrix */}
            <div className="bg-[#070a10] border border-[#1e293b] rounded-[5px] p-[8px] overflow-x-auto">
              <div className="min-w-[640px] flex flex-col gap-[3px]">
                {/* Step Numbers & Beat Header */}
                <div className="grid grid-cols-[142px_repeat(16,minmax(0,1fr))] gap-[3px] items-center pb-[3px] border-b border-[#1e293b]">
                  <span className="text-[8.5px] font-bold text-[#64748b] pl-[4px]">
                    TRACK (CLICK TO AUDITION)
                  </span>
                  {Array.from({ length: 16 }, (_, stepIdx) => {
                    const isBeatStart = stepIdx % 4 === 0;
                    const isCurrent = playheadStep === stepIdx;
                    return (
                      <div
                        key={stepIdx}
                        className={`text-center font-mono tabular-nums text-[8.5px] font-bold py-[1.5px] rounded-[2px] transition-colors ${
                          isCurrent
                            ? 'bg-[#ef4444] text-white'
                            : isBeatStart
                              ? 'bg-[#1e293b] text-[#fde047]'
                              : 'text-[#64748b]'
                        }`}
                      >
                        {isBeatStart ? `${stepIdx / 4 + 1}` : '·'}
                      </div>
                    );
                  })}
                </div>

                {/* Percussion / Drum Tracks */}
                {visibleTracks.map((track) => {
                  const hitCount = activePattern.drums.reduce(
                    (acc, step) => acc + (step.includes(track.id) ? 1 : 0),
                    0,
                  );
                  const isFlashed = flashedTrack === track.id;

                  const activeCellClass =
                    track.color === 'amber'
                      ? 'bg-[#f59e0b] border-[#fde68a] shadow-[0_0_6px_rgba(245,158,11,0.55)]'
                      : track.color === 'emerald'
                        ? 'bg-[#10b981] border-[#6ee7b7] shadow-[0_0_6px_rgba(16,185,129,0.55)]'
                        : 'bg-[#06b6d4] border-[#67e8f9] shadow-[0_0_6px_rgba(6,182,212,0.55)]';

                  const badgeTextClass =
                    track.color === 'amber'
                      ? 'text-[#fbbf24]'
                      : track.color === 'emerald'
                        ? 'text-[#34d399]'
                        : 'text-[#38bdf8]';

                  return (
                    <div
                      key={track.id}
                      className="grid grid-cols-[142px_repeat(16,minmax(0,1fr))] gap-[3px] items-center"
                    >
                      {/* Instrument Audition Label + Row Clear */}
                      <div className="flex items-center justify-between gap-[3px] pr-[3px]">
                        <button
                          type="button"
                          onPointerDown={(e) => {
                            e.preventDefault();
                            handleAuditionTrack(track.id);
                          }}
                          title={`Klik untuk dengar suara ${track.label}`}
                          className={`flex-1 flex items-center justify-between gap-1 text-left px-[6px] py-[3px] rounded-[3px] border cursor-pointer transition-colors min-w-0 ${
                            isFlashed
                              ? 'bg-[#1e293b] border-[#fde047]'
                              : 'bg-[#111827] hover:bg-[#1e293b] border-[#1e293b]'
                          }`}
                        >
                          <span className="text-[9.5px] font-semibold text-[#e2e8f0] truncate">
                            {track.label}
                          </span>
                          <span className={`font-mono text-[7.5px] font-bold shrink-0 ${badgeTextClass}`}>
                            {track.short}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={hitCount === 0}
                          onClick={() => handleClearRow(track.id)}
                          title={`Kosongkan baris ${track.label}`}
                          className="w-[16px] h-[20px] rounded-[3px] bg-[#111827] hover:bg-[#7f1d1d] disabled:opacity-25 border border-[#1e293b] text-[#94a3b8] hover:text-white text-[9px] font-bold cursor-pointer flex items-center justify-center shrink-0"
                        >
                          ×
                        </button>
                      </div>

                      {/* 16 Step Pads */}
                      {Array.from({ length: 16 }, (_, stepIdx) => {
                        const isLit = (activePattern.drums[stepIdx] || []).includes(track.id);
                        const beatGroupAlt = Math.floor(stepIdx / 4) % 2 === 1;
                        const isCurrent = playheadStep === stepIdx;

                        return (
                          <button
                            key={stepIdx}
                            type="button"
                            aria-label={`${track.label} step ${stepIdx + 1}`}
                            aria-pressed={isLit}
                            onPointerDown={(e) => {
                              e.preventDefault();
                              handleStepPointerDown(track.id, stepIdx, isLit);
                            }}
                            onPointerEnter={() => handleStepPointerEnter(track.id, stepIdx)}
                            className={`h-[21px] rounded-[3px] border cursor-pointer transition-[background-color,border-color,transform] duration-75 ${
                              isLit
                                ? `${activeCellClass} ${isCurrent ? 'brightness-125 scale-[1.04]' : ''}`
                                : isCurrent
                                  ? 'bg-[#1e293b] border-[#94a3b8]'
                                  : beatGroupAlt
                                    ? 'bg-[#0e1422] hover:bg-[#1e293b] border-[#1e293b]'
                                    : 'bg-[#131b2b] hover:bg-[#1e293b] border-[#263248]'
                            }`}
                          />
                        );
                      })}
                    </div>
                  );
                })}

                {/* Compact Accompaniment Groove Rows: Bass & Chord */}
                <div className="pt-[5px] mt-[3px] border-t border-[#1e293b] flex flex-col gap-[3px]">
                  <div className="grid grid-cols-[142px_repeat(16,minmax(0,1fr))] gap-[3px] items-center">
                    <div className="flex items-center justify-between px-[6px] py-[2px] rounded-[3px] bg-[#0f172a] border border-[#1e293b] mr-[19px]">
                      <span className="text-[9px] font-bold text-[#94a3b8]">Bass Groove</span>
                      <span className="font-mono text-[7.5px] text-[#38bdf8]">R/5/8</span>
                    </div>
                    {Array.from({ length: 16 }, (_, stepIdx) => {
                      const code = activePattern.bassSteps[stepIdx] || 0;
                      const isCurrent = playheadStep === stepIdx;
                      return (
                        <button
                          key={stepIdx}
                          type="button"
                          onClick={() => handleCycleBassStep(stepIdx)}
                          title="Klik untuk ubah Bass: Off → Root (R) → Fifth (5) → Octave (8)"
                          className={`h-[19px] rounded-[3px] border font-mono text-[8.5px] font-bold cursor-pointer transition-colors ${
                            code > 0
                              ? 'bg-[#0c4a6e] border-[#38bdf8] text-[#e0f2fe]'
                              : isCurrent
                                ? 'bg-[#1e293b] border-[#64748b] text-[#94a3b8]'
                                : 'bg-[#0d121d] hover:bg-[#1e293b] border-[#1e293b] text-[#475569]'
                          }`}
                        >
                          {BASS_LABELS[code] || '·'}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-[142px_repeat(16,minmax(0,1fr))] gap-[3px] items-center">
                    <div className="flex items-center justify-between px-[6px] py-[2px] rounded-[3px] bg-[#0f172a] border border-[#1e293b] mr-[19px]">
                      <span className="text-[9px] font-bold text-[#94a3b8]">Chord Rhythm</span>
                      <span className="font-mono text-[7.5px] text-[#c4b5fd]">S/A/C</span>
                    </div>
                    {Array.from({ length: 16 }, (_, stepIdx) => {
                      const code = activePattern.chordSteps[stepIdx] || 0;
                      const isCurrent = playheadStep === stepIdx;
                      return (
                        <button
                          key={stepIdx}
                          type="button"
                          onClick={() => handleCycleChordStep(stepIdx)}
                          title="Klik untuk ubah Chord: Off → Stab (S) → Arp/Angklung (A) → Cak (C)"
                          className={`h-[19px] rounded-[3px] border font-mono text-[8.5px] font-bold cursor-pointer transition-colors ${
                            code > 0
                              ? 'bg-[#3b0764] border-[#a855f7] text-[#f3e8ff]'
                              : isCurrent
                                ? 'bg-[#1e293b] border-[#64748b] text-[#94a3b8]'
                                : 'bg-[#0d121d] hover:bg-[#1e293b] border-[#1e293b] text-[#475569]'
                          }`}
                        >
                          {CHORD_LABELS[code] || '·'}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
