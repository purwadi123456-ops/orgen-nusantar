import React from 'react';
import { PendingSection, SectionType } from '../data/workstationData';
import { HwButton } from './HwButton';

interface MainFillEndPanelProps {
  sectionType: SectionType;
  mainVar: number;
  subVar: number;
  fillType: number;
  autoFill: boolean;
  pendingSection: PendingSection | null;
  onTriggerMain: (varIdx: number) => void;
  onTriggerFill: (fillNo: number) => void;
  onToggleAutoFill: () => void;
  onTriggerBreak: () => void;
  onTriggerEnding: (endIdx: number) => void;
}

const VAR_LETTERS = ['A', 'B', 'C', 'D'];
const ROMAN = ['I', 'II', 'III'];

export const MainFillEndPanel: React.FC<MainFillEndPanelProps> = ({
  sectionType,
  mainVar,
  subVar,
  fillType,
  autoFill,
  pendingSection,
  onTriggerMain,
  onTriggerFill,
  onToggleAutoFill,
  onTriggerBreak,
  onTriggerEnding,
}) => {
  let secText = `MAIN ${VAR_LETTERS[mainVar]}`;
  if (sectionType === 'INTRO') secText = `INTRO ${ROMAN[subVar]}`;
  else if (sectionType === 'ENDING') secText = `END ${ROMAN[subVar]}`;
  else if (sectionType === 'FILL') {
    secText = `FILL ${fillType} -> ${VAR_LETTERS[pendingSection?.mainVar ?? mainVar]}`;
  } else if (sectionType === 'BREAK') secText = 'BREAK';

  return (
    <section className="bg-[rgba(15,19,26,0.75)] border border-[#2e3746] rounded-[6px] px-[5px] py-[4px] flex flex-col justify-between gap-[3px] min-w-0 overflow-hidden">
      <div className="flex items-center justify-between text-[8px] font-extrabold text-[#94a3b8] uppercase tracking-[0.3px] border-b border-[#262e3d] pb-[2px] gap-[4px]">
        <span className="truncate">MAIN / FILL / END</span>
        <span className="text-[#fbbf24] truncate">{secText}</span>
      </div>

      <div className="flex gap-[2.5px] items-center w-full">
        {[0, 1, 2, 3].map((i) => {
          const isMain = mainVar === i && (sectionType === 'MAIN' || sectionType === 'FILL');
          const pendMain = pendingSection?.type === 'MAIN' && pendingSection.mainVar === i;
          return (
            <HwButton
              key={i}
              label={`MAIN ${VAR_LETTERS[i]}`}
              active={isMain || pendMain}
              ledColor="amber"
              blink={pendMain || (isMain && sectionType === 'FILL')}
              onClick={() => onTriggerMain(i)}
            />
          );
        })}
      </div>

      <div className="flex gap-[2.5px] items-center w-full">
        {[1, 2, 3, 4].map((f) => {
          const isFill = sectionType === 'FILL' && fillType === f;
          return (
            <HwButton
              key={f}
              label={`FILL ${f}`}
              active={isFill}
              ledColor="cyan"
              blink={isFill}
              onClick={() => onTriggerFill(f)}
            />
          );
        })}
      </div>

      <div className="flex gap-[2.5px] items-center w-full">
        <HwButton label="A.FILL" active={autoFill} ledColor="green" onClick={onToggleAutoFill} />
        <HwButton
          label="BREAK"
          active={sectionType === 'BREAK'}
          ledColor="amber"
          onClick={onTriggerBreak}
        />
        {[0, 1, 2].map((i) => {
          const isEnd = sectionType === 'ENDING' && subVar === i;
          const pendEnd = pendingSection?.type === 'ENDING' && pendingSection.subVar === i;
          return (
            <HwButton
              key={i}
              label={`END ${ROMAN[i]}`}
              active={isEnd || pendEnd}
              ledColor="red"
              blink={pendEnd}
              onClick={() => onTriggerEnding(i)}
            />
          );
        })}
      </div>
    </section>
  );
};
