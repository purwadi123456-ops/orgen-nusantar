import React from 'react';
import { PendingSection, SectionType } from '../data/workstationData';
import { HwButton } from './HwButton';

interface StyleControlPanelProps {
  acmp: boolean;
  syncStart: boolean;
  syncStop: boolean;
  isPlaying: boolean;
  sectionType: SectionType;
  subVar: number;
  pendingSection: PendingSection | null;
  tempo: number;
  transpose: number;
  onToggleAcmp: () => void;
  onToggleSyncStart: () => void;
  onToggleSyncStop: () => void;
  onToggleStartStop: () => void;
  onTriggerIntro: (idx: number) => void;
  onChangeTempo: (delta: number) => void;
  onTapTempo: () => void;
  onChangeTranspose: (delta: number) => void;
}

export const StyleControlPanel: React.FC<StyleControlPanelProps> = ({
  acmp,
  syncStart,
  syncStop,
  isPlaying,
  sectionType,
  subVar,
  pendingSection,
  tempo,
  transpose,
  onToggleAcmp,
  onToggleSyncStart,
  onToggleSyncStop,
  onToggleStartStop,
  onTriggerIntro,
  onChangeTempo,
  onTapTempo,
  onChangeTranspose,
}) => {
  const syncLabel = isPlaying ? 'PLAYING' : syncStart ? 'SYNC READY' : 'STOPPED';

  return (
    <section className="bg-[rgba(15,19,26,0.75)] border border-[#2e3746] rounded-[6px] px-[5px] py-[4px] flex flex-col justify-between gap-[3px] min-w-0 overflow-hidden">
      <div className="flex items-center justify-between text-[8px] font-extrabold text-[#94a3b8] uppercase tracking-[0.3px] border-b border-[#262e3d] pb-[2px] gap-[4px]">
        <span className="truncate">STYLE CONTROL</span>
        <span className="text-[#38bdf8] truncate">{syncLabel}</span>
      </div>

      <div className="flex gap-[2.5px] items-center w-full">
        <HwButton label="ACMP" active={acmp} ledColor="amber" onClick={onToggleAcmp} />
        <HwButton
          label="SYNC ST"
          active={syncStart}
          ledColor="cyan"
          blink={syncStart && !isPlaying}
          onClick={onToggleSyncStart}
        />
        <HwButton label="SYNC SP" active={syncStop} ledColor="cyan" onClick={onToggleSyncStop} />
        <HwButton label="START/STOP" active={isPlaying} ledColor="red" onClick={onToggleStartStop} />
      </div>

      <div className="flex gap-[2.5px] items-center w-full">
        {[0, 1, 2].map((i) => {
          const isIntro = sectionType === 'INTRO' && subVar === i;
          const pendIntro = pendingSection?.type === 'INTRO' && pendingSection.subVar === i;
          const labels = ['INTRO I', 'INTRO II', 'INTRO III'];
          return (
            <HwButton
              key={i}
              label={labels[i]}
              active={isIntro || pendIntro}
              ledColor="amber"
              blink={pendIntro}
              onClick={() => onTriggerIntro(i)}
            />
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-[2.5px] mt-[1px]">
        <div className="flex items-center gap-[2px] bg-[#0f172a] border border-[#334155] rounded-[4px] px-[3px] py-[1px] text-[8px] font-extrabold min-w-0">
          <span>BPM</span>
          <button
            type="button"
            onClick={() => onChangeTempo(-4)}
            className="bg-[#334155] hover:bg-[#475569] text-white w-[13px] h-[13px] rounded-[2px] font-black cursor-pointer text-[9.5px] leading-none shrink-0 flex items-center justify-center"
          >
            -
          </button>
          <span className="text-[#fde047] min-w-[20px] text-center tabular-nums">{tempo}</span>
          <button
            type="button"
            onClick={() => onChangeTempo(4)}
            className="bg-[#334155] hover:bg-[#475569] text-white w-[13px] h-[13px] rounded-[2px] font-black cursor-pointer text-[9.5px] leading-none shrink-0 flex items-center justify-center"
          >
            +
          </button>
          <button
            type="button"
            onClick={onTapTempo}
            title="Ketuk berirama (Tap Tempo) untuk menyamakan kecepatan BPM"
            className="bg-[#1e3a5f] hover:bg-[#0284c7] active:scale-95 border border-[#38bdf8] text-[#e0f2fe] px-[3.5px] h-[13px] rounded-[2px] font-black cursor-pointer text-[7px] leading-none shrink-0 flex items-center justify-center"
          >
            TAP
          </button>
        </div>

        <div className="flex items-center gap-[2px] bg-[#0f172a] border border-[#334155] rounded-[4px] px-[3px] py-[1px] text-[8px] font-extrabold min-w-0">
          <span>TR</span>
          <button
            type="button"
            onClick={() => onChangeTranspose(-1)}
            className="bg-[#334155] hover:bg-[#475569] text-white w-[13px] h-[13px] rounded-[2px] font-black cursor-pointer text-[9.5px] leading-none shrink-0 flex items-center justify-center"
          >
            -
          </button>
          <span className="text-[#38bdf8] min-w-[14px] text-center tabular-nums">
            {transpose > 0 ? `+${transpose}` : transpose}
          </span>
          <button
            type="button"
            onClick={() => onChangeTranspose(1)}
            className="bg-[#334155] hover:bg-[#475569] text-white w-[13px] h-[13px] rounded-[2px] font-black cursor-pointer text-[9.5px] leading-none shrink-0 flex items-center justify-center"
          >
            +
          </button>
        </div>
      </div>
    </section>
  );
};
