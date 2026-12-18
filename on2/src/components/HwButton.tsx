import React from 'react';

export type LedColor = 'amber' | 'red' | 'green' | 'cyan';

interface HwButtonProps {
  label: string;
  active?: boolean;
  ledColor?: LedColor;
  blink?: boolean;
  onClick: () => void;
}

const ACTIVE_BTN_STYLES: Record<LedColor, string> = {
  amber: 'border-[#f59e0b] text-[#fef3c7]',
  red: 'border-[#ef4444] text-[#fee2e2]',
  green: 'border-[#10b981] text-[#d1fae5]',
  cyan: 'border-[#38bdf8] text-[#e0f2fe]',
};

const ACTIVE_LED_STYLES: Record<LedColor, string> = {
  amber: 'bg-[#fbbf24] shadow-[0_0_6px_#f59e0b]',
  red: 'bg-[#f87171] shadow-[0_0_6px_#ef4444]',
  green: 'bg-[#34d399] shadow-[0_0_6px_#10b981]',
  cyan: 'bg-[#38bdf8] shadow-[0_0_6px_#0284c7]',
};

export const HwButton: React.FC<HwButtonProps> = ({
  label,
  active = false,
  ledColor = 'amber',
  blink = false,
  onClick,
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative flex-1 min-w-0 h-[22px] max-[960px]:h-[19px] bg-gradient-to-b from-[#374151] to-[#1f2937] border border-b-2 border-b-[#0f172a] rounded-[3px] text-[7px] max-[960px]:text-[6.5px] font-extrabold cursor-pointer flex flex-col items-center justify-center px-[2px] py-[1px] leading-[1.05] whitespace-nowrap overflow-hidden text-ellipsis transition-transform duration-75 active:translate-y-[1px] ${
        active ? ACTIVE_BTN_STYLES[ledColor] : 'border-[#4b5563] text-[#e5e7eb]'
      }`}
    >
      <span
        className={`w-[10px] h-[2px] rounded-[2px] mb-[2px] shrink-0 transition-all duration-100 ${
          active ? ACTIVE_LED_STYLES[ledColor] : 'bg-[#111827]'
        } ${blink ? 'animate-led-blink' : ''}`}
      />
      <span className="truncate max-w-full">{label}</span>
    </button>
  );
};
