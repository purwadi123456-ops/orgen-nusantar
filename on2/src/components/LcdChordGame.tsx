import React from 'react';
import {
  ChordDifficulty,
  ChordGameMode,
  ChordGameStats,
  ChordQuestion,
} from '../audio/chordTrainer';
import { ChordType } from '../data/workstationData';

export interface ChordGameFeedback {
  status: 'idle' | 'correct' | 'wrong';
  message: string;
  wrongOptionKey?: string;
}

interface LcdChordGameProps {
  mode: ChordGameMode;
  difficulty: ChordDifficulty;
  question: ChordQuestion;
  score: number;
  streak: number;
  stats: ChordGameStats;
  guideOn: boolean;
  detectedChordLabel: string;
  feedback: ChordGameFeedback;
  onChangeMode: (mode: ChordGameMode) => void;
  onCycleDifficulty: () => void;
  onToggleGuide: () => void;
  onReplayChord: (style: 'block' | 'arp') => void;
  onSkipQuestion: () => void;
  onSelectGuessOption: (root: number, type: ChordType) => void;
}

const DIFF_LABELS: Record<ChordDifficulty, string> = {
  EASY: 'EASY',
  MED: 'MED',
  PRO: 'PRO',
};

export const LcdChordGame: React.FC<LcdChordGameProps> = ({
  mode,
  difficulty,
  question,
  score,
  streak,
  stats,
  guideOn,
  detectedChordLabel,
  feedback,
  onChangeMode,
  onCycleDifficulty,
  onToggleGuide,
  onReplayChord,
  onSkipQuestion,
  onSelectGuessOption,
}) => {
  const bestScore = mode === 'PLAY' ? stats.bestPlayScore : stats.bestGuessScore;
  const isSolved = feedback.status === 'correct';

  return (
    <div className="flex flex-col h-full min-h-0 gap-[3px] select-none">
      {/* Row 1: Mode Switcher + Difficulty + Unboxed Tabular Score Readout */}
      <div className="flex items-center justify-between gap-[4px] h-[18px] shrink-0">
        <div className="flex items-center gap-[3px] shrink-0">
          <div className="flex items-center bg-[#091322] border border-[#1e3a5f] rounded-[3px] p-[1px]">
            <button
              type="button"
              onClick={() => onChangeMode('PLAY')}
              className={`px-[5px] h-[14px] text-[7.5px] font-extrabold rounded-[2px] cursor-pointer whitespace-nowrap leading-none transition-colors ${
                mode === 'PLAY'
                  ? 'bg-[#0284c7] text-white'
                  : 'text-[#94a3b8] hover:text-white'
              }`}
            >
              LATIH
            </button>
            <button
              type="button"
              onClick={() => onChangeMode('GUESS')}
              className={`px-[5px] h-[14px] text-[7.5px] font-extrabold rounded-[2px] cursor-pointer whitespace-nowrap leading-none transition-colors ${
                mode === 'GUESS'
                  ? 'bg-[#059669] text-white'
                  : 'text-[#94a3b8] hover:text-white'
              }`}
            >
              TEBAK
            </button>
          </div>

          <button
            type="button"
            onClick={onCycleDifficulty}
            title="Ubah tingkat kesulitan (EASY / MED / PRO)"
            className="h-[16px] px-[5px] rounded-[3px] border border-[#334155] bg-[#0f172a] hover:border-[#38bdf8] text-[#fde047] text-[7.5px] font-extrabold cursor-pointer whitespace-nowrap leading-none"
          >
            {DIFF_LABELS[difficulty]}
          </button>
        </div>

        {/* Clean unboxed tabular metrics (zero pill enclosures) */}
        <div className="flex items-center gap-[4px] text-[7.5px] font-bold text-[#94a3b8] tabular-nums whitespace-nowrap overflow-hidden text-ellipsis">
          <span>
            SKOR <strong className="text-[#e0f2fe]">{score}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            SERI <strong className={streak >= 3 ? 'text-[#4ade80]' : 'text-[#fde047]'}>x{streak}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            MAX <strong className="text-[#7dd3fc]">{bestScore}</strong>
          </span>
        </div>
      </div>

      {/* Mode A: Chord Practice ("LATIH" — Play Target Chord on Keyboard) */}
      {mode === 'PLAY' ? (
        <div className="flex-1 min-h-0 grid grid-cols-[1fr_76px] gap-[4px]">
          <div className="bg-[rgba(15,35,65,0.78)] border border-[rgba(56,189,248,0.32)] rounded-[4px] px-[6px] py-[3px] flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between gap-1 min-w-0">
              <span
                className={`text-[7.5px] font-extrabold truncate leading-tight ${
                  feedback.status === 'correct'
                    ? 'text-[#4ade80]'
                    : feedback.status === 'wrong'
                      ? 'text-[#fbbf24]'
                      : 'text-[#7dd3fc]'
                }`}
              >
                {feedback.status === 'idle' ? 'MAINKAN AKOR DI TUTS CHORD' : feedback.message}
              </span>
            </div>

            <div className="flex items-baseline justify-between gap-[6px] min-w-0">
              <span
                className={`text-[15px] max-[960px]:text-[13px] font-black tracking-tight truncate leading-none transition-colors ${
                  isSolved ? 'text-[#4ade80]' : 'text-[#fde047]'
                }`}
              >
                {question.label}
              </span>
              {guideOn && (
                <span className="text-[8.5px] font-extrabold text-[#a7f3d0] tabular-nums whitespace-nowrap shrink-0">
                  {question.noteNames.join(' · ')}
                </span>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 text-[7.5px] text-[#cbd5e1] border-t border-[rgba(56,189,248,0.2)] pt-[2px] min-w-0">
              <span className="truncate">
                Tuts Anda: <strong className="text-[#38bdf8]">{detectedChordLabel}</strong>
              </span>
              {!guideOn && (
                <span className="text-[#94a3b8] shrink-0 whitespace-nowrap">Tanpa panduan</span>
              )}
            </div>
          </div>

          <div className="flex flex-col justify-between gap-[3px] min-h-0">
            <button
              type="button"
              onClick={() => onReplayChord('arp')}
              className="flex-1 bg-[#0c4a6e] hover:bg-[#0284c7] border border-[#38bdf8]/70 text-[#e0f2fe] text-[8px] font-extrabold rounded-[3px] cursor-pointer whitespace-nowrap px-[4px] flex items-center justify-center"
            >
              ▶ Dengar
            </button>
            <button
              type="button"
              onClick={onToggleGuide}
              title="Tampilkan atau sembunyikan panduan tuts hijau pada piano"
              className={`flex-1 border text-[8px] font-extrabold rounded-[3px] cursor-pointer whitespace-nowrap px-[4px] flex items-center justify-center ${
                guideOn
                  ? 'bg-[#065f46] hover:bg-[#059669] border-[#34d399] text-[#ecfdf5]'
                  : 'bg-[#1e293b] hover:bg-[#334155] border-[#475569] text-[#cbd5e1]'
              }`}
            >
              {guideOn ? 'Guide: ON' : 'Guide: OFF'}
            </button>
            <button
              type="button"
              onClick={onSkipQuestion}
              className="flex-1 bg-[#1e293b] hover:bg-[#334155] border border-[#475569] text-[#fde68a] text-[8px] font-extrabold rounded-[3px] cursor-pointer whitespace-nowrap px-[4px] flex items-center justify-center"
            >
              Lewati →
            </button>
          </div>
        </div>
      ) : (
        /* Mode B: Ear Training Guessing Game ("TEBAK" — Listen & Guess the Chord) */
        <div className="flex-1 min-h-0 flex flex-col gap-[3px]">
          <div className="flex items-center justify-between gap-[4px] h-[18px] shrink-0 bg-[rgba(15,35,65,0.7)] border border-[rgba(56,189,248,0.28)] rounded-[3px] px-[5px]">
            <span
              className={`text-[8px] font-extrabold truncate ${
                feedback.status === 'correct'
                  ? 'text-[#4ade80]'
                  : feedback.status === 'wrong'
                    ? 'text-[#f87171]'
                    : 'text-[#e0f2fe]'
              }`}
            >
              {feedback.status === 'idle'
                ? '♪ Dengarkan & pilih (atau mainkan di tuts)'
                : feedback.message}
            </span>
            <div className="flex items-center gap-[3px] shrink-0">
              <button
                type="button"
                onClick={() => onReplayChord('block')}
                title="Putar ulang akor serempak"
                className="h-[14px] px-[5px] rounded-[2px] bg-[#0284c7] hover:bg-[#0ea5e9] text-white text-[7.5px] font-extrabold cursor-pointer whitespace-nowrap leading-none"
              >
                ▶ Ulang
              </button>
              <button
                type="button"
                onClick={() => onReplayChord('arp')}
                title="Putar nada akor satu per satu (arpeggio)"
                className="h-[14px] px-[4px] rounded-[2px] bg-[#1e293b] hover:bg-[#334155] border border-[#38bdf8]/60 text-[#7dd3fc] text-[7.5px] font-extrabold cursor-pointer whitespace-nowrap leading-none"
              >
                Arp
              </button>
              <button
                type="button"
                onClick={onSkipQuestion}
                title="Lewati ke soal berikutnya"
                className="h-[14px] px-[4px] rounded-[2px] bg-[#1e293b] hover:bg-[#334155] border border-[#475569] text-[#fde68a] text-[7.5px] font-extrabold cursor-pointer whitespace-nowrap leading-none"
              >
                →
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 grid grid-cols-2 grid-rows-2 gap-[3px]">
            {question.options.map((opt) => {
              const optKey = `${opt.root}:${opt.type}`;
              const isAnswer = opt.root === question.root && opt.type === question.type;
              const isMarkedCorrect = isSolved && isAnswer;
              const isMarkedWrong = feedback.status === 'wrong' && feedback.wrongOptionKey === optKey;

              return (
                <button
                  key={optKey}
                  type="button"
                  disabled={isSolved}
                  onClick={() => onSelectGuessOption(opt.root, opt.type)}
                  className={`rounded-[3px] border px-[6px] text-[9.5px] max-[960px]:text-[8.5px] font-extrabold cursor-pointer whitespace-nowrap truncate flex items-center justify-between transition-colors ${
                    isMarkedCorrect
                      ? 'bg-[#065f46] border-[#4ade80] text-[#ecfdf5]'
                      : isMarkedWrong
                        ? 'bg-[#7f1d1d]/85 border-[#f87171] text-[#fecaca]'
                        : 'bg-[rgba(15,23,42,0.92)] hover:bg-[rgba(30,58,138,0.85)] border-[#1e3a5f] hover:border-[#38bdf8] text-[#e2e8f0]'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isMarkedCorrect && <span className="text-[#4ade80] ml-1 shrink-0">✓</span>}
                  {isMarkedWrong && <span className="text-[#f87171] ml-1 shrink-0">✕</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
